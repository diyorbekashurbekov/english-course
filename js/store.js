// Курстың мазмұны мен кірген адам туралы мәлімет. Бәрі Supabase-те (серверде) тұрады.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { config } from './config.js';

export const sb = createClient(config.url, config.key, { auth: { flowType: 'pkce' } });
export const must = ({ data, error }) => { if (error) throw error; return data; };
export const uid = () => crypto.randomUUID();

// Курс → кесте жолдары. Сақтағанда тек өзгерген жолдар жіберіледі.
const flat = (c) => ({
  site: [{ id: 1, name: c.site.name, word: c.site.word, lead: c.site.lead, teacher: c.site.teacher, phone: c.site.phone }],
  modules: c.modules.map((m, i) => ({ id: m.id, position: i + 1, title: m.title, text: m.text })),
  lessons: c.modules.flatMap((m) => m.lessons.map((l, i) => ({ id: l.id, module_id: m.id, position: i + 1, title: l.title, seconds: l.seconds, video: l.video, free: l.free, poster: l.poster }))),
});
const index = (rows) => new Map(rows.map((r) => [r.id, JSON.stringify(r)]));
let base = {}, line = Promise.resolve();

async function push(c) {
  const next = flat(c);
  for (const t of ['site', 'modules', 'lessons']) {
    const now = index(next[t]), changed = next[t].filter((r) => base[t].get(r.id) !== now.get(r.id));
    if (t === 'site') { for (const { id, ...r } of changed) must(await sb.from(t).update(r).eq('id', id)); } else if (changed.length) must(await sb.from(t).upsert(changed));
    for (const r of changed) base[t].set(r.id, now.get(r.id));
  }
  for (const t of ['lessons', 'modules']) {
    const now = new Set(next[t].map((r) => r.id)), gone = [...base[t].keys()].filter((id) => !now.has(id));
    if (gone.length) must(await sb.from(t).delete().in('id', gone));
    gone.forEach((id) => base[t].delete(id));
  }
}

export const store = {
  async course() {
    const [site, modules, lessons] = (await Promise.all([
      sb.from('site').select('*').single(), sb.from('modules').select('*').order('position'), sb.from('lessons').select('*').order('position'),
    ])).map(must);
    const c = { site, modules: modules.map((m) => ({ ...m, lessons: lessons.filter((l) => l.module_id === m.id) })) };
    const f = flat(c); base = { site: index(f.site), modules: index(f.modules), lessons: index(f.lessons) };
    return c;
  },
  // Қатар басылған сақтаулар кезекпен орындалады
  save(c) { const p = line.then(() => push(c)); line = p.catch(() => {}); return p; },
  // Кім кірді, курсы ашық па, мұғалім бе
  async me() {
    const u = must(await sb.auth.getSession()).session?.user;
    if (!u) return { user: null, open: false, admin: false };
    const [open, admin] = (await Promise.all([sb.rpc('has_access'), sb.rpc('am_admin')])).map(must);
    return { user: { email: u.email, name: u.user_metadata?.full_name || '' }, open: open === true, admin: admin === true };
  },
};
