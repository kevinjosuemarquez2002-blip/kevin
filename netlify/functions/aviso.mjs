// Manda un aviso (notificación push) a los clientes. Solo funciona con el PIN del dueño.
import webpush from 'web-push';
import { SB_URL, SB_KEY, rpc } from '../lib/comun.mjs';

// Solo se envía a servidores de notificaciones reales (Google, Apple, Mozilla, Microsoft)
const PUSH_OK = /(^|\.)(googleapis\.com|push\.apple\.com|mozilla\.com|mozaws\.net|notify\.windows\.com)$/;

export default async (req) => {
  if (req.method !== 'POST') return Response.json({ error: 'Usa POST' }, { status: 405 });
  try {
    if (!SB_URL() || !SB_KEY()) return Response.json({ error: 'Falta conectar Supabase en Netlify.' });
    const body = await req.json().catch(() => ({}));
    const pin = String(body.pin || '');
    const grupo = String(body.grupo || 'todos');
    const mensaje = String(body.mensaje || '').trim().slice(0, 180);
    if (!mensaje) return Response.json({ error: 'El mensaje está vacío.' });

    const d = await rpc('destinatarios_aviso', { p_pin: pin, p_grupo: grupo });
    if (d.error) return Response.json({ error: d.error });

    let pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
    if (!pub || !priv) {
      const k = await rpc('vapid_llaves', { p_pin: pin });
      if (k.error) return Response.json({ error: k.error });
      pub = k.pub; priv = k.priv;
    }
    if (!pub || !priv) return Response.json({ error: 'Las llaves de avisos todavía no existen. Entra al panel con tu PIN y vuelve a intentar.' });
    let contacto = process.env.CONTACTO || 'mailto:dueno@ejemplo.com';
    if (!/^(mailto:|https:)/.test(contacto)) contacto = 'mailto:' + contacto;
    webpush.setVapidDetails(contacto, pub, priv);

    const payload = JSON.stringify({ title: 'La Dolce Vita Márquez', body: mensaje, url: '/#tarjeta' });
    const subs = (d.subs || []).filter(s => { try { return PUSH_OK.test(new URL(s.endpoint).hostname); } catch (e) { return false; } });

    const caducados = [];
    let enviados = 0;
    await Promise.all(subs.map(s =>
      webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 })
        .then(() => { enviados++; })
        .catch(err => { if (err && (err.statusCode === 404 || err.statusCode === 410)) caducados.push(s.endpoint); else console.error('push', err && err.statusCode, err && err.body); })
    ));

    await rpc('fin_aviso', { p_pin: pin, p_mensaje: mensaje, p_grupo: grupo, p_enviados: enviados, p_caducados: caducados });
    return Response.json({ enviados, total: subs.length });
  } catch (e) {
    console.error(e);
    return Response.json({ error: 'Error en el servidor: ' + e.message });
  }
};
export const config = { path: '/api/aviso' };
