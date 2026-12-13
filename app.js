/* La Dolce Vita Márquez · Tarjeta de sellos
   No necesitas editar este archivo: la configuración va en Vercel (variables de entorno). */
'use strict';

var META = 8;
var CFG = null;
var $ = function (s) { return document.querySelector(s); };
var LS = {
  get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
};
var token = function () { return LS.get('dv_token'); };
var pin = function () { return LS.get('dv_pin'); };

var ERR = {
  PIN_INCORRECTO: 'PIN incorrecto.',
  BLOQUEADO: 'Demasiados intentos con PIN equivocado. Espera 10 minutos.',
  NO_EXISTE: 'No encontré esa tarjeta.',
  DATOS: 'Revisa tu nombre y un teléfono de 10 dígitos.',
  INCOMPLETO: 'Todavía no junta los 8 sellos.',
  PIN_FORMATO: 'El PIN debe tener de 4 a 8 números (y no puede ser 000000).',
  SIN_CONFIG: 'Falta configurar la app: revisa las variables de entorno en Vercel.',
  RED: 'No hay conexión con el servidor. Intenta de nuevo.'
};
function msgErr(e) { var k = e && (e.message || e); return ERR[k] || ERR.RED; }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function hace(iso) {
  if (!iso) return 'sin visitas';
  var d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : 'hace ' + d + ' días';
}
function vibrar(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} }

/* ---------- Configuración y servidor ---------- */
async function cargarConfig() {
  try {
    var r = await fetch('/api/config', { cache: 'no-store' });
    if (r.ok) { CFG = await r.json(); LS.set('dv_cfg', JSON.stringify(CFG)); return; }
  } catch (e) {}
  try { CFG = JSON.parse(LS.get('dv_cfg')); } catch (e) { CFG = null; }
}

async function rpc(fn, args) {
  if (!CFG || !CFG.supabaseUrl || !CFG.supabaseKey) throw new Error('SIN_CONFIG');
  var h = { 'Content-Type': 'application/json', apikey: CFG.supabaseKey };
  if (CFG.supabaseKey.indexOf('eyJ') === 0) h.Authorization = 'Bearer ' + CFG.supabaseKey;
  var r = await fetch(CFG.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/rpc/' + fn, {
    method: 'POST', headers: h, body: JSON.stringify(args || {})
  });
  if (!r.ok) { try { console.error(fn, r.status, await r.text()); } catch (e) {} throw new Error('RED'); }
  return r.json();
}

/* ---------- Navegación ---------- */
var VISTAS = ['inicio', 'tarjeta', 'dueno', 'mostrador', 'panel'];
function ir(v) {
  if (VISTAS.indexOf(v) < 0) v = 'inicio';
  if ((v === 'mostrador' || v === 'panel') && !pin()) v = 'dueno';
  VISTAS.forEach(function (x) { $('#v-' + x).classList.toggle('hide', x !== v); });
  document.querySelectorAll('nav button').forEach(function (b) {
    b.classList.toggle('a', b.dataset.v === v);
  });
  if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
  window.scrollTo(0, 0);
  if (v !== 'mostrador') detenerCamara();
  if (v === 'tarjeta') mostrarTarjeta(); else pararSondeo();
  if (v === 'panel') cargarPanel();
  if (v === 'dueno') setTimeout(function () { $('#pin').focus(); }, 100);
}
function navDueno() {
  document.querySelectorAll('nav .dueno').forEach(function (b) { b.classList.toggle('hide', !pin()); });
}

/* ---------- Tarjeta del cliente ---------- */
var ultSellos = null, sondeo = null;

async function mostrarTarjeta() {
  var t = token();
  $('#registro').classList.toggle('hide', !!t);
  $('#mi-tarjeta').classList.toggle('hide', !t);
  if (!t) return;
  dibujarQR(t);
  var c = null; try { c = JSON.parse(LS.get('dv_card')); } catch (e) {}
  if (c && ultSellos === null) pintarTarjeta(c);
  actualizarBotones();
  await refrescarTarjeta();
  iniciarSondeo();
  sincronizarAvisos();
}

async function refrescarTarjeta() {
  var t = token(); if (!t) return;
  try {
    var c = await rpc('ver_tarjeta', { p_token: t });
    if (c.error === 'NO_EXISTE') { LS.del('dv_token'); LS.del('dv_card'); ultSellos = null; mostrarTarjeta(); return; }
    LS.set('dv_card', JSON.stringify(c));
    pintarTarjeta(c);
    $('#estado-red').textContent = '';
  } catch (e) {
    $('#estado-red').textContent = 'Sin conexión: te muestro tu tarjeta guardada. Tu QR funciona igual.';
  }
}

function pintarTarjeta(c) {
  var prev = ultSellos;
  if (prev !== null && c.sellos === prev && $('#stamps').children.length) return; // sin cambios
  ultSellos = c.sellos;
  var n = Math.min(c.sellos, META);
  $('#cnt').textContent = n + ' de ' + META;
  $('#cn').textContent = c.nombre || '';
  var h = '';
  for (var i = 0; i < META; i++) {
    var on = i < n, nuevo = on && (prev === null || i >= prev);
    var delay = prev === null ? i * 70 : 0;
    h += '<div class="s' + (on ? ' on' : '') + (nuevo ? ' pop' : '') + '" style="animation-delay:' + delay + 'ms">' + (on ? '☕' : '') + '</div>';
  }
  $('#stamps').innerHTML = h;
  $('#premio').classList.toggle('hide', c.sellos < META);
  $('#premios-total').textContent = c.premios ? ('Premios ganados: ' + c.premios) : '';
  if (prev !== null && c.sellos !== prev) vibrar(c.sellos >= META ? [100, 60, 100, 60, 200] : 120);
}

function dibujarQR(t) {
  var q = $('#qr');
  if (q.dataset.t === t) return;
  q.innerHTML = ''; q.dataset.t = t;
  try { new QRCode(q, { text: 'DV:' + t, width: 190, height: 190, correctLevel: QRCode.CorrectLevel.M }); }
  catch (e) { q.textContent = 'DV:' + t; }
}

function iniciarSondeo() {
  pararSondeo();
  sondeo = setInterval(function () { if (document.visibilityState === 'visible') refrescarTarjeta(); }, 6000);
}
function pararSondeo() { if (sondeo) clearInterval(sondeo); sondeo = null; }

async function registrar(ev) {
  ev.preventDefault();
  var b = $('#r-btn'); b.disabled = true; $('#r-msg').textContent = 'Creando tu tarjeta…';
  try {
    var r = await rpc('registrar_cliente', { p_nombre: $('#r-nombre').value, p_telefono: $('#r-tel').value });
    if (r.error) throw new Error(r.error);
    LS.set('dv_token', r.token); LS.del('dv_card'); ultSellos = null;
    $('#r-msg').textContent = '';
    mostrarTarjeta();
  } catch (e) { $('#r-msg').textContent = msgErr(e); }
  finally { b.disabled = false; }
}

function salir() {
  if (!confirm('¿Quitar esta tarjeta de este celular? Podrás recuperarla con el mismo teléfono.')) return;
  LS.del('dv_token'); LS.del('dv_card'); LS.del('dv_push'); ultSellos = null;
  var q = $('#qr'); q.innerHTML = ''; q.dataset.t = '';
  mostrarTarjeta();
}

/* ---------- Instalar y avisos ---------- */
var pedirInstalar = null;
var esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function instalada() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
function pushSoportado() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }

window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); pedirInstalar = e; actualizarBotones(); });
window.addEventListener('appinstalled', function () { pedirInstalar = null; actualizarBotones(); });

function actualizarBotones() {
  $('#b-instalar').classList.toggle('hide', instalada() || (!pedirInstalar && !esIOS));
  var activos = LS.get('dv_push') === '1' && pushSoportado() && Notification.permission === 'granted';
  $('#b-avisos').classList.toggle('hide', activos);
}

async function instalar() {
  if (pedirInstalar) {
    pedirInstalar.prompt();
    try { await pedirInstalar.userChoice; } catch (e) {}
    pedirInstalar = null; actualizarBotones();
  } else {
    $('#ayuda-ios').classList.toggle('hide');
  }
}

function b64ToU8(s) {
  var p = '='.repeat((4 - s.length % 4) % 4);
  var b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
  var u = new Uint8Array(b.length);
  for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
}

async function suscribir() {
  var reg = await navigator.serviceWorker.ready;
  var sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(CFG.vapidPublicKey) });
  var j = sub.toJSON();
  var r = await rpc('guardar_suscripcion', { p_token: token(), p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
  if (r.error) throw new Error(r.error);
  LS.set('dv_push', '1');
}

async function activarAvisos() {
  var m = $('#av-msg');
  if (esIOS && !instalada()) {
    m.textContent = 'En iPhone primero instálala: botón Compartir ⬆️ → “Agregar a inicio”, ábrela desde el ícono y vuelve a tocar este botón.';
    $('#ayuda-ios').classList.remove('hide');
    return;
  }
  if (!pushSoportado()) { m.textContent = 'Este navegador no permite avisos. Prueba con Chrome (Android) o Safari (iPhone).'; return; }
  if (!CFG || !CFG.vapidPublicKey) { m.textContent = 'Los avisos todavía no están configurados en el café.'; return; }
  var p = await Notification.requestPermission();
  if (p !== 'granted') { m.textContent = 'No se activaron. Si cambias de opinión, permítelos en los ajustes del navegador.'; return; }
  m.textContent = 'Activando…';
  try { await suscribir(); m.textContent = '¡Listo! Te avisaremos de promos. 🔔'; vibrar(80); }
  catch (e) { console.error(e); m.textContent = 'No se pudieron activar los avisos. Intenta de nuevo.'; }
  actualizarBotones();
}

async function sincronizarAvisos() {
  // Si ya dio permiso, vuelve a guardar la suscripción (el celular a veces la renueva)
  try {
    if (pushSoportado() && Notification.permission === 'granted' && LS.get('dv_push') === '1' && CFG && CFG.vapidPublicKey) await suscribir();
  } catch (e) {}
}

/* ---------- Dueño: entrar ---------- */
function errorDueno(code, dondeMsg) {
  if (code === 'PIN_INCORRECTO') { LS.del('dv_pin'); navDueno(); ir('dueno'); $('#pin-msg').textContent = 'Tu PIN cambió o ya no es válido. Escríbelo de nuevo.'; return; }
  (dondeMsg || mostrarRes)('no', esc(msgErr(code)));
}

async function entrar(ev) {
  ev.preventDefault();
  var p = $('#pin').value.trim(), b = $('#pin-btn');
  b.disabled = true; $('#pin-msg').textContent = 'Revisando…';
  try {
    var r = await rpc('entrar_dueno', { p_pin: p });
    if (r.error) throw new Error(r.error);
    LS.set('dv_pin', p); $('#pin').value = ''; $('#pin-msg').textContent = '';
    navDueno();
    ir(p === '000000' ? 'panel' : 'mostrador');
  } catch (e) { $('#pin-msg').textContent = msgErr(e); }
  finally { b.disabled = false; }
}

function cerrarSesion() {
  if (!confirm('¿Cerrar la sesión de dueño en este celular?')) return;
  LS.del('dv_pin'); navDueno(); ir('inicio');
}

/* ---------- Mostrador ---------- */
var lector = null, procesando = false, tokenActual = null;

function cargarLector() {
  if (window.Html5Qrcode) return Promise.resolve();
  return new Promise(function (ok, no) {
    var s = document.createElement('script');
    s.src = 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js';
    s.onload = ok; s.onerror = no; document.head.appendChild(s);
  });
}

async function botonCamara() { if (lector) detenerCamara(); else abrirCamara(); }

async function abrirCamara() {
  try { await cargarLector(); } catch (e) { mostrarRes('no', 'No se pudo cargar el lector. Revisa tu internet.'); return; }
  if (lector) return;
  $('#res').innerHTML = '';
  lector = new Html5Qrcode('lector');
  try {
    await lector.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 230, height: 230 } }, alLeer, function () {});
    $('#b-cam').textContent = '⏹ Cerrar cámara';
  } catch (e) {
    lector = null;
    mostrarRes('no', 'No pude abrir la cámara. Dale permiso de cámara a esta página en los ajustes del navegador.');
  }
}

async function detenerCamara() {
  if (!lector) return;
  var l = lector; lector = null;
  try { await l.stop(); l.clear(); } catch (e) {}
  $('#b-cam').textContent = '📷 Abrir cámara';
}

function pausar() { try { lector && lector.pause(true); } catch (e) {} }
function seguirEscaneando() { $('#res').innerHTML = ''; try { lector && lector.resume(); } catch (e) {} }

function alLeer(txt) {
  if (procesando) return;
  pausar();
  var m = /^DV:([0-9a-f-]{36})$/i.exec(String(txt).trim());
  if (!m) { mostrarRes('no', 'Ese QR no es una tarjeta de La Dolce Vita.'); return; }
  sellarToken(m[1]);
}

function mostrarRes(tipo, html, conCanje) {
  var extra = '';
  if (conCanje) extra += '<button class="btn" data-accion="canjear">🎁 Canjear premio (reinicia la tarjeta)</button>';
  if (lector) extra += '<button class="btn o" data-accion="siguiente">Escanear siguiente</button>';
  $('#res').innerHTML = '<div class="res ' + (tipo || 'info') + '">' + html + extra + '</div>';
}

async function sellarToken(tk) {
  procesando = true; tokenActual = tk;
  mostrarRes('info', 'Sellando…');
  try {
    var r = await rpc('sellar', { p_pin: pin(), p_token: tk });
    if (r.error) return errorDueno(r.error);
    var nom = esc(r.nombre);
    if (r.estado === 'SELLADO') {
      var listo = r.sellos >= META;
      mostrarRes('ok', '☕ Sello puesto a ' + nom + ' · lleva ' + r.sellos + ' de ' + META +
        (listo ? '<br>🎉 ¡Completó su tarjeta! Su <u>siguiente</u> bebida es gratis.' : ''));
      vibrar(120);
    } else if (r.estado === 'RECIENTE') {
      mostrarRes('no', '🔒 Ya le sellaste hace poco a ' + nom + ' (lleva ' + r.sellos + ' de ' + META + '). Podrás sellar otra vez en ' + r.minutos + ' min.');
      vibrar([60, 40, 60]);
    } else if (r.estado === 'PREMIO_LISTO') {
      mostrarRes('ok', '🎁 ' + nom + ' tiene su bebida GRATIS lista.', true);
      vibrar([100, 60, 100]);
    }
    if (r.hoy != null) $('#hoy').textContent = 'Clientes hoy: ' + r.hoy;
  } catch (e) { mostrarRes('no', esc(msgErr(e))); }
  finally { procesando = false; }
}

async function canjear() {
  if (!tokenActual || !confirm('¿Canjear la bebida gratis? La tarjeta vuelve a 0.')) return;
  try {
    var r = await rpc('canjear', { p_pin: pin(), p_token: tokenActual });
    if (r.error) return errorDueno(r.error);
    mostrarRes('ok', '✅ Premio canjeado para ' + esc(r.nombre) + '. Su tarjeta empieza de nuevo en 0.');
    $('#m-res').innerHTML = '';
  } catch (e) { mostrarRes('no', esc(msgErr(e))); }
}

async function buscarTel() {
  var box = $('#m-res');
  box.innerHTML = '<p class="sub">Buscando…</p>';
  try {
    var r = await rpc('buscar_cliente', { p_pin: pin(), p_telefono: $('#m-tel').value });
    if (r.error) { if (r.error === 'PIN_INCORRECTO') return errorDueno(r.error); box.innerHTML = '<p class="sub">' + esc(msgErr(r.error)) + '</p>'; return; }
    box.innerHTML = '<div class="res info">' + esc(r.nombre) + ' · ' + Math.min(r.sellos, META) + ' de ' + META + ' sellos' +
      '<button class="btn g" data-accion="sellar-tel" data-token="' + esc(r.token) + '">Sellar a ' + esc(r.nombre) + '</button></div>';
  } catch (e) { box.innerHTML = '<p class="sub">' + esc(msgErr(e)) + '</p>'; }
}

/* ---------- Panel ---------- */
async function cargarPanel() {
  $('#pin-aviso').classList.toggle('hide', pin() !== '000000');
  try {
    var r = await rpc('resumen_dueno', { p_pin: pin() });
    if (r.error) return errorDueno(r.error, function (t, h) { $('#segs').innerHTML = '<p class="sub">' + h + '</p>'; });
    $('#st-hoy').textContent = r.hoy; $('#st-total').textContent = r.total;
    $('#st-premios').textContent = r.premios; $('#st-subs').textContent = r.suscritos;
    $('#segs').innerHTML =
      grupo('Vienen seguido', '3 o más visitas en 14 días', 'var(--g)', '#06241a', r.seguido) +
      grupo('Cerca de su premio', 'A 2 sellos o menos', '#e9cf7a', '#06241a', r.cerca) +
      grupo('Dejaron de venir', 'Más de 14 días sin venir', 'var(--g2)', '#f3e7c4', r.lejos);
    $('#hist-premios').innerHTML = r.ultimos_premios.length
      ? '<div class="lista" style="margin:0">' + r.ultimos_premios.map(function (p) {
          return '<div><b>' + esc(p.nombre) + '</b><span>' + new Date(p.fecha).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }) + '</span></div>';
        }).join('') + '</div>'
      : '<p class="sub" style="margin:0">Todavía nadie ha canjeado.</p>';
    $('#hist-avisos').innerHTML = r.ultimos_avisos.length
      ? '<p class="sub" style="margin:14px 0 4px">Últimos avisos</p><div class="lista" style="margin:0">' + r.ultimos_avisos.map(function (a) {
          return '<div><span>' + esc(a.mensaje) + '</span><span>' + a.enviados + ' · ' + hace(a.fecha) + '</span></div>';
        }).join('') + '</div>'
      : '';
  } catch (e) { $('#segs').innerHTML = '<p class="sub">' + esc(msgErr(e)) + '</p>'; }
}

function grupo(titulo, desc, fondo, letra, lista) {
  var nombres = lista.slice(0, 3).map(function (c) { return esc(c.nombre); }).join(' · ') || '—';
  var filas = lista.map(function (c) {
    return '<div><span><b style="color:var(--ink)">' + esc(c.nombre) + '</b><br><a href="tel:' + esc(c.telefono) + '">' + esc(c.telefono) + '</a></span>' +
      '<span style="text-align:right">' + Math.min(c.sellos, META) + '/' + META + ' sellos<br>' + hace(c.ultima) + '</span></div>';
  }).join('');
  return '<details><summary class="seg"><div class="n" style="background:' + fondo + ';color:' + letra + '">' + lista.length + '</div>' +
    '<div><b>' + titulo + '</b><small>' + desc + '</small><small>' + nombres + (lista.length ? ' · <u>ver todos</u>' : '') + '</small></div></summary>' +
    (lista.length ? '<div class="lista">' + filas + '</div>' : '') + '</details>';
}

async function enviarAviso() {
  var msg = $('#msg').value.trim(), g = $('#para'), res = $('#avres');
  if (!msg) { res.textContent = 'Escribe el mensaje primero.'; return; }
  if (!confirm('¿Mandar este aviso a “' + g.options[g.selectedIndex].text + '”?\n\n' + msg)) return;
  var b = $('#b-aviso'); b.disabled = true; res.textContent = 'Enviando…';
  try {
    var r = await fetch('/api/aviso', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: pin(), mensaje: msg, grupo: g.value }) });
    var j = await r.json();
    if (j.error === 'PIN_INCORRECTO') return errorDueno(j.error);
    if (j.error) { res.textContent = ERR[j.error] || j.error; return; }
    res.textContent = j.total
      ? '✅ Enviado a ' + j.enviados + ' de ' + j.total + ' celulares con avisos activados.'
      : 'Nadie de ese grupo ha activado los avisos todavía. Invita a tus clientes a tocar “Activar avisos” en su tarjeta.';
    cargarPanel();
  } catch (e) { res.textContent = ERR.RED; }
  finally { b.disabled = false; }
}

async function cambiarPin() {
  var n = $('#pin-nuevo').value.trim(), res = $('#pin-res');
  if (!/^\d{4,8}$/.test(n) || n === '000000') { res.textContent = ERR.PIN_FORMATO; return; }
  try {
    var r = await rpc('cambiar_pin', { p_pin: pin(), p_nuevo: n });
    if (r.error) { if (r.error === 'PIN_INCORRECTO') return errorDueno(r.error); res.textContent = msgErr(r.error); return; }
    LS.set('dv_pin', n); $('#pin-nuevo').value = '';
    res.textContent = '✅ PIN cambiado. Apúntalo en un lugar seguro.';
    $('#pin-aviso').classList.add('hide');
  } catch (e) { res.textContent = msgErr(e); }
}

/* ---------- Arranque ---------- */
document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-v],[data-ir],[data-accion]');
  if (!t) return;
  if (t.dataset.v) return ir(t.dataset.v);
  if (t.dataset.ir) return ir(t.dataset.ir);
  var a = t.dataset.accion;
  if (a === 'canjear') canjear();
  if (a === 'siguiente') seguirEscaneando();
  if (a === 'sellar-tel') { $('#m-res').innerHTML = ''; window.scrollTo(0, 0); sellarToken(t.dataset.token); }
});
$('#f-registro').addEventListener('submit', registrar);
$('#f-pin').addEventListener('submit', entrar);
$('#b-salir').addEventListener('click', salir);
$('#b-instalar').addEventListener('click', instalar);
$('#b-avisos').addEventListener('click', activarAvisos);
$('#b-cam').addEventListener('click', botonCamara);
$('#b-buscar').addEventListener('click', buscarTel);
$('#b-aviso').addEventListener('click', enviarAviso);
$('#b-pin').addEventListener('click', cambiarPin);
$('#b-cerrar').addEventListener('click', cerrarSesion);
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'visible' && !$('#v-tarjeta').classList.contains('hide')) refrescarTarjeta();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(function (e) { console.warn('SW', e); });

(async function () {
  navDueno();
  var inicial = location.hash.slice(1) || (pin() ? 'mostrador' : token() ? 'tarjeta' : 'inicio');
  try { CFG = JSON.parse(LS.get('dv_cfg')); } catch (e) { CFG = null; }
  if (CFG) { ir(inicial); cargarConfig(); }      // abre al instante con la config guardada
  else { await cargarConfig(); ir(inicial); }
})();
