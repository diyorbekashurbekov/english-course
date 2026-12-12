// Мұғалім бөлмесі: оқушылар, модульдер, сабақтар, видеолар, сайт мәліметтері. Жазғаны өзі сақталады.
// Бұл бетті кім аша алатынын дерекқор шешеді (admins кестесі), сайт тек сұрайды.
import { store, uid, sb, must } from './store.js';
import { clock } from './player.js';
import { upload, guids, guidOf, status, erase, putPoster, dropPoster } from './video.js';
import { signIn, account, onSign, comeBack, badMail } from './account.js';

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let data, me, open = 'people', timer;
const busy = new Map(); // сабақ → видеосы қандай күйде: «Жүктеліп жатыр 42%»
const PLACES = ['people', 'site'];

function toast(x) { const t = $('#toast'); t.textContent = x; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 4000); }
const fail = (e) => {
  console.error(e);
  toast(e?.code === 'setup' ? 'Видео қоймасы (Bunny) әлі қосылмаған.' : e?.code === 'bunny' ? 'Видео қоймасы жауап бермеді. Кейінірек қайта көр.' : 'Сақталмады. Интернетті тексеріп, қайта көр.');
};
async function save() { clearTimeout(timer); timer = null; try { await store.save(data); return true; } catch (e) { fail(e); return false; } }
const soon = () => { clearTimeout(timer); timer = setTimeout(save, 600); };
const cur = () => data.modules.find((m) => m.id === open);
const lesson = (id) => { for (const m of data.modules) { const l = m.lessons.find((x) => x.id === id); if (l) return l; } return null; };
const swap = (a, i, d) => { const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; };

// ---------- Оқушылар ----------
let folk = [], find = '', folkKey = '';
const MON = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
const day = (d) => { const x = new Date(d); return `${x.getDate()} ${MON[x.getMonth()]}`; };
async function loadFolk() {
  const [st, ac] = (await Promise.all([sb.from('students').select('email,name,first_seen').order('first_seen', { ascending: false }), sb.from('course_access').select('email,opened_at').order('opened_at', { ascending: false })])).map(must);
  const key = JSON.stringify([st, ac]); if (key === folkKey) return false; folkKey = key;
  const map = new Map(), mine = me.user.email.toLowerCase();
  for (const r of st) if (r.email !== mine) map.set(r.email, { email: r.email, name: r.name, seen: r.first_seen });
  for (const r of ac) map.set(r.email, { ...(map.get(r.email) || { email: r.email }), opened: r.opened_at });
  folk = [...map.values()]; return true;
}
const waiting = () => folk.filter((p) => !p.opened);
function person(p) {
  const note = p.opened ? `Курс ${day(p.opened)} күні ашылды${p.seen ? '' : ', сайтқа әлі кірмеген'}` : `Сайтқа ${day(p.seen)} күні кірді`;
  return `<li class="person" data-e="${esc(p.email)}"><div><strong>${esc(p.name || p.email)}</strong>${p.name ? `<span>${esc(p.email)}</span>` : ''}<small>${note}</small></div>${p.opened ? '<button class="kill" data-a="shut">Курсты жабу</button>' : '<button class="add" data-a="grant">Курсты ашу</button>'}</li>`;
}
function people() {
  const q = find.trim().toLowerCase(), hit = (p) => !q || p.email.includes(q) || (p.name || '').toLowerCase().includes(q);
  const on = folk.filter((p) => p.opened && hit(p)), off = waiting().filter(hit), none = (t) => `<p class="hint">${q ? 'Табылмады.' : t}</p>`;
  return `<h3>Күтіп тұр <i>${off.length}</i></h3>${off.length ? `<ul>${off.map(person).join('')}</ul>` : none('Сайтқа кірген, бірақ курсы ашылмаған оқушы осы жерде өзі пайда болады.')}
  <h3>Курсы ашық <i>${on.length}</i></h3>${on.length ? `<ul>${on.map(person).join('')}</ul>` : none('Әзірге ешкімге ашылмаған.')}`;
}
function drawPeople() {
  $('#main').innerHTML = `<h2>Оқушылар</h2>
  <form id="grant"><label for="mail">Пошта арқылы курс ашу<small>Оқушы әлі кірмесе де болады. Осы поштамен кіргенде курс бірден ашық тұрады</small></label><div><input id="mail" type="email" inputmode="email" autocomplete="off" placeholder="name@gmail.com"><button class="add">Курсты ашу</button></div></form>
  <input id="find" type="search" value="${esc(find)}" placeholder="Аты немесе поштасы" aria-label="Оқушыны іздеу"><div id="folk">${people()}</div>`;
}
async function watchFolk() {
  if (document.hidden || !me?.admin || document.querySelector('.kill.sure')) return;
  try { if (await loadFolk()) { list(); if (open === 'people') $('#folk').innerHTML = people(); } } catch (e) { console.error(e); }
}
async function grant(email) {
  must(await sb.from('course_access').upsert({ email }, { onConflict: 'email', ignoreDuplicates: true })); await watchFolk(); toast(`Курс ашылды: ${email}`);
}

// ---------- Бет ----------
function list() {
  const n = waiting().length;
  $('#list').innerHTML = data.modules.map((m, i) => `<li><button data-a="open" data-id="${m.id}" ${m.id === open ? 'aria-current="true"' : ''}><b>${i + 1}</b><span>${esc(m.title)}<small>${m.lessons.length ? m.lessons.length + ' сабақ' : 'Сабақ жоқ'}</small></span></button></li>`).join('');
  for (const k of PLACES) { const b = $(`[data-a=open][data-id=${k}]`); if (k === open) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }
  $('#wait').textContent = n || ''; $('#wait').hidden = !n;
}
const inside = (l, k, all) => {
  const b = busy.get(l.id);
  return { shot: `<div class="shot" style="${l.poster ? `background-image:url('${esc(l.poster)}')` : ''}">${l.poster ? '' : k + 1}</div>`,
    row: `<div class="row"><label class="file ${l.video || b ? 'done' : ''}"><b>${b || (l.video ? 'Видеоны ауыстыру' : 'Видео таңдау')}</b><input type="file" accept="video/*,.mkv" ${b ? 'disabled' : ''}></label>${l.video ? `<span>${clock(l.seconds)}</span>` : ''}
    <button data-a="up" ${k ? '' : 'disabled'}>Жоғары</button><button data-a="down" ${k < all - 1 ? '' : 'disabled'}>Төмен</button><button class="kill" data-a="delLesson">Өшіру</button></div>
    <label class="tick"><input type="checkbox" data-free ${l.free ? 'checked' : ''}>Тегін сабақ: курсы ашылмаған оқушы да көре алады</label>` };
};
function draw() {
  list(); if (open === 'people') return drawPeople();
  if (open === 'site') {
    const s = data.site, f = (k, name, hint, more = '') => `<label>${name}<small>${hint}</small><input data-site="${k}" value="${esc(s[k])}" ${more}></label>`;
    $('#main').innerHTML = `<h2>Сайт мәліметтері</h2>
    ${f('name', 'Курстың аты', 'Беттің жоғарғы жағында тұрады')}
    <label>Қысқа сипаттама<small>Басты беттегі мәтін</small><textarea data-site="lead" rows="2">${esc(s.lead)}</textarea></label>
    ${f('teacher', 'Мұғалімнің аты-жөні', 'Беттің ең астында көрінеді')}
    ${f('phone', 'WhatsApp нөмірі', 'Жазсаң, сайтта WhatsApp батырмасы шығады', 'inputmode="tel" placeholder="77001234567"')}`;
    return;
  }
  const m = cur(); if (!m) { open = 'people'; return draw(); }
  const i = data.modules.indexOf(m);
  const row = (l, k) => {
    const p = inside(l, k, m.lessons.length);
    return `<li class="lesson" data-l="${l.id}">${p.shot}<div><input data-title value="${esc(l.title)}" aria-label="${k + 1}-сабақтың атауы" placeholder="Сабақтың атауы"><div class="rest">${p.row}</div></div></li>`;
  };
  $('#main').innerHTML = `<h2>${esc(m.title) || 'Модуль'}</h2>
  <label>Модульдің атауы<input data-mod="title" value="${esc(m.title)}"></label>
  <label>Сипаттамасы<small>Міндетті емес. Сабақтар тізімінің үстінде тұрады</small><textarea data-mod="text" rows="2">${esc(m.text)}</textarea></label>
  <h3>Сабақтар</h3>
  ${m.lessons.length ? `<ol>${m.lessons.map(row).join('')}</ol>` : '<p class="hint">Сабақ әлі жоқ. «Сабақ қосу» батырмасын бас, атауын жаз да, видеосын таңда.</p>'}
  <button class="add" data-a="addLesson">Сабақ қосу</button>
  <div class="end"><button data-a="modUp" ${i ? '' : 'disabled'}>Модульді алға жылжыту</button><button data-a="modDown" ${i < data.modules.length - 1 ? '' : 'disabled'}>Артқа жылжыту</button><button class="kill" data-a="delModule">Модульді өшіру</button></div>`;
}
// Бір сабақтың видео бөлігін ғана жаңарту: мұғалім басқа жолда жазып отырса, курсоры жоғалмайды
function paint(id, say) {
  if (say === null) busy.delete(id); else if (say) busy.set(id, say);
  const li = $(`[data-l="${id}"]`), l = lesson(id), m = cur(); if (!li || !l || !m) return;
  const b = li.querySelector('.file b'); if (say && li.querySelector('.file input').disabled) { b.textContent = say; return; }
  const p = inside(l, m.lessons.indexOf(l), m.lessons.length); li.querySelector('.shot').outerHTML = p.shot; li.querySelector('.rest').innerHTML = p.row;
}

// ---------- Видео ----------
// Алдыңғы суретін алу. Браузер бұл форматты аша алмаса, суретсіз жалғасады: сервер бәрібір өңдейді.
function look(file) {
  return new Promise((ok) => {
    const v = document.createElement('video'), url = URL.createObjectURL(file); v.muted = true; v.playsInline = true; v.preload = 'auto';
    const end = (x) => { clearTimeout(late); URL.revokeObjectURL(url); ok(x); }, late = setTimeout(() => end(null), 15000);
    v.onerror = () => end(null);
    v.onloadeddata = () => { v.currentTime = Math.min(v.duration * 0.1, 8) || 0.01; };
    v.onseeked = () => {
      const c = document.createElement('canvas'), k = Math.min(1, 640 / v.videoWidth) || 1; c.width = v.videoWidth * k; c.height = v.videoHeight * k;
      if (!c.width) return end(null);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); c.toBlob(end, 'image/jpeg', 0.82);
    };
    v.src = url;
  });
}
async function take(id, file) {
  if (!file || busy.has(id)) return;
  if (!/^video\//.test(file.type) && !/\.(mp4|mov|mkv|webm|avi|m4v)$/i.test(file.name)) return toast('Бұл видео файл емес. MP4 видео таңда.');
  paint(id, 'Дайындалып жатыр…');
  try {
    if (!(await save())) return paint(id, null); // сабақтың өзі серверде болуы керек
    const pic = await look(file);
    const guid = await upload(id, lesson(id)?.title || 'Сабақ', file, (p) => paint(id, `Жүктеліп жатыр ${Math.floor(p * 100)}%`));
    const l = lesson(id); if (!l) return erase(guid);
    const old = l.poster; l.video = false;
    l.poster = pic ? await putPoster(id, pic).catch((e) => { console.error(e); return null; }) : null;
    await save(); if (old) dropPoster(old); paint(id, 'Өңделіп жатыр…'); cook(id, guid);
  } catch (e) { paint(id, null); fail(e); }
}
// Жүктелген видеоны қойма бірнеше сапаға бөледі. Дайын болғанша күтеміз, дайын болса оқушыға ашылады.
async function cook(id, guid) {
  for (let miss = 0; ;) {
    const l = lesson(id); if (!l) return;
    try {
      const s = await status(guid); miss = 0;
      if (s.status === 4) { l.video = true; l.seconds = Math.round(s.length) || 0; busy.delete(id); if (await save()) toast(`Видео дайын: ${l.title}`); return paint(id, null); }
      if (s.status === 5 || s.status === 6) { paint(id, null); return toast(`Видео өңделмеді: ${l.title}. Басқа файл таңдап көр.`); }
      paint(id, s.progress ? `Өңделіп жатыр ${s.progress}%` : 'Өңделіп жатыр…');
    } catch (e) { console.error(e); if (e.code === 'none' || ++miss > 10) return paint(id, null); }
    await new Promise((r) => setTimeout(r, 6000));
  }
}
const wipe = async (l, guid) => { if (guid) await erase(guid); if (l.poster) await dropPoster(l.poster); };

const act = {
  open(b) { open = b.dataset.id; draw(); scrollTo(0, 0); },
  me() { account(me); },
  enter() { signIn(); },
  async grant(b) { b.disabled = true; try { await grant(b.closest('[data-e]').dataset.e); } catch (e) { b.disabled = false; fail(e); } },
  async shut(b) { if (!sure(b)) return; const { e } = b.closest('[data-e]').dataset; b.classList.remove('sure'); try { must(await sb.from('course_access').delete().eq('email', e)); await watchFolk(); toast(`Курс жабылды: ${e}`); } catch (x) { fail(x); } },
  async addModule() { const m = { id: uid(), title: `${data.modules.length + 1}-модуль`, text: '', lessons: [] }; data.modules.push(m); open = m.id; draw(); const t = $('[data-mod=title]'); t.focus(); t.select(); await save(); },
  async addLesson() { const m = cur(); m.lessons.push({ id: uid(), title: `${m.lessons.length + 1}-сабақ`, seconds: 0, video: false, free: false, poster: null }); draw(); const t = $$('[data-title]').pop(); t.focus(); t.select(); await save(); },
  async up(b, l) { const a = cur().lessons; swap(a, a.indexOf(l), -1); draw(); await save(); },
  async down(b, l) { const a = cur().lessons; swap(a, a.indexOf(l), 1); draw(); await save(); },
  async modUp() { swap(data.modules, data.modules.indexOf(cur()), -1); draw(); await save(); },
  async modDown() { swap(data.modules, data.modules.indexOf(cur()), 1); draw(); await save(); },
  async delLesson(b, l) {
    if (!sure(b)) return; if (/Жүктеліп|Дайындалып/.test(busy.get(l.id))) return toast('Видео жүктеліп біткенше күте тұр.');
    try { const g = await guidOf(l.id), a = cur().lessons; a.splice(a.indexOf(l), 1); draw(); if (await save()) { toast('Сабақ өшірілді.'); await wipe(l, g); } } catch (e) { fail(e); }
  },
  async delModule(b) {
    if (!sure(b)) return; const m = cur(); if (m.lessons.some((l) => /Жүктеліп|Дайындалып/.test(busy.get(l.id)))) return toast('Видео жүктеліп біткенше күте тұр.');
    try { const g = await guids(); data.modules.splice(data.modules.indexOf(m), 1); open = data.modules[0]?.id || 'people'; draw(); if (await save()) { toast('Модуль өшірілді.'); for (const l of m.lessons) await wipe(l, g.get(l.id)); } } catch (e) { fail(e); }
  },
};
// Өшіру мен жабу екі рет басуды талап етеді, кездейсоқ басылса ештеңе жоғалмайды
function sure(b) {
  if (b.classList.contains('sure')) return true;
  const was = b.textContent; b.classList.add('sure'); b.textContent = was === 'Курсты жабу' ? 'Иә, жап' : 'Иә, өшір'; setTimeout(() => { if (b.isConnected) { b.classList.remove('sure'); b.textContent = was; } }, 3500); return false;
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) act[b.dataset.a](b, lesson(b.closest('[data-l]')?.dataset.l)); });
document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'grant') return; e.preventDefault();
  const x = $('#mail'), m = x.value.trim().toLowerCase(), b = e.target.querySelector('button'); if (badMail(m)) return toast('Поштаны толық жаз. Мысалы: name@gmail.com');
  b.disabled = true; try { await grant(m); x.value = ''; } catch (err) { fail(err); } b.disabled = false;
});
document.addEventListener('input', (e) => {
  const t = e.target, l = lesson(t.closest('[data-l]')?.dataset.l);
  if (t.id === 'find') { find = t.value; $('#folk').innerHTML = people(); return; }
  if (t.dataset.site) data.site[t.dataset.site] = t.value; else if (t.dataset.mod) cur()[t.dataset.mod] = t.value; else if ('title' in t.dataset) l.title = t.value; else if ('free' in t.dataset) l.free = t.checked; else return;
  soon(); if (t.dataset.mod === 'title') { list(); $('#main h2').textContent = t.value || 'Модуль'; }
});
document.addEventListener('change', (e) => { if (e.target.type === 'file') take(e.target.closest('[data-l]').dataset.l, e.target.files[0]); });
// Видеоны сабақтың үстіне сүйреп апарып тастауға да болады
const zone = (e) => e.target.closest?.('[data-l]'), clean = () => $$('.over').forEach((x) => x.classList.remove('over'));
document.addEventListener('dragover', (e) => { e.preventDefault(); clean(); zone(e)?.classList.add('over'); });
document.addEventListener('drop', (e) => { e.preventDefault(); clean(); const z = zone(e); if (z) take(z.dataset.l, e.dataTransfer.files[0]); });
// Сақталмаған жазу немесе жартылай жүктелген видео болса, браузер «Шығасың ба?» деп сұрайды
addEventListener('beforeunload', (e) => { if (timer) save(); if (timer || [...busy.values()].some((x) => /Жүктеліп|Дайындалып/.test(x))) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && timer) save(); watchFolk(); });

function stopAt(title, text, button) { document.body.classList.add('closed'); $('#main').innerHTML = `<h2>${title}</h2><p class="hint">${text}</p>${button}`; }
let started = '';
async function boot() {
  me = await store.me(); const who = me.admin ? me.user.email : '';
  if (who && who === started) return;
  if (started) return location.reload(); // аккаунт ауысса, бұрынғы мәлімет экранда қалмайды
  if (!me.user) return stopAt('Мұғалім бөлмесі', 'Бұл бет тек мұғалімге арналған. Мұғалім поштасымен кір.', '<button class="add" data-a="enter">Кіру</button>');
  if (!me.admin) return stopAt('Бұл бет тек мұғалімге ашық', `Сен ${esc(me.user.email)} поштасымен кірдің.`, '<button class="add" data-a="me">Басқа аккаунтпен кіру</button> <a class="plain" href="./">Сайтқа оралу</a>');
  started = who; const [c, g] = await Promise.all([store.course(), guids(), loadFolk()]); data = c;
  document.body.classList.remove('closed'); $('#mine').textContent = me.user.email; draw(); setInterval(watchFolk, 10000);
  for (const m of c.modules) for (const l of m.lessons) if (!l.video && g.has(l.id)) { paint(l.id, 'Өңделіп жатыр…'); cook(l.id, g.get(l.id)); } // бет жабылып қалған болса, күтуді жалғастырамыз
}
const go = () => boot().catch((e) => { console.error(e); stopAt('Мұғалім бөлмесі ашылмады', 'Интернетті тексеріп, бетті жаңарт.', ''); });
go().then(() => { comeBack(); onSign(go); });
