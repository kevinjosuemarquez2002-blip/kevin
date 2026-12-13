// Entrega a la app los datos públicos de configuración.
import { SB_URL, SB_KEY, rpc } from '../lib/comun.mjs';

export default async () => {
  let vapid = process.env.VAPID_PUBLIC_KEY || '';
  if (!vapid && SB_URL() && SB_KEY()) { try { vapid = (await rpc('vapid_publica')) || ''; } catch (e) { console.error(e); } }
  return Response.json({ supabaseUrl: SB_URL(), supabaseKey: SB_KEY(), vapidPublicKey: vapid },
    { headers: { 'Cache-Control': 'public, max-age=60' } });
};
export const config = { path: '/api/config' };
