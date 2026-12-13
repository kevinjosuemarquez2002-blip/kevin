// Entrega a la app los datos públicos de configuración (variables de entorno de Netlify).
export default async () => {
  return Response.json({
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseKey: process.env.SUPABASE_KEY || '',
    vapidPublicKey: process.env.VAPID_PUBLIC_KEY || ''
  }, { headers: { 'Cache-Control': 'public, max-age=300' } });
};
export const config = { path: '/api/config' };
