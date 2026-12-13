// Entrega a la app los datos públicos de configuración (vienen de las variables de entorno de Vercel).
module.exports = function (req, res) {
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.status(200).json({
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseKey: process.env.SUPABASE_KEY || '',
    vapidPublicKey: process.env.VAPID_PUBLIC_KEY || ''
  });
};
