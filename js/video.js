// Видео Bunny Stream-де тұрады. Кілттер серверде, браузерге тек уақытша рұқсат келеді.
import { sb, must } from './store.js';

async function call(body) {
  const { data, error } = await sb.functions.invoke('video', { body });
  if (error) {
    let code = 'server';
    try { code = (await error.context.json()).error || code; } catch {}
    throw Object.assign(new Error(code), { code });
  }
  return data;
}

const hlsLib = () => import('https://cdn.jsdelivr.net/npm/hls.js@1/+esm');
export async function playUrl(lesson) {
  hlsLib().catch(() => {}); // ойнатқыш пен сілтеме қатар жүктеледі, видео тезірек ашылады
  return (await call({ action: 'play', lesson })).url;
}

// Видеоны ойнатқышқа қосу. Жеңіл сападан тез ашылады да, интернет жетсе өзі 1080p-ға көтеріледі.
// Сілтеме 30 минутта ескіреді; ескірсе renew() жаңасын алып, видео сол жерінен жалғасады.
export async function attach(v, src, renew, onFail) {
  let last = 0, healed = 0;
  const fresh = async () => { if (Date.now() - last < 20000) return null; last = Date.now(); return renew().catch(() => null); };
  const { default: Hls } = await hlsLib();
  if (!Hls.isSupported()) {
    v.src = src;
    const bad = async () => { const t = v.currentTime, go = !v.paused, u = await fresh(); if (!u) return onFail(); v.src = u; v.currentTime = t; if (go) v.play().catch(() => {}); };
    v.addEventListener('error', bad);
    return { stop() { v.removeEventListener('error', bad); v.removeAttribute('src'); v.load(); } };
  }
  const h = new Hls({
    capLevelToPlayerSize: false, abrEwmaDefaultEstimate: 1_500_000, abrEwmaFastVoD: 2, abrEwmaSlowVoD: 6,
    abrBandWidthUpFactor: 0.8, startFragPrefetch: true, maxBufferLength: 30, maxMaxBufferLength: 120,
  });
  h.on(Hls.Events.ERROR, async (_, d) => {
    if (d.type === Hls.ErrorTypes.NETWORK_ERROR && [401, 403].includes(d.response?.code)) {
      const go = !v.paused, u = await fresh(); if (!u) { if (d.fatal) onFail(); return; }
      const t = v.currentTime; h.config.startPosition = t; h.loadSource(u); h.startLoad(t); if (go) v.play().catch(() => {});
    } else if (d.fatal) {
      if (healed++ > 5) return onFail();
      if (d.type === Hls.ErrorTypes.MEDIA_ERROR) h.recoverMediaError(); else setTimeout(() => { if (h.media) { if (h.levels.length) h.startLoad(); else h.loadSource(h.url || src); } }, 3000);
    }
  });
  h.loadSource(src); h.attachMedia(v);
  return { hls: h, stop: () => h.destroy() };
}

export const guids = async () => new Map(must(await sb.from('videos').select('lesson_id,guid')).map((r) => [r.lesson_id, r.guid]));
export const guidOf = async (lesson) => must(await sb.from('videos').select('guid').eq('lesson_id', lesson).maybeSingle())?.guid || null;
export const status = (guid) => call({ action: 'status', guid }); // 4 - дайын, 5 және 6 - қате
export const erase = (guid) => call({ action: 'remove', guid });

// Мұғалімнің файлы Bunny-ге тікелей, бөліктеп жүктеледі. Интернет үзілсе, өзі жалғастырады.
export async function upload(lesson, title, file, onProgress) {
  const s = await call({ action: 'upload', title });
  const { Upload } = await import('https://cdn.jsdelivr.net/npm/tus-js-client@4/+esm');
  try {
    await new Promise((ok, no) => new Upload(file, {
      endpoint: 'https://video.bunnycdn.com/tusupload', retryDelays: [0, 3000, 5000, 10000, 20000, 60000, 60000], chunkSize: 50 * 1024 * 1024,
      headers: { AuthorizationSignature: s.signature, AuthorizationExpire: String(s.expires), VideoId: s.guid, LibraryId: s.library },
      metadata: { filetype: file.type, title }, onProgress: (sent, total) => onProgress(sent / total), onError: no, onSuccess: ok,
    }).start());
    const old = await guidOf(lesson);
    must(await sb.from('videos').upsert({ lesson_id: lesson, guid: s.guid, uploaded_at: new Date().toISOString() }));
    if (old) erase(old).catch(console.error);
    return s.guid;
  } catch (e) { erase(s.guid).catch(() => {}); throw e; }
}

// Алдыңғы сурет
export async function putPoster(lesson, blob) {
  const path = `${lesson}/${Date.now().toString(36)}.jpg`;
  must(await sb.storage.from('posters').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }));
  return sb.storage.from('posters').getPublicUrl(path).data.publicUrl;
}
export const dropPoster = (url) => url && sb.storage.from('posters').remove([url.split('/posters/')[1]]);
