// Funciones compartidas: leen la conexión a Supabase de las variables de Netlify.
export const SB_URL = () => (process.env.SUPABASE_URL || process.env.SUPABASE_DATABASE_URL || '').replace(/\/+$/, '');
export const SB_KEY = () => process.env.SUPABASE_KEY || process.env.SUPABASE_ANON_KEY ||
  Object.values(process.env).find(v => typeof v === 'string' && v.startsWith('sb_publishable_')) || '';

export async function rpc(fn, args) {
  const key = SB_KEY();
  const headers = { 'Content-Type': 'application/json', apikey: key };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
  const r = await fetch(SB_URL() + '/rest/v1/rpc/' + fn, { method: 'POST', headers, body: JSON.stringify(args || {}) });
  if (!r.ok) throw new Error('Supabase ' + r.status + ': ' + (await r.text()));
  return r.json();
}
