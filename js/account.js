// Кіру терезесі: Google немесе кез келген поштаға келетін код. Сайт та, мұғалім бөлмесі де осыны қолданады.
import { sb, must } from './store.js';

const GOOGLE = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.500 0 6.700 1.200 9.200 3.600l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M47 24.500c0-1.600-.2-3.100-.4-4.500H24v9h12.900c-.6 3-2.300 5.500-4.800 7.200l7.700 6C44.400 38 47 31.800 47 24.500z"/><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600l8-6.200z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-5 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const inApp = /Instagram|FBAN|FBAV|TikTok|musical_ly|BytedanceWebview|Telegram|; wv\)/i.test(navigator.userAgent); // Google мұндай терезеден кіргізбейді
export const badMail = (e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

const box = document.createElement('dialog'); box.className = 'door'; box.setAttribute('aria-labelledby', 'doorTitle'); document.body.append(box);
let to = '', sentAt = 0, clock;
function show(html) {
  clearInterval(clock);
  box.innerHTML = `<button class="shut" data-d="close" aria-label="Жабу"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>${html}<p class="oops" role="alert" hidden></p>`;
  if (!box.open) box.showModal();
}
const oops = (t) => { const p = box.querySelector('.oops'); p.textContent = t; p.hidden = !t; };
const why = (e) => {
  const m = `${e?.code || ''} ${e?.message || ''}`; console.error(e);
  if (/rate|seconds|too many/i.test(m)) return 'Код тым жиі сұралды. Бір минуттан кейін қайта көр.';
  if (/provider is not enabled|Unsupported provider/i.test(m)) return 'Google арқылы кіру әлі қосылмаған. Поштаңмен кір.';
  if (/not authorized|sending|smtp/i.test(m)) return 'Хат жіберілмеді. Мұғалімге хабарла.';
  if (/otp|expired|token/i.test(m)) return 'Код қате немесе ескірген. Хаттағы соңғы кодты жаз.';
  return 'Болмады. Интернетті тексеріп, қайта көр.';
};

export function signIn() {
  show(`<h2 id="doorTitle">Курсқа кіру</h2>
  ${inApp ? '<p>Мұнда тек поштамен кіруге болады. Google арқылы кіру үшін сайтты телефонның өз браузерінде аш.</p>' : `<button class="google" data-d="google">${GOOGLE}Google арқылы кіру</button><div class="or">немесе</div>`}
  <form data-f="mail" novalidate><label for="doorMail">iCloud немесе басқа пошта</label><input id="doorMail" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="name@icloud.com" value="${esc(to)}"><button class="go">Код алу</button></form>
  <p class="fine">Кірсең, <a href="privacy.html" target="_blank">құпиялылық саясатымен</a> келісесің.</p>`);
}
function codeStep() {
  show(`<h2 id="doorTitle">Хаттағы кодты жаз</h2><p><b>${esc(to)}</b> поштасына код жібердік. Көрінбесе, «Спам» бумасын қара.</p>
  <form data-f="code" novalidate><label for="doorCode">Код</label><input id="doorCode" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8"><button class="go">Кіру</button></form>
  <div class="row"><button class="text" data-d="again"></button><button class="text" data-d="back">Басқа пошта</button></div>`);
  box.querySelector('#doorCode').focus();
  const b = box.querySelector('[data-d=again]'), tick = () => { const s = Math.ceil((sentAt + 60000 - Date.now()) / 1000); b.disabled = s > 0; b.textContent = s > 0 ? `Кодты қайта жіберу: ${s} сек` : 'Кодты қайта жіберу'; };
  tick(); clock = setInterval(tick, 1000);
}
const send = async () => { must(await sb.auth.signInWithOtp({ email: to, options: { shouldCreateUser: true } })); sentAt = Date.now(); };

export function account(me) {
  show(`<h2 id="doorTitle">${esc(me.user.name || 'Сенің аккаунтың')}</h2><p>${esc(me.user.email)}</p><p>${me.admin ? 'Сен мұғалім ретінде кірдің.' : me.open ? 'Курс саған ашық.' : 'Курс саған әлі ашылмаған.'}</p>
  ${me.admin ? '<a class="go" href="admin.html">Мұғалім бөлмесі</a>' : ''}<button class="text" data-d="out">Аккаунттан шығу</button>`);
}
const act = {
  close: () => box.close(), back: () => signIn(),
  async google() { sessionStorage.setItem('english-back', location.hash); must(await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } })); },
  async again() { await send(); codeStep(); },
  async out() { must(await sb.auth.signOut({ scope: 'local' })); box.close(); },
};
async function guard(b, f) { oops(''); b.disabled = true; try { await f(); } catch (e) { oops(why(e)); } if (b.isConnected) b.disabled = false; }
box.addEventListener('click', (e) => { if (e.target === box && e.detail) return box.close(); const b = e.target.closest('[data-d]'); if (b) guard(b, act[b.dataset.d]); });
box.addEventListener('close', () => clearInterval(clock));
box.addEventListener('submit', (e) => {
  e.preventDefault(); const f = e.target, b = f.querySelector('button'), x = f.querySelector('input').value.trim();
  if (f.dataset.f === 'mail') {
    if (badMail(x)) return oops('Поштаны толық жаз. Мысалы: name@icloud.com');
    const same = x.toLowerCase() === to && Date.now() - sentAt < 60000; to = x.toLowerCase();
    return guard(b, async () => { if (!same) await send(); codeStep(); });
  }
  const token = x.replace(/\D/g, ''); if (token.length < 6) return oops('Хаттағы кодты толық жаз.');
  guard(b, async () => { must(await sb.auth.verifyOtp({ email: to, token, type: 'email' })); box.close(); });
});

// Google-дан қайтқанда оқушыны өзі тұрған сабаққа апарамыз
export function comeBack() {
  const h = sessionStorage.getItem('english-back'); sessionStorage.removeItem('english-back');
  if (h && !location.hash) history.replaceState(null, '', location.pathname + h);
}
export const onSign = (f) => sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') setTimeout(f, 0); });
