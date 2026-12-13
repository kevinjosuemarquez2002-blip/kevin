// Manda un aviso (notificación push) a los clientes. Solo funciona con el PIN del dueño.
const webpush = require('web-push');

// Solo se envía a servidores de notificaciones reales (Google, Apple, Mozilla, Microsoft)
const PUSH_OK = /(^|\.)(googleapis\.com|push\.apple\.com|mozilla\.com|mozaws\.net|notify\.windows\.com)$/;

async function rpc(fn, args) {
  const key = process.env.SUPABASE_KEY;
  const headers = { 'Content-Type': 'application/json', apikey: key };
  if (key && key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
  const r = await fetch(process.env.SUPABASE_URL.replace(/\/+$/, '') + '/rest/v1/rpc/' + fn, {
    method: 'POST', headers, body: JSON.stringify(args)
  });
  if (!r.ok) throw new Error('Supabase ' + r.status + ': ' + (await r.text()));
  return r.json();
}

module.exports = async function (req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Usa POST' });
  try {
    const { SUPABASE_URL, SUPABASE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, CONTACTO } = process.env;
    if (!SUPABASE_URL || !SUPABASE_KEY || !VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
      return res.status(200).json({ error: 'Faltan variables de entorno en Vercel (SUPABASE_URL, SUPABASE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY).' });
    }
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const pin = String(body.pin || '');
    const grupo = String(body.grupo || 'todos');
    const mensaje = String(body.mensaje || '').trim().slice(0, 180);
    if (!mensaje) return res.status(200).json({ error: 'El mensaje está vacío.' });

    const d = await rpc('destinatarios_aviso', { p_pin: pin, p_grupo: grupo });
    if (d.error) return res.status(200).json({ error: d.error });

    let contacto = CONTACTO || 'mailto:dueno@ejemplo.com';
    if (!/^(mailto:|https:)/.test(contacto)) contacto = 'mailto:' + contacto;
    webpush.setVapidDetails(contacto, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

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
    return res.status(200).json({ enviados, total: subs.length });
  } catch (e) {
    console.error(e);
    return res.status(200).json({ error: 'Error en el servidor: ' + e.message });
  }
};
