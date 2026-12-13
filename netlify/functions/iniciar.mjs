// Crea las llaves de avisos (una sola vez) y las guarda en Supabase. Requiere el PIN del dueño.
import webpush from 'web-push';
import { rpc } from '../lib/comun.mjs';

export default async (req) => {
  if (req.method !== 'POST') return Response.json({ error: 'Usa POST' }, { status: 405 });
  try {
    const { pin } = await req.json().catch(() => ({}));
    const k = await rpc('vapid_llaves', { p_pin: String(pin || '') });
    if (k.error) return Response.json({ error: k.error });
    if (k.pub) return Response.json({ ok: true, ya: true });
    const nuevas = webpush.generateVAPIDKeys();
    const r = await rpc('guardar_vapid', { p_pin: String(pin), p_pub: nuevas.publicKey, p_priv: nuevas.privateKey });
    return Response.json(r.error ? { error: r.error } : { ok: true, creadas: true });
  } catch (e) {
    console.error(e);
    return Response.json({ error: 'Error en el servidor: ' + e.message });
  }
};
export const config = { path: '/api/iniciar' };
