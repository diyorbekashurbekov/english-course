import { store } from './store.js';
import { player, clock } from './player.js';
import { playUrl } from './video.js';
import { signIn, account, onSign, comeBack } from './account.js';

const $ = (s) => document.querySelector(s), $$ = (s) => document.querySelectorAll(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const view = $('#view'), LAST = 'english-last', SAVED = 'english-saved';
let data, me = { user: null, open: false, admin: false }, stop, visit = 0;

function toast(t) { const x = $('#toast'); x.textContent = t; x.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { x.hidden = true; }, 4000); }
const LOCK = '<svg class="lock" viewBox="0 0 24 24" role="img" aria-label="Жабық"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const PLAY = '<svg class="run" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.500v13l10.500-6.500z"/></svg>';
const mine = (l) => me.open || (l.free && me.user);
const find = (id) => { for (const m of data.modules) { const k = m.lessons.findIndex((l) => l.id === id); if (k >= 0) return { m, k, l: m.lessons[k] }; } return null; };
function drawMe() {
  const b = $('#me'); b.hidden = false; b.classList.toggle('in', !!me.user);
  b.innerHTML = me.user ? esc((me.user.name || me.user.email)[0].toUpperCase()) : `${MAN}Кіру`; $('#room').hidden = !me.admin; if (me.user) b.setAttribute('aria-label', 'Аккаунт'); else b.removeAttribute('aria-label');
}
const phone = () => (data.site.phone || '').replace(/\D/g, '');
function drawSite() {
  const s = data.site, d = phone();
  $('#name').textContent = s.name; $('#by').textContent = s.teacher ? `Курс авторы: ${s.teacher}` : '';
  $$('.ask').forEach((a) => { a.hidden = !d; a.href = 'https://wa.me/' + d; });
}
const info = (l) => `${l.video ? clock(l.seconds) : 'Видео әлі жүктелмеген'}${l.free && !me.open ? '<b class="tag">Тегін</b>' : ''}`;
const svg = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const MAN = svg('M12 11.500a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c.6-4 3.600-6 7.500-6s6.900 2 7.500 6'), BOOK = svg('M12 6.500C10 5 7 4.500 3 4.500V18c4 0 7 .5 9 2 2-1.500 5-2 9-2V4.500c-4 0-7 .5-9 2zM12 6.500V20'), TIME = svg('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.500V12l3 2'), NEXT = svg('M9.500 6l6 6-6 6'), BACK = svg('M14.500 6l-6 6 6 6'), CROWN = svg('M4 8l3.500 7h9L20 8l-4.500 3L12 5.500 8.500 11zM6.500 19h11');
// Модуль суреттері img/ папкасында: 1-модульге m1, 2-модульге m2, солай кете береді
const COVERS = 6, cover = (m) => `img/m${data.modules.indexOf(m) % COVERS + 1}.webp`;
const mins = (t) => { const n = Math.max(1, Math.round(t / 60)), h = Math.floor(n / 60); return `${h ? `${h} сағ ` : ''}${n % 60 ? `${n % 60} мин` : ''}`.trim(); };
const total = (m) => m.lessons.reduce((a, l) => a + (l.video ? l.seconds || 0 : 0), 0);
const facts = (m) => `<span>${BOOK}${m.lessons.length ? `${m.lessons.length} сабақ` : 'Сабақ әлі жоқ'}</span>${total(m) ? `<span>${TIME}${mins(total(m))}</span>` : ''}`;

// Сақталған сабақтар осы құрылғының өзінде тұрады
const saved = () => { try { return JSON.parse(localStorage.getItem(SAVED)) || []; } catch { return []; } };
const mark = (l) => `<button class="mark" data-save="${l.id}" aria-pressed="${saved().includes(l.id)}" aria-label="Сақтап қою">${svg('M6.500 4h11v16L12 16l-5.500 4z')}</button>`;
function keep(b) {
  const id = b.dataset.save, was = saved(), on = !was.includes(id); localStorage.setItem(SAVED, JSON.stringify(on ? [id, ...was] : was.filter((x) => x !== id)));
  $$(`[data-save="${id}"]`).forEach((x) => x.setAttribute('aria-pressed', on)); toast(on ? 'Сақталғандарға қосылды' : 'Сақталғандардан алынды'); if (asked().kind === 'saved') route();
}
const row = (l) => { const { m, k } = find(l.id); return `<li><a href="#/l/${l.id}"><i style="background-image:url('${esc(l.poster || cover(m))}')"><u>${k + 1}</u></i><span><strong>${esc(l.title)}</strong><small>${info(l)}</small></span>${mine(l) || l.free ? PLAY : LOCK}</a>${mark(l)}</li>`; };
const rows = (ls) => `<ol class="rows">${ls.map(row).join('')}</ol>`;
const none = (h, p) => `<div class="none">${BOOK}<strong>${h}</strong><p>${p}</p></div>`;
const tile = (m) => `<li><a href="#/m/${m.id}"><i style="background-image:url('${cover(m)}')">${me.open || m.lessons.some((l) => l.free) ? '' : `<u>${LOCK}</u>`}</i><strong>${esc(m.title)}</strong><small class="facts">${facts(m)}</small></a></li>`;
const tiles = () => (data.modules.length ? `<ol class="tiles${data.modules.length % 4 ? '' : ' four'}">${data.modules.map(tile).join('')}</ol>` : `<section class="box">${none('Модуль әлі қосылмаған', 'Мұғалім модуль қосқанда, осы жерде шығады.')}</section>`);
const head = (t) => { $('#head').innerHTML = t; };

// Мәзірдің төменіндегі карточка: кірмеген, күтіп тұрған, курсы ашық адам мен мұғалімге әртүрлі
function drawDeal() {
  const w = me.admin ? { h: 'Мұғалім бөлмесі', p: 'Модуль мен сабақ қосып, оқушыларға курс ашасың.', b: '<a class="gold" href="admin.html">Бөлмеге кіру</a>' }
    : me.open ? { h: 'Курс саған ашық', p: 'Барлық модуль мен сабақты көре аласың.', b: '<a class="gold" href="#/lessons">Сабақтарға өту</a>' }
    : me.user ? waiting() : { h: 'Толық курс', p: 'Барлық модуль мен сабаққа қол жеткіз.', b: '<button class="gold" data-in>Курсқа жазылу</button>' };
  $('#deal').innerHTML = `${CROWN}<h2>${w.h}</h2><p>${w.p}</p>${w.b.replace('class="go"', 'class="gold"')}`;
}

// Басты беттің үлкен суретті бөлігі. Бірнеше сабақ болса, нүктелермен ауысады
let slide = 0;
function slides() {
  const last = find(localStorage.getItem(LAST)), ready = data.modules.flatMap((m) => m.lessons.filter((l) => l.video && (me.open || l.free)).slice(0, 1));
  const seen = last?.l.video && mine(last.l) ? last.l : null, ls = seen ? [seen, ...ready.filter((l) => l !== seen)] : ready;
  return ls.slice(0, 4).map((l) => ({ ...find(l.id), tag: l === seen ? 'Соңғы көрген сабағың' : me.open ? 'Видеосабақ' : 'Ашық сабақ', word: l === seen ? 'Жалғастыру' : 'Сабақты бастау' }));
}
function hero() {
  const all = slides(); slide = Math.min(slide, Math.max(0, all.length - 1)); const s = all[slide];
  if (!s) return `<section class="hero"><img src="img/hero.webp" alt=""><p class="tag-line"><b>${BOOK}Видеосабақтар</b></p><h2>Ағылшын тілін видеосабақпен үйрен</h2><p class="meta"><span>${BOOK}${data.modules.length} модуль</span></p><nav><a class="gold" href="#/lessons">${PLAY}Модульдерді көру</a></nav></section>`;
  return `<section class="hero"><img src="${slide ? cover(s.m) : 'img/hero.webp'}" alt=""><p class="tag-line"><b>${BOOK}${s.tag}</b><span>${s.k + 1}-сабақ</span></p><h2>${esc(s.l.title)}</h2><p class="meta"><span>${BOOK}${esc(s.m.title)}</span><span>${TIME}${mins(s.l.seconds || 0)}</span></p>
  <nav><a class="gold" href="#/l/${s.l.id}">${PLAY}${s.word}</a>${mark(s.l)}</nav>${all.length > 1 ? `<div class="dots">${all.map((x, i) => `<button data-slide="${i}" aria-label="${esc(x.m.title)}: ${esc(x.l.title)}" ${i === slide ? 'aria-current="true"' : ''}></button>`).join('')}</div>` : ''}</section>`;
}
function drawHome() {
  const n = (me.user?.name || '').trim().split(/\s+/)[0]; head(`<h1>${n ? `Сәлем, ${esc(n)}` : esc(data.site.name)}</h1>`);
  view.innerHTML = `${hero()}<div class="line"><h2>Курс бағдарламасы</h2><a href="#/lessons">Барлық сабақтар${NEXT}</a></div>${tiles()}`;
}
function drawLessons() {
  head('<h1>Сабақтар</h1>'); const ms = data.modules.filter((m) => m.lessons.length);
  view.innerHTML = ms.length ? ms.map((m) => `<section class="box"><div class="line"><h2>${esc(m.title)}</h2><a href="#/m/${m.id}">Модульге кіру${NEXT}</a></div>${rows(m.lessons)}</section>`).join('') : tiles();
}
function drawSaved() {
  head('<h1>Сақталғандар</h1>'); const ls = saved().map((id) => find(id)?.l).filter(Boolean);
  view.innerHTML = `<section class="box">${ls.length ? rows(ls) : none('Сақталған сабақ жоқ', 'Сабақтың жанындағы белгіні бассаң, ол осы жерге жиналады.')}</section>`;
}
function drawModule(m) {
  head(`<a class="back" href="#/">${BACK}Басты бет</a>`);
  view.innerHTML = `<section class="hero low"><img src="${cover(m)}" alt=""><p class="tag-line"><b>${BOOK}${data.modules.indexOf(m) + 1}-модуль</b></p><h1>${esc(m.title)}</h1>${m.text ? `<p class="text">${esc(m.text)}</p>` : ''}<p class="meta">${facts(m)}</p></section>
  <section class="box">${m.lessons.length ? rows(m.lessons) : none('Сабақ әлі қосылмаған', me.admin ? 'Мұғалім бөлмесінен қосқан видеосабағың осы жерде шығады.' : 'Мұғалім видеосабақ қосқанда, осы жерде шығады.')}</section>`;
}
async function drawLesson({ m, k, l }, v) {
  const prev = m.lessons[k - 1], next = m.lessons[k + 1]; head(`<a class="back" href="#/m/${m.id}">${BACK}${esc(m.title)}</a>`);
  const item = (x, i) => `<li><a href="#/l/${x.id}" ${x === l ? 'aria-current="page"' : ''}><b>${i + 1}</b><span>${esc(x.title)}<small>${info(x)}</small></span>${mine(x) || x.free ? '' : LOCK}</a></li>`;
  view.innerHTML = `<div class="lesson"><div class="screen"><div class="player"></div><div class="under"><h1>${esc(l.title)}</h1><nav>${mark(l)}${prev ? `<a class="soft" href="#/l/${prev.id}">Алдыңғы сабақ</a>` : ''}${next ? `<a class="go" href="#/l/${next.id}">Келесі сабақ</a>` : `<a class="go" href="#/m/${m.id}">Барлық сабақ</a>`}</nav></div></div>
  <nav class="rail" aria-label="Модульдің сабақтары"><h2>Модульдің сабақтары</h2><ol>${m.lessons.map(item).join('')}</ol></nav></div>`;
  const list = view.querySelector('.rail ol'), on = list.querySelector('[aria-current]'); list.scrollTop = on.offsetTop - list.clientHeight / 2;
  const box = view.querySelector('.player'), tell = (t) => { box.classList.add('empty'); box.innerHTML = `<p>${t}</p>`; };
  if (!mine(l)) return gate(box, l);
  if (!l.video) return tell('Бұл сабақтың видеосы әлі жүктелмеген.');
  try {
    const url = await playUrl(l.id); if (v !== visit) return;
    stop = player(box, url, { id: l.id, poster: l.poster, email: me.user.email, renew: () => playUrl(l.id) }); localStorage.setItem(LAST, l.id);
  } catch (e) {
    if (v !== visit) return; console.error(e);
    if (e.code === 'locked') { me.open = false; drawDeal(); return gate(box, { free: false }); }
    tell(e.code === 'none' ? 'Бұл сабақтың видеосы әлі жүктелмеген.' : 'Видео ашылмады. Интернетті тексеріп, бетті жаңарт.');
  }
}
// Курсы ашылмаған адамға видео орнына не істеу керегі көрсетіледі
function gate(box, l) {
  box.classList.add('empty', 'gate');
  if (!me.user) {
    box.innerHTML = `<h2>${l.free ? 'Бұл сабақ тегін' : 'Сабақты көру үшін кір'}</h2><p>${l.free ? 'Көру үшін Google немесе поштаң арқылы кірсең болды.' : 'Google немесе поштаң арқылы кір. Мұғалім курсты дәл сол поштаға ашады.'}</p><button class="go">Кіру</button>`;
    box.querySelector('button').onclick = () => signIn(); return;
  }
  const w = waiting(); box.innerHTML = `<h2>${w.h}</h2><p>${w.p}</p>${w.b}`;
}
function waiting() {
  const d = phone(), text = `Сәлеметсіз бе! Мен ағылшын тілі курсына жазылғым келеді. Менің поштам: ${me.user.email}`;
  return { h: 'Курс саған әлі ашылмаған', p: `${d ? 'Мұғалімге жаз. Хабарламада поштаң дайын тұр.' : `Мұғалімге мына поштаңды айт: ${esc(me.user.email)}.`} Мұғалім курсты ашқан сәтте осы бет өзі ашылады.`,
    b: d ? `<a class="go" target="_blank" rel="noopener" href="https://wa.me/${d}?text=${encodeURIComponent(text)}">WhatsApp-та жазу</a>` : '' };
}
const asked = () => { const [, kind, id] = location.hash.split('/'); return { kind, id }; };
function route() {
  const v = ++visit, { kind, id } = asked(), at = kind === 'l' ? find(id) : null, m = kind === 'm' ? data.modules.find((x) => x.id === id) : null;
  const page = at ? 'l' : m ? 'm' : ['lessons', 'saved'].includes(kind) ? kind : 'home', menu = at || m ? 'lessons' : page;
  stop?.(); stop = null; $('#foot').hidden = false; document.body.dataset.page = page; drawDeal();
  $$('[data-go]').forEach((a) => { if (a.dataset.go === menu) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (at) drawLesson(at, v); else if (m) drawModule(m); else ({ lessons: drawLessons, saved: drawSaved, home: drawHome })[page]();
  const t = at?.l.title || m?.title || { lessons: 'Сабақтар', saved: 'Сақталғандар' }[page]; document.title = t ? `${t} | ${data.site.name}` : data.site.name;
}
function move() { route(); scrollTo({ top: 0, behavior: 'instant' }); view.focus({ preventScroll: true }); }

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-in], [data-save], [data-slide]'); if (!b) return;
  if ('in' in b.dataset) signIn(); else if (b.dataset.save) keep(b); else { slide = +b.dataset.slide; view.querySelector('.hero').outerHTML = hero(); view.querySelector('.dots [aria-current]').focus(); }
});

// Іздеу: сабақтың не модульдің атауы бойынша
const field = $('#find input'), found = $('#found'), shut = () => { found.hidden = true; };
function search() {
  const low = (t) => t.toLocaleLowerCase('kk'), q = low(field.value.trim()); if (!q || !data) return shut();
  const ms = data.modules.filter((m) => low(m.title).includes(q)), ls = data.modules.flatMap((m) => m.lessons.filter((l) => low(l.title).includes(q)).map((l) => ({ l, m })));
  found.innerHTML = [...ms.map((m) => `<li><a href="#/m/${m.id}">${esc(m.title)}<small>Модуль</small></a></li>`), ...ls.map(({ l, m }) => `<li><a href="#/l/${l.id}">${esc(l.title)}<small>${esc(m.title)}</small></a></li>`)].slice(0, 8).join('') || '<li><p>Ештеңе табылмады</p></li>';
  found.hidden = false;
}
field.oninput = field.onfocus = search;
$('#find').onsubmit = (e) => { e.preventDefault(); found.querySelector('a')?.click(); };
found.onclick = (e) => { if (e.target.closest('a')) { field.value = ''; shut(); } };
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#find')) shut(); });
$('#find').addEventListener('focusout', (e) => { if (e.relatedTarget && !e.relatedTarget.closest('#find')) shut(); });
document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); field.focus(); } else if (e.key === 'Escape') shut(); });

$('#me').onclick = () => (me.user ? account(me) : signIn());

// Рұқсат өзгерсе, бет өзі жаңарады. Ойнап тұрған видеоға тиіспейміз.
async function recheck(always) {
  const was = JSON.stringify(me), next = await store.me().catch((e) => { console.error(e); return null; });
  if (!next || (JSON.stringify(next) === was && !always)) return;
  const opened = next.open && !me.open && me.user; me = next; drawMe();
  if (opened) toast('Курс саған ашылды. Сәттілік!');
  if (!stop || !me.user) route();
}
let seenAt = Date.now();
async function refresh() {
  if (document.hidden) return; recheck();
  if (Date.now() - seenAt < 60000) return; seenAt = Date.now();
  const next = await store.course().catch(() => null); if (!next || JSON.stringify(next) === JSON.stringify(data)) return;
  data = next; drawSite(); if (document.body.dataset.page !== 'l') route();
}
async function start() {
  const broken = /[?&#]error=/.test(location.href);
  [data, me] = await Promise.all([store.course(), store.me().catch((e) => { console.error(e); return me; })]);
  // Сайтқа кіргенде не бетті жаңартқанда әрқашан басты бет ашылады (тікелей сабақ сілтемесінен басқа)
  if (asked().kind && asked().kind !== 'l') history.replaceState(null, '', location.pathname);
  comeBack(); if (broken) { history.replaceState(null, '', location.pathname); toast('Кіру аяқталмады. Қайта көр.'); }
  drawSite(); drawMe(); route(); addEventListener('hashchange', move);
  onSign(() => recheck()); document.addEventListener('visibilitychange', refresh);
  setInterval(() => { if (me.user && !me.open && !document.hidden) recheck(); }, 15000); // мұғалімнің ашуын күтіп отыр
}
start().catch((e) => { console.error(e); document.body.insertAdjacentHTML('beforeend', '<p class="broken">Бет ашылмады. Интернетті тексеріп, бетті жаңарт.</p>'); });
