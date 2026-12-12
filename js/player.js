// Видео ойнатқыш. Видеоның өзі емес, қорабы үлкейеді, сондықтан батырмалар толық экранда да біздікі.
const svg = (d) => `<svg aria-hidden="true" viewBox="0 0 24 24">${d}</svg>`;
const I = {
  play: svg('<path d="M8 5.2c0-1 1.1-1.600 2-1.100l9.500 6.800c.8.500.8 1.700 0 2.200L10 19.900c-.9.600-2 0-2-1.100z"/>'),
  pause: svg('<rect x="6" y="4.5" width="4.3" height="15" rx="1.4"/><rect x="13.7" y="4.5" width="4.3" height="15" rx="1.4"/>'),
  back: svg('<path class="l" d="M6 8.5A7.800 7.800 0 1 1 4.200 13M5.500 4v4.800h4.800"/>'),
  fwd: svg('<path class="l" d="M18 8.5A7.800 7.800 0 1 0 19.800 13M18.500 4v4.800h-4.800"/>'),
  on: svg('<path d="M4 9.5h3.300L12 5.600v12.800l-4.700-3.900H4z"/><path class="l" d="M15.500 9.200a4 4 0 0 1 0 5.600M18 6.800a7.500 7.500 0 0 1 0 10.400"/>'),
  off: svg('<path d="M4 9.500h3.300L12 5.600v12.800l-4.700-3.900H4z"/><path class="l" d="M16 9.700l4.600 4.600M20.600 9.700L16 14.300"/>'),
  full: svg('<path class="l" d="M4.500 9V4.500H9M15 4.500h4.500V9M19.500 15v4.500H15M9 19.500H4.500V15"/>'),
};
import { attach } from './video.js';

export const clock = (t) => {
  t = Math.floor(t || 0); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

export function player(box, url, { id, poster, email, renew }) {
  const key = 'english-at-' + id;
  box.innerHTML = `<video ${poster ? `poster="${poster}"` : ''} playsinline preload="metadata" controlslist="nodownload" disablepictureinpicture></video><div class="wm" aria-hidden="true"></div>
  <button class="big" data-c="play" aria-label="Ойнату">${I.play}</button>
  <div class="bar"><button data-c="play" aria-label="Ойнату">${I.play}</button><button data-c="back" aria-label="10 секунд артқа">${I.back}</button><button data-c="fwd" aria-label="10 секунд алға">${I.fwd}</button><span class="now">0:00</span><input type="range" min="0" max="1" step="0.1" value="0" aria-label="Видеодағы орын"><span class="end">0:00</span><button data-c="speed" aria-label="Жылдамдық">1x</button><button data-c="sharp" aria-label="Видео сапасы" hidden>Авто</button><button data-c="mute" aria-label="Дыбысты өшіру">${I.on}</button><button data-c="full" aria-label="Толық экран">${I.full}</button></div>`;
  const v = box.querySelector('video'), seek = box.querySelector('input'), speeds = [1, 1.25, 1.5, 2, 0.75], $ = (c) => box.querySelectorAll(`[data-c=${c}]`);
  let hide, saved = 0, finger = false, stream, dead = false;
  const wake = () => { box.classList.add('awake'); clearTimeout(hide); if (!v.paused) hide = setTimeout(() => { if (!box.querySelector('.bar :focus-visible')) box.classList.remove('awake'); }, 2600); };
  const full = () => {
    if (document.fullscreenElement || box.classList.contains('wide')) { box.classList.remove('wide'); if (document.fullscreenElement) document.exitFullscreen(); return; }
    box.classList.add('wide'); // iPhone-да да бүкіл экранды алады
    box.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
  };
  const act = {
    play: () => (v.paused ? v.play().catch(() => {}) : v.pause()),
    back: () => { v.currentTime = Math.max(0, v.currentTime - 10); },
    fwd: () => { v.currentTime = Math.min(v.duration || 0, v.currentTime + 10); },
    speed: () => { v.playbackRate = speeds[(speeds.indexOf(v.playbackRate) + 1) % speeds.length]; $('speed')[0].textContent = v.playbackRate + 'x'; },
    mute: () => { v.muted = !v.muted; $('mute')[0].innerHTML = v.muted ? I.off : I.on; $('mute')[0].setAttribute('aria-label', v.muted ? 'Дыбысты қосу' : 'Дыбысты өшіру'); },
    full,
  };
  const look = () => { box.classList.toggle('playing', !v.paused); $('play').forEach((b) => { b.innerHTML = v.paused ? I.play : I.pause; b.setAttribute('aria-label', v.paused ? 'Ойнату' : 'Тоқтату'); }); wake(); };
  const where = () => {
    seek.value = v.currentTime; seek.style.setProperty('--p', (v.duration ? v.currentTime / v.duration * 100 : 0) + '%'); seek.setAttribute('aria-valuetext', clock(v.currentTime));
    box.querySelector('.now').textContent = clock(v.currentTime);
    if (Math.abs(v.currentTime - saved) > 4) { saved = v.currentTime; localStorage.setItem(key, saved); }
  };
  box.onpointerdown = (e) => { finger = e.pointerType !== 'mouse'; };
  box.onclick = (e) => {
    const b = e.target.closest('[data-c]');
    if (b) { act[b.dataset.c](); wake(); } else if (e.target === v) {
      if (!finger || v.paused) act.play(); else if (box.classList.contains('awake')) box.classList.remove('awake'); else wake();
    }
  };
  box.ondblclick = (e) => { if (e.target === v && !finger) full(); };
  box.onpointermove = (e) => { if (e.pointerType === 'mouse') wake(); };
  seek.oninput = () => { v.currentTime = +seek.value; where(); wake(); };
  v.onplay = v.onpause = look; v.ontimeupdate = v.onseeked = where; v.oncontextmenu = () => false;
  v.onloadedmetadata = () => {
    seek.max = v.duration; box.querySelector('.end').textContent = clock(v.duration);
    const t = +localStorage.getItem(key) || 0; if (t > 5 && t < v.duration - 8) v.currentTime = t; where();
  };
  const fail = () => { if (dead) return; stream?.stop(); box.className = 'player empty'; box.innerHTML = '<p>Видео ашылмады. Интернетті тексеріп, бетті жаңарт.</p>'; };
  // Сапа: Авто, 1080p, 720p ... Қолмен таңдалғанға интернет жетпей тоқтап қалса, «Авто»-ға қайтады
  const sharp = (H) => {
    const b = $('sharp')[0], list = () => H.levels.map((l, i) => ({ i, h: Math.min(l.width, l.height) })).sort((x, y) => y.h - x.h); let choice = -1;
    const name = () => { b.textContent = choice < 0 ? 'Авто' : list().find((x) => x.i === choice)?.h + 'p'; }, ready = () => { b.hidden = H.levels.length < 2; name(); };
    H.on('hlsManifestParsed', ready); if (H.levels.length) ready();
    H.on('hlsError', (_, d) => { if (choice >= 0 && d.details === 'bufferStalledError' && H.bandwidthEstimate < H.levels[choice].bitrate) { H.currentLevel = choice = -1; name(); } });
    act.sharp = () => { const all = [-1, ...list().map((x) => x.i)]; H.currentLevel = choice = all[(all.indexOf(choice) + 1) % all.length]; name(); };
  };
  attach(v, url, renew, fail).then((s) => { if (dead) return s.stop(); stream = s; if (s.hls) sharp(s.hls); }).catch((e) => { console.error(e); fail(); });
  // Оқушының поштасы видео үстінде баяу орын ауыстырып тұрады: экранды түсіріп таратса, кімдікі екені көрінеді
  const wm = box.querySelector('.wm'), spots = [[30, 24], [4, 8], [38, 62], [10, 40], [44, 16], [6, 66], [34, 36]]; let at = 0; wm.textContent = email;
  const drift = () => { const s = spots[at++ % spots.length]; wm.style.left = s[0] + '%'; wm.style.top = s[1] + '%'; }, walk = setInterval(drift, 20000); drift();
  const keys = (e) => {
    if (e.key === 'Escape') return box.classList.remove('wide');
    if (/^(INPUT|BUTTON|A|TEXTAREA)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    const f = { ' ': act.play, ArrowLeft: act.back, ArrowRight: act.fwd }[e.key] || (e.code === 'KeyF' && full);
    if (f) { e.preventDefault(); f(); wake(); }
  };
  const left = () => { if (!document.fullscreenElement) box.classList.remove('wide'); };
  document.addEventListener('keydown', keys); document.addEventListener('fullscreenchange', left); wake();
  return () => { document.removeEventListener('keydown', keys); document.removeEventListener('fullscreenchange', left); clearTimeout(hide); clearInterval(walk); dead = true; v.pause(); stream?.stop(); };
}
