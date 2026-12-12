// «video» функциясы: сайт пен Bunny (видео қоймасы) арасындағы күзетші.
// Баптаулар тек осында, Supabase Secrets ішінде: BUNNY_LIBRARY, BUNNY_HOST, BUNNY_API_KEY, BUNNY_TOKEN_KEY.
//   play   - сабақ оқушыға ашық болса, 30 минутқа жарамды видео сілтемесі
//   upload - мұғалімге: тікелей жүктеуге уақытша рұқсат
//   status - мұғалімге: видео өңделіп болды ма
//   remove - мұғалімге: ескі видеоны өшіру
import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (k: string) => (Deno.env.get(k) ?? '').trim();
const LIB = env('BUNNY_LIBRARY'), HOST = env('BUNNY_HOST'), KEY = env('BUNNY_API_KEY'), TOKEN = env('BUNNY_TOKEN_KEY');
const TTL = 30 * 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const sha = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function signedPlaylist(guid: string) {
  const expires = Math.floor(Date.now() / 1000) + TTL, dir = `/${guid}/`;
  const token = b64url(await sha(TOKEN + dir + expires + 'token_path=' + dir));
  return `https://${HOST}/bcdn_token=${token}&expires=${expires}&token_path=${encodeURIComponent(dir)}${dir}playlist.m3u8`;
}
const bunny = (path: string, init: RequestInit = {}) =>
  fetch(`https://video.bunnycdn.com/library/${LIB}/videos${path}`, { ...init, headers: { AccessKey: KEY, accept: 'application/json', 'content-type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { action, lesson, guid, title } = await req.json();
    const url = env('SUPABASE_URL');
    const user = createClient(url, env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const may = async (f: string, a?: Record<string, unknown>) => {
      const { data, error } = await user.rpc(f, a);
      if (error) { console.error(f, error.message); return false; } // рұқсат анықталмаса, жабық деп есептейміз
      return data === true;
    };
    const ready = LIB && HOST && KEY && TOKEN;

    if (action === 'play') {
      if (!UUID.test(String(lesson))) return json({ error: 'bad' }, 400);
      if (!(await may('can_watch', { lesson }))) return json({ error: 'locked' }, 403);
      if (!ready) return json({ error: 'setup' }, 503);
      const admin = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY'));
      const { data, error } = await admin.from('videos').select('guid').eq('lesson_id', lesson).maybeSingle();
      if (error) throw error;
      return data ? json({ url: await signedPlaylist(data.guid) }) : json({ error: 'none' }, 404);
    }

    if (!(await may('am_admin'))) return json({ error: 'admin' }, 403);
    if (!ready) return json({ error: 'setup' }, 503);

    if (action === 'upload') {
      const r = await bunny('', { method: 'POST', body: JSON.stringify({ title: String(title || 'Сабақ').slice(0, 200) }) });
      if (!r.ok) { console.error('bunny', r.status, await r.text()); return json({ error: 'bunny' }, 502); }
      const v = await r.json(), expires = Math.floor(Date.now() / 1000) + 24 * 3600;
      return json({ guid: v.guid, library: LIB, expires, signature: hex(await sha(LIB + KEY + expires + v.guid)) });
    }
    if (!UUID.test(String(guid))) return json({ error: 'bad' }, 400);
    if (action === 'status') {
      const r = await bunny('/' + guid);
      if (!r.ok) return json({ error: r.status === 404 ? 'none' : 'bunny' }, r.status === 404 ? 404 : 502);
      const v = await r.json();
      return json({ status: v.status, length: v.length, progress: v.encodeProgress });
    }
    if (action === 'remove') {
      const r = await bunny('/' + guid, { method: 'DELETE' });
      return json({ ok: r.ok || r.status === 404 });
    }
    return json({ error: 'action' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: 'server' }, 500);
  }
});
