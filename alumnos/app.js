/* Zona alumnos de bastiantrainer.cl
   - Alumno: ve su rutina por días, anota kg y reps por serie, ve el video al tocar el ejercicio.
   - Profe (rol admin): activa cuentas, pone vencimiento y edita las rutinas.
   Si config.js no tiene supabaseUrl, funciona en MODO DEMO. */
(function () {
  'use strict';

  var CFG = window.BT_CONFIG || {};
  var DEMO = !CFG.supabaseUrl;
  var app = document.getElementById('app');

  // ---------- utilidades ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fechaLocal(d) { return d.toLocaleDateString('en-CA'); }       // AAAA-MM-DD en hora local
  function hoy() { return fechaLocal(new Date()); }
  function haceDias(n) { var d = new Date(); d.setDate(d.getDate() - n); return fechaLocal(d); }
  function fmtFecha(f) {
    if (!f) return '';
    return new Date(f + 'T12:00:00').toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: f.slice(0, 4) === hoy().slice(0, 4) ? undefined : 'numeric' });
  }
  var DIAS = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  var DIAS_C = ['', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
  function diaSemanaHoy() { return ((new Date().getDay() + 6) % 7) + 1; }
  function num(v) { var n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; }
  function primerNumero(t) { var m = String(t || '').match(/\d+/); return m ? parseInt(m[0], 10) : null; }
  function fmtKg(k) { return k == null ? '–' : String(+k).replace('.', ','); }
  function fmtSeg(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function descansoTxt(s) { return !s ? 'sin descanso' : s < 60 ? s + ' s' : (s % 60 ? fmtSeg(s) + ' min' : s / 60 + ' min'); }
  function porOrden(a, b) { return (a.orden - b.orden) || (a.id > b.id ? 1 : -1); }
  function iniciales(n) { return (n || '?').trim().split(/\s+/).slice(0, 2).map(function (p) { return p[0]; }).join('').toUpperCase(); }
  // Teléfono: solo números; 9XXXXXXXX (celular chileno) pasa a 569XXXXXXXX
  function normalizarTel(t) {
    var d = String(t || '').replace(/\D/g, '');
    if (d.length === 9 && d[0] === '9') d = '56' + d;
    return d.length >= 8 && d.length <= 15 ? d : null;
  }
  function fmtTel(d) {
    if (!d) return '';
    var m = String(d).match(/^56(9)(\d{4})(\d{4})$/);
    return m ? '+56 ' + m[1] + ' ' + m[2] + ' ' + m[3] : '+' + d;
  }
  function waA(tel, msg) { return 'https://wa.me/' + tel + (msg ? '?text=' + encodeURIComponent(msg) : ''); }
  function wa(msg) { return 'https://wa.me/' + String(CFG.whatsapp || '').replace(/\D/g, '') + (msg ? '?text=' + encodeURIComponent(msg) : ''); }

  var ICONOS = {
    abajo: '<path d="M6 9l6 6 6-6"/>', arriba: '<path d="M6 15l6-6 6 6"/>', check: '<path d="M5 12l5 5L20 7"/>',
    editar: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>', borrar: '<path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/>',
    volver: '<path d="M15 6l-6 6 6 6"/>', play: '<path d="M8 5v14l11-7z"/>', whatsapp: '<path d="M3 21l1.7-5A8.5 8.5 0 1 1 8 19.3L3 21z"/>',
    foto: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 8"/>',
    alerta: '<path d="M12 3l10 18H2L12 3z"/><path d="M12 10v5M12 18v.5"/>',
    calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    fuego: '<path d="M12 3c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-8z"/>',
    buscar: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    mensaje: '<path d="M4 5h16v11H9l-5 4z"/>',
    camara: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'
  };
  function ic(n) { return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + ICONOS[n] + '</svg>'; }

  // Links de Google Drive o YouTube -> URL para incrustar
  function videoEmbed(url) {
    if (!url) return null;
    var m = String(url).match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]{20,})/);
    if (m) return 'https://drive.google.com/file/d/' + m[1] + '/preview';
    m = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/))([\w-]{11})/);
    if (m) return 'https://www.youtube-nocookie.com/embed/' + m[1] + '?rel=0&playsinline=1';
    return null;
  }
  // Adivina el formato por el link: YouTube normal es horizontal; Shorts y Drive (celular) vertical
  function formatoSugerido(url) {
    return /youtu\.be\/|youtube\.com\/(watch|embed)/.test(String(url || '')) ? 'horizontal' : 'vertical';
  }
  function iframeVideo(url, titulo, formato) {
    var src = videoEmbed(url);
    if (!src) return '';
    return '<div class="video' + (formato === 'horizontal' ? ' h' : '') + '"><iframe src="' + esc(src) + '" title="Video: ' + esc(titulo) + '" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>';
  }

  var avisoT;
  function aviso(t) {
    var el = document.querySelector('.aviso');
    if (!el) { el = document.createElement('div'); el.className = 'aviso'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = t; el.classList.remove('oculto');
    clearTimeout(avisoT); avisoT = setTimeout(function () { el.classList.add('oculto'); }, 2600);
  }
  function errorTxt(e) {
    var m = (e && (e.message || e.error_description)) || String(e);
    if (/Invalid login/i.test(m)) return 'Correo o clave incorrectos.';
    if (/already registered/i.test(m)) return 'Ese correo ya tiene cuenta. Ingresa con tu clave.';
    if (/at least 6/i.test(m)) return 'La clave debe tener al menos 6 caracteres.';
    if (/not confirmed/i.test(m)) return 'Falta confirmar tu correo. Revisa tu bandeja de entrada.';
    if (/should be different/i.test(m)) return 'La clave nueva tiene que ser distinta a la que tienes ahora.';
    if (/rate limit|too many/i.test(m)) return 'Demasiados intentos. Espera un rato y vuelve a probar.';
    if (/Failed to fetch|NetworkError/i.test(m)) return 'Sin conexión. Revisa tu internet.';
    if (/propios permisos/i.test(m)) return 'No puedes quitarte tus propios permisos de coach.';
    if (/row-level security|permission/i.test(m)) return 'No tienes permiso para hacer eso.';
    return m;
  }

  // ---------- Biblioteca: textos y ayudas ----------
  var NIVELES = { facil: 'Fácil', intermedio: 'Intermedio', dificil: 'Difícil' };
  var NIVEL_CLASE = { facil: 'activo', intermedio: 'pendiente', dificil: 'vencido' };
  var GRUPOS = ['Pierna', 'Glúteo', 'Pecho', 'Espalda', 'Hombro', 'Bíceps', 'Tríceps', 'Core', 'Cardio', 'Cuerpo completo', 'Otro'];
  function sinTildes(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  // Un ejercicio vinculado toma nombre, video e indicaciones de la biblioteca (siempre al día)
  // Ejercicios escritos a mano: si su nombre es igual a uno de la biblioteca (sin importar mayúsculas ni tildes),
  // se muestra el dibujo de ese ejercicio. No cambia nada guardado.
  var bibImagenes = null;
  function normNombre(t) { return (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); }
  function imagenPorNombre(dias, bib) {
    var mapa = {};
    (bib || []).forEach(function (b) { if (b.imagen) mapa[normNombre(b.nombre)] = b.imagen; });
    dias.forEach(function (d) { (d.ejercicios || []).forEach(function (e) { if (!e.imagen) { var im = mapa[normNombre(e.nombre)]; if (im) e.imagen = im; } }); });
    return dias;
  }

  function resolverBib(dias) {
    dias.forEach(function (d) {
      (d.ejercicios || []).forEach(function (e) {
        var b = e.biblioteca; delete e.biblioteca;
        if (b) { e.nombre = b.nombre; e.video = b.video; e.video_formato = b.video_formato; e.notas_bib = b.notas; e.nivel = b.nivel; e.grupo = b.grupo; e.imagen = b.imagen; }
      });
    });
    return dias;
  }

  // =====================================================================
  //  Datos: Supabase (real) o demo (en memoria)
  // =====================================================================
  function apiSupabase() {
    var sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey);
    function ok(r) { if (r.error) throw r.error; return r.data; }
    return {
      sesion: async function () { var r = await sb.auth.getSession(); return r.data.session ? r.data.session.user : null; },
      entrar: async function (email, clave) { return ok(await sb.auth.signInWithPassword({ email: email, password: clave })).user; },
      registrar: async function (nombre, email, clave, telefono, sexo) {
        var d = ok(await sb.auth.signUp({ email: email, password: clave, options: { data: { nombre: nombre, telefono: telefono, sexo: sexo } } }));
        return d.session ? d.user : null;
      },
      salir: async function () { await sb.auth.signOut(); },
      perfil: async function (id) { return ok(await sb.from('perfiles').select('*').eq('id', id).maybeSingle()); },
      actualizarMiTelefono: async function (tel) { return ok(await sb.rpc('actualizar_mi_telefono', { tel: tel })); },
      // Mi perfil
      actualizarMiPerfil: async function (c) { return ok(await sb.rpc('actualizar_mi_perfil', { datos: c })); },
      cambiarMiCorreo: async function (m) { ok(await sb.rpc('cambiar_mi_correo', { nuevo: m })); await sb.auth.refreshSession(); },
      cambiarMiClave: async function (c) { var r = await sb.auth.updateUser({ password: c }); if (r.error) throw r.error; },
      cambiarClaveDe: async function (id, c) { ok(await sb.rpc('admin_cambiar_clave', { alumno: id, clave: c })); },
      subirFotoPerfil: async function (blob) {
        var u = (await sb.auth.getUser()).data.user, ruta = u.id + '/perfil-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
        ok(await sb.storage.from('fotos-dia').upload(ruta, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false }));
        return sb.storage.from('fotos-dia').getPublicUrl(ruta).data.publicUrl;
      },
      rutina: async function (alumnoId) {
        var d = ok(await sb.from('dias').select('*, ejercicios(*, biblioteca(*))').eq('alumno_id', alumnoId));
        d.sort(porOrden); d.forEach(function (x) { x.ejercicios.sort(porOrden); });
        resolverBib(d);
        if (d.some(function (x) { return x.ejercicios.some(function (e) { return !e.imagen; }); })) {
          try {
            if (!bibImagenes) bibImagenes = ok(await sb.from('biblioteca').select('nombre, imagen').not('imagen', 'is', null));
            imagenPorNombre(d, bibImagenes);
          } catch (e) { /* sin dibujos de respaldo: no pasa nada */ }
        }
        return d;
      },
      registros: async function (alumnoId, desde) {
        return ok(await sb.from('registros').select('*').eq('alumno_id', alumnoId).gte('fecha', desde).order('fecha', { ascending: false }).limit(2000));
      },
      guardarRegistro: async function (r) {
        return ok(await sb.from('registros').upsert(r, { onConflict: 'alumno_id,ejercicio_id,fecha,serie' }).select().single());
      },
      borrarRegistro: async function (r) {
        ok(await sb.from('registros').delete().match({ alumno_id: r.alumno_id, ejercicio_id: r.ejercicio_id, fecha: r.fecha, serie: r.serie }));
      },
      alumnos: async function () { return ok(await sb.from('perfiles').select('*').order('nombre')); },
      actualizarPerfil: async function (id, c) { return ok(await sb.from('perfiles').update(c).eq('id', id).select().single()); },
      mediciones: async function (aid) { return ok(await sb.from('mediciones').select('*').eq('alumno_id', aid).order('fecha', { ascending: true }).order('id', { ascending: true })); },
      guardarMedicion: async function (m) { return ok(await sb.from('mediciones').insert(m).select().single()); },
      borrarMedicion: async function (id) { ok(await sb.from('mediciones').delete().eq('id', id)); },
      guardarDia: async function (d) {
        var id = d.id; var c = Object.assign({}, d); delete c.id; delete c.ejercicios;
        return ok(id ? await sb.from('dias').update(c).eq('id', id).select().single() : await sb.from('dias').insert(c).select().single());
      },
      borrarDia: async function (id) { ok(await sb.from('dias').delete().eq('id', id)); },
      guardarEjercicio: async function (e) {
        var id = e.id; var c = Object.assign({}, e); delete c.id;
        return ok(id ? await sb.from('ejercicios').update(c).eq('id', id).select().single() : await sb.from('ejercicios').insert(c).select().single());
      },
      borrarEjercicio: async function (id) { ok(await sb.from('ejercicios').delete().eq('id', id)); },
      // Página de inicio editable
      pagina: async function () { return ok(await sb.from('pagina').select('contenido, actualizado').eq('id', 1).maybeSingle()); },
      guardarPagina: async function (c) {
        return ok(await sb.from('pagina').update({ contenido: c, actualizado: new Date().toISOString() }).eq('id', 1).select('actualizado').single());
      },
      biblioteca: async function () { return ok(await sb.from('biblioteca').select('*').order('nombre')); },
      guardarBiblioteca: async function (b) {
        bibImagenes = null;
        var id = b.id, c = Object.assign({}, b); delete c.id;
        var r = ok(id ? await sb.from('biblioteca').update(c).eq('id', id).select().single() : await sb.from('biblioteca').insert(c).select().single());
        // deja al día la copia que guardan las rutinas (por si algún día se borra de la biblioteca)
        if (id) ok(await sb.from('ejercicios').update({ nombre: r.nombre, video: r.video, video_formato: r.video_formato }).eq('biblioteca_id', id));
        return r;
      },
      borrarBiblioteca: async function (id) { ok(await sb.from('biblioteca').delete().eq('id', id)); },
      grupos: async function () { return ok(await sb.from('grupos').select('*').order('orden').order('nombre')); },
      crearGrupo: async function (nombre, orden) { return ok(await sb.from('grupos').insert({ nombre: nombre, orden: orden }).select().single()); },
      ordenGrupo: async function (id, orden) { ok(await sb.from('grupos').update({ orden: orden }).eq('id', id)); },
      renombrarGrupo: async function (viejo, nuevo) { ok(await sb.rpc('renombrar_grupo', { viejo: viejo, nuevo: nuevo })); },
      borrarGrupo: async function (id) { ok(await sb.from('grupos').delete().eq('id', id)); },
      subirFoto: async function (blob, nombre) {
        ok(await sb.storage.from('fotos').upload(nombre, blob, { contentType: blob.type || 'image/jpeg', cacheControl: '31536000', upsert: false }));
        return sb.storage.from('fotos').getPublicUrl(nombre).data.publicUrl;
      },
      // Fotos del día del alumno (bucket fotos-dia, carpeta propia por alumno)
      fotosDe: async function (aid) { return ok(await sb.from('fotos_dia').select('*').eq('alumno_id', aid)); },
      fotosTodas: async function () { return ok(await sb.from('fotos_dia').select('*').order('fecha', { ascending: false }).limit(300)); },
      subirFotoDia: async function (aid, fecha, blob, publica) {
        var prev = ok(await sb.from('fotos_dia').select('*').eq('alumno_id', aid).eq('fecha', fecha));
        var ruta = aid + '/' + fecha + '-' + Math.random().toString(36).slice(2, 10) + '.jpg';
        ok(await sb.storage.from('fotos-dia').upload(ruta, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false }));
        var url = sb.storage.from('fotos-dia').getPublicUrl(ruta).data.publicUrl;
        if (prev.length) { ok(await sb.from('fotos_dia').delete().eq('id', prev[0].id)); await sb.storage.from('fotos-dia').remove([prev[0].ruta]); }
        return ok(await sb.from('fotos_dia').insert({ alumno_id: aid, fecha: fecha, ruta: ruta, url: url, estado: publica ? 'pendiente' : 'privada' }).select().single());
      },
      borrarFotoDia: async function (id) {
        var f = ok(await sb.from('fotos_dia').select('ruta').eq('id', id).single());
        ok(await sb.from('fotos_dia').delete().eq('id', id));
        await sb.storage.from('fotos-dia').remove([f.ruta]);
      },
      revisarFoto: async function (id, estado) { return ok(await sb.from('fotos_dia').update({ estado: estado }).eq('id', id).select().single()); },
      visibilidadFoto: async function (id, publica) { return ok(await sb.from('fotos_dia').update({ estado: publica ? 'pendiente' : 'privada' }).eq('id', id).select().single()); },
      // Sugerencias de alumnos para la página
      enviarSugerencia: async function (texto) { ok(await sb.from('sugerencias').insert({ texto: texto })); },
      sugerencias: async function () { return ok(await sb.from('sugerencias').select('*').order('creado', { ascending: false }).limit(200)); },
      sugNuevas: async function () { var r = await sb.from('sugerencias').select('id', { count: 'exact', head: true }).eq('leida', false); if (r.error) throw r.error; return r.count || 0; },
      marcarSugLeidas: async function (ids) { if (ids.length) ok(await sb.from('sugerencias').update({ leida: true }).in('id', ids)); },
      borrarSugerencia: async function (id) { ok(await sb.from('sugerencias').delete().eq('id', id)); }
    };
  }

  // Ilustraciones animadas que trae la biblioteca real (solo para la demo)
  var EK_DEMO = {"Curl con barra": "ek-biceps-curls-with-barbell.webp", "Curl con mancuernas": "ek-biceps-curl-with-dumbbell.webp", "Curl martillo": "ek-biceps-hammer-curl-with-dumbbell.webp", "Curl predicador": "ek-preacher-curl-with-barbell.webp", "Crunch abdominal": "ek-crunches.webp", "Plancha lateral": "ek-side-plank.webp", "Rueda abdominal": "ek-ab-rollout-on-knees-with-barbell.webp", "Dominadas": "ek-pull-ups.webp", "Dominadas asistidas": "ek-chin-ups.webp", "Hiperextensiones": "ek-hyperextensions.webp", "Jalón al pecho": "ek-wide-grip-lat-pull-down.webp", "Peso muerto convencional": "ek-barbell-dead-lifts.webp", "Pullover en polea": "ek-straight-arm-push-down.webp", "Remo con barra": "ek-reverse-grips-bent-over-barbell-rows.webp", "Remo en polea baja": "ek-seated-cable-rows.webp", "Abducción de cadera en máquina": "ek-thigh-abductor.webp", "Puente de glúteos": "ek-bridging.webp", "Patada de glúteo en polea": "ek-one-legged-cable-kickback.webp", "Elevaciones frontales": "ek-front-dumbbell-raise.webp", "Elevaciones laterales": "ek-lateral-dumbbell-raises.webp", "Pájaros con mancuernas": "ek-bent-over-rear-deltoid-raise-with-head-on-bench.webp", "Press Arnold": "ek-arnold-press.webp", "Press militar con barra": "ek-barbell-shoulder-press.webp", "Press militar con mancuernas": "ek-dumbbell-shoulder-press.webp", "Aperturas con mancuernas": "ek-dumbbell-flys.webp", "Cruce de poleas": "ek-cable-crossover.webp", "Flexiones": "ek-push-ups.webp", "Fondos en paralelas": "ek-chest-dips.webp", "Press banca": "ek-bench-press.webp", "Press de pecho en máquina": "ek-machine-bench-press.webp", "Press inclinado con mancuernas": "ek-dumbbell-incline-bench-press.webp", "Curl femoral acostado": "ek-lying-leg-curl-machine.webp", "Extensión de cuádriceps": "ek-leg-extensions.webp", "Gemelos de pie": "ek-standing-calf-raises-using-machine.webp", "Gemelos sentado": "ek-seated-calf-raise-using-machine.webp", "Peso muerto rumano": "ek-romanian-dead-lift.webp", "Prensa 45°": "ek-leg-press.webp", "Sentadilla búlgara": "ek-one-leg-squat-with-barbell.webp", "Sentadilla con barra": "ek-barbell-squat.webp", "Sentadilla frontal": "ek-front-squat-with-barbell.webp", "Step up al cajón": "ek-step-ups-with-dumbbells.webp", "Zancadas caminando": "ek-walking-lunges.webp", "Extensión de tríceps en polea": "ek-triceps-pushdown-with-cable.webp", "Extensión sobre la cabeza con mancuerna": "ek-standing-one-arm-triceps-extension-with-dumbbell.webp", "Fondos en banco": "ek-bench-dips.webp", "Press francés": "ek-lying-triceps-press-with-barbell.webp", "Hip thrust": "ek-bridging.webp", "Sentadilla goblet": "ek-pile-squat-with-dumbbell.webp", "Curl de bíceps con barra": "ek-biceps-curls-with-barbell.webp"};

  function apiDemo() {
    var sig = 100;
    var en30 = new Date(); en30.setDate(en30.getDate() + 30);
    var D = {
      perfiles: [
        { id: 'p1', email: 'profe@demo.cl', nombre: 'Bastian Ortubia', rol: 'admin', activo: true, vence: null },
        { id: 'a1', email: 'camila@demo.cl', nombre: 'Camila Rojas', rol: 'alumno', activo: true, vence: fechaLocal(en30), telefono: '56911112222', sexo: 'mujer', nacimiento: '1998-05-14', estatura: 165 },
        { id: 'a2', email: 'diego@demo.cl', nombre: 'Diego Flores', rol: 'alumno', activo: false, vence: null, telefono: '56933334444', sexo: 'hombre' },
        { id: 'a3', email: 'javiera@demo.cl', nombre: 'Javiera Soto', rol: 'alumno', activo: true, vence: haceDias(5) }
      ],
      dias: [], ejercicios: [], registros: [],
      biblioteca: [['Sentadilla goblet', 'facil', 'Pierna', 3, '12', 60], ['Sentadilla con barra', 'intermedio', 'Pierna', 4, '8-10', 90],
        ['Sentadilla frontal', 'dificil', 'Pierna', 4, '6-8', 120], ['Prensa 45°', 'facil', 'Pierna', 4, '12', 90],
        ['Hip thrust', 'intermedio', 'Glúteo', 4, '10', 90], ['Puente de glúteos', 'facil', 'Glúteo', 3, '15', 45],
        ['Flexiones', 'facil', 'Pecho', 3, '10-15', 60], ['Press banca', 'intermedio', 'Pecho', 4, '8-10', 120],
        ['Fondos en paralelas', 'dificil', 'Pecho', 3, '8-10', 90], ['Jalón al pecho', 'facil', 'Espalda', 3, '12', 60],
        ['Remo con barra', 'intermedio', 'Espalda', 4, '10', 90], ['Dominadas', 'dificil', 'Espalda', 4, '6-8', 120],
        ['Elevaciones laterales', 'facil', 'Hombro', 3, '15', 45], ['Curl martillo', 'facil', 'Bíceps', 3, '12', 45],
        ['Press francés', 'intermedio', 'Tríceps', 3, '10', 60], ['Plancha', 'facil', 'Core', 3, '30-40 s', 45],
        ['Rueda abdominal', 'dificil', 'Core', 3, '8-10', 60], ['Burpees', 'intermedio', 'Cardio', 3, '10', 60],
        ['Peso muerto rumano', 'intermedio', 'Pierna', 3, '10', 90], ['Extensión de cuádriceps', 'facil', 'Pierna', 3, '15', 60], ['Gemelos de pie', 'facil', 'Pierna', 4, '15', 45],
        ['Zancadas caminando', 'intermedio', 'Pierna', 3, '12 c/pierna', 60], ['Press militar con mancuernas', 'intermedio', 'Hombro', 3, '10', 90], ['Face pull', 'facil', 'Hombro', 3, '15', 45],
        ['Dominadas asistidas', 'facil', 'Espalda', 3, '8', 90],
        ['Curl de bíceps con barra', 'facil', 'Bíceps', 3, '10-12', 60]
      ].map(function (x, i) { return { id: 500 + i, nombre: x[0], nivel: x[1], grupo: x[2], series: x[3], reps: x[4], descanso_seg: x[5], video: '', video_formato: 'vertical', imagen: EK_DEMO[x[0]] ? '../ejercicios/' + EK_DEMO[x[0]] : null, notas: i === 1 ? 'Pecho arriba y rodillas hacia afuera.' : x[0] === 'Curl de bíceps con barra' ? 'Codos pegados al cuerpo, sube sin balancearte.' : '' }; })
    };
    var plan = [
      ['Full body', 5, [['Hip thrust', 4, '10', 90, 'Aprieta arriba un segundo antes de bajar.'], ['Zancadas caminando', 3, '12 c/pierna', 60, ''], ['Dominadas asistidas', 3, '8', 90, ''], ['Plancha', 3, '40 s', 45, '']]],
      ['Pierna', 1, [['Sentadilla con barra', 4, '10-12', 90, 'Baja con la espalda recta y el peso en los talones.'], ['Prensa 45°', 4, '12', 90, ''], ['Peso muerto rumano', 3, '10', 90, 'Rodillas apenas flectadas, baja la barra pegada a las piernas.'], ['Extensión de cuádriceps', 3, '15', 60, ''], ['Gemelos de pie', 4, '15', 45, '']]],
      ['Torso', 3, [['Press banca', 4, '8-10', 120, ''], ['Remo con barra', 4, '10', 90, 'Lleva la barra al ombligo, no al pecho.'], ['Press militar con mancuernas', 3, '10', 90, ''], ['Jalón al pecho', 3, '12', 60, ''], ['Curl de bíceps con barra', 3, '10-12', 60, ''], ['Face pull', 3, '15', 45, '']]]
    ];
    plan.forEach(function (p, i) {
      var dia = { id: ++sig, alumno_id: 'a1', nombre: p[0], dia_semana: p[1], orden: i };
      D.dias.push(dia);
      p[2].forEach(function (e, j) {
        var bl = D.biblioteca.find(function (b) { return b.nombre === e[0]; });
        D.ejercicios.push({ id: ++sig, dia_id: dia.id, nombre: e[0], series: e[1], reps: e[2], descanso_seg: e[3], video: '', notas: e[4], orden: j, biblioteca_id: bl ? bl.id : null });
      });
    });
    var kgs = { 'Sentadilla con barra': 40, 'Prensa 45°': 90, 'Peso muerto rumano': 30, 'Press banca': 30, 'Remo con barra': 27.5, 'Hip thrust': 50, 'Zancadas caminando': 10, 'Jalón al pecho': 35, 'Curl de bíceps con barra': 15 };
    // Historial de Camila: 4 semanas atrás, con días completos, a medias y uno sin hacer
    var lunesHoy = haceDias(diaSemanaHoy() - 1), fechasDemo = {};
    function masDias(f, n) { var d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + n); return fechaLocal(d); }
    var plan = { 1: { 3: 'medias' }, 2: { 2: 'medias' }, 3: { 2: 'no' }, 4: {} };   // semana -> {orden del día: estado}
    [1, 2, 3, 4].forEach(function (w) {
      D.dias.filter(function (d) { return d.alumno_id === 'a1' && d.dia_semana; }).forEach(function (dia, k) {
        var est = plan[w][k + 1] || 'completo';
        if (est === 'no') return;
        var f = masDias(lunesHoy, -7 * w + dia.dia_semana - 1);
        fechasDemo[w + '-' + (k + 1)] = f;
        D.ejercicios.filter(function (e) { return e.dia_id === dia.id; }).forEach(function (e, j) {
          if (est === 'medias' && j >= 2) return;
          var base = kgs[e.nombre] || 12;
          for (var s = 1; s <= e.series; s++) D.registros.push({ id: ++sig, alumno_id: 'a1', ejercicio_id: e.id, fecha: f, serie: s,
            kg: Math.max(2.5, base - (w - 1) * 2.5), reps: Math.max(6, (primerNumero(e.reps) || 10) - (s > 2 ? 1 : 0)) });
        });
      });
    });
    var FB = '../';
    D.mediciones = [[92, 68.0, 28.0, 78, 28], [61, 67.1, 28.2, 76.5, 27], [31, 66.3, 28.5, 75, 26], [3, 65.6, 28.7, 74, 25]].map(function (m, i) {
      return { id: 900 + i, alumno_id: 'a1', fecha: haceDias(m[0]), peso: m[1], brazo: m[2], cintura: m[3], grasa: m[4] };
    });
    D.sugerencias = [
      { id: 1, alumno_id: 'a1', texto: 'Estaría bueno poder ver un gráfico de cuánto he subido de peso en cada ejercicio.', leida: false, creado: new Date(Date.now() - 864e5).toISOString() },
      { id: 2, alumno_id: 'a3', texto: 'Que se pueda pagar la mensualidad por la página.', leida: true, creado: new Date(Date.now() - 5 * 864e5).toISOString() }
    ];
    D.fotos = [
      { id: 1, alumno_id: 'a1', fecha: fechasDemo['1-1'], url: FB + 'fotos/logro-1.jpg', estado: 'aprobada' },
      { id: 2, alumno_id: 'a1', fecha: fechasDemo['2-3'], url: FB + 'fotos/grupo-2.jpg', estado: 'pendiente' },
      { id: 3, alumno_id: 'a1', fecha: fechasDemo['3-1'], url: FB + 'fotos/entrenamiento.jpg', estado: 'privada' },
      { id: 4, alumno_id: 'a2', fecha: haceDias(2), url: FB + 'fotos/logro-3.jpg', estado: 'pendiente' }
    ].concat(['grupo-1.jpg', 'logro-2.jpg', 'grupo-3.jpg', 'clases-grupales.jpg', '../individual.jpg', '../digital.jpg'].map(function (n, i) {
      return { id: 10 + i, alumno_id: ['a1', 'a3', 'a2'][i % 3], fecha: haceDias(3 + i * 2), url: FB + (n.indexOf('../') === 0 ? n.slice(3) : 'fotos/' + n), estado: 'aprobada' };
    }));
    var yo = null;
    function copia(x) { return JSON.parse(JSON.stringify(x)); }
    function res(x) { return new Promise(function (r) { setTimeout(function () { r(copia(x)); }, 120); }); }
    function guardar(tabla, obj) {
      if (obj.id) { var o = D[tabla].find(function (x) { return x.id === obj.id; }); Object.assign(o, obj); return res(o); }
      var n = Object.assign({ id: ++sig }, obj); D[tabla].push(n); return res(n);
    }
    return {
      demoEntrar: function (id) { yo = D.perfiles.find(function (p) { return p.id === id; }); return res({ id: yo.id }); },
      sesion: function () { return res(yo ? { id: yo.id } : null); },
      entrar: function () { return Promise.reject(new Error('En el modo demo usa los botones de abajo.')); },
      registrar: function () { return Promise.reject(new Error('En el modo demo no se crean cuentas.')); },
      actualizarMiTelefono: function (tel) {
        var d = normalizarTel(tel); if (!d) return Promise.reject(new Error('Ese número no parece válido'));
        yo.telefono = d; return res(d);
      },
      salir: function () { yo = null; return res(null); },
      actualizarMiPerfil: function (c) { Object.assign(yo, c); return res(Object.assign({}, yo)); },
      mediciones: function (aid) { return res(D.mediciones.filter(function (m) { return m.alumno_id === aid; }).sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; })); },
      guardarMedicion: function (m) { return guardar('mediciones', m); },
      borrarMedicion: function (id) { D.mediciones = D.mediciones.filter(function (m) { return m.id !== id; }); return res(null); },
      cambiarMiCorreo: function (email) { yo.email = email; return res(null); },
      cambiarMiClave: function () { return res(null); },
      cambiarClaveDe: function () { return res(null); },
      subirFotoPerfil: function (blob) { return res(URL.createObjectURL(blob)); },
      perfil: function (id) { return res(D.perfiles.find(function (p) { return p.id === id; })); },
      rutina: function (aid) {
        var ds = D.dias.filter(function (d) { return d.alumno_id === aid; }).sort(porOrden);
        return res(ds.map(function (d) {
          return Object.assign({}, d, { ejercicios: D.ejercicios.filter(function (e) { return e.dia_id === d.id; }).sort(porOrden).map(function (e) {
            return Object.assign({}, e, { biblioteca: D.biblioteca.find(function (b) { return b.id === e.biblioteca_id; }) || null });
          }) });
        })).then(resolverBib).then(function (ds) { return imagenPorNombre(ds, D.biblioteca); });
      },
      registros: function (aid, desde) { return res(D.registros.filter(function (r) { return r.alumno_id === aid && r.fecha >= desde; }).sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; })); },
      guardarRegistro: function (r) {
        var o = D.registros.find(function (x) { return x.alumno_id === r.alumno_id && x.ejercicio_id === r.ejercicio_id && x.fecha === r.fecha && x.serie === r.serie; });
        return guardar('registros', Object.assign(o ? { id: o.id } : {}, r));
      },
      borrarRegistro: function (r) {
        D.registros = D.registros.filter(function (x) { return !(x.alumno_id === r.alumno_id && x.ejercicio_id === r.ejercicio_id && x.fecha === r.fecha && x.serie === r.serie); });
        return res(null);
      },
      alumnos: function () { return res(D.perfiles.slice().sort(function (a, b) { return a.nombre.localeCompare(b.nombre); })); },
      actualizarPerfil: function (id, c) { return guardar('perfiles', Object.assign({ id: id }, c)); },
      guardarDia: function (d) { var c = Object.assign({}, d); delete c.ejercicios; return guardar('dias', c); },
      borrarDia: function (id) {
        D.dias = D.dias.filter(function (d) { return d.id !== id; });
        D.ejercicios = D.ejercicios.filter(function (e) { return e.dia_id !== id; });
        return res(null);
      },
      guardarEjercicio: function (e) { return guardar('ejercicios', e); },
      borrarEjercicio: function (id) { D.ejercicios = D.ejercicios.filter(function (e) { return e.id !== id; }); return res(null); },
      pagina: function () {
        if (D.pagina) return res(D.pagina);
        return fetch('../contenido.json').then(function (r) { return r.json(); }).then(function (c) {
          D.pagina = { contenido: c, actualizado: new Date().toISOString() }; return copia(D.pagina);
        });
      },
      guardarPagina: function (c) { D.pagina = { contenido: copia(c), actualizado: new Date().toISOString() }; return res(D.pagina); },
      // Fotos del día: 'pendiente' (espera al profe), 'aprobada' (sale en el inicio), 'privada' (solo el alumno)
      fotosDe: function (aid) { return res(D.fotos.filter(function (f) { return f.alumno_id === aid; })); },
      fotosTodas: function () { return res(D.fotos.slice().sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; })); },
      subirFotoDia: function (aid, fecha, blob, publica) {
        D.fotos = D.fotos.filter(function (f) { return !(f.alumno_id === aid && f.fecha === fecha); });
        return guardar('fotos', { alumno_id: aid, fecha: fecha, url: URL.createObjectURL(blob), estado: publica ? 'pendiente' : 'privada' });
      },
      borrarFotoDia: function (id) { D.fotos = D.fotos.filter(function (f) { return f.id !== id; }); return res(null); },
      revisarFoto: function (id, estado) { return guardar('fotos', { id: id, estado: estado }); },
      visibilidadFoto: function (id, publica) { return guardar('fotos', { id: id, estado: publica ? 'pendiente' : 'privada' }); },
      enviarSugerencia: function (texto) { return guardar('sugerencias', { alumno_id: yo ? yo.id : 'a1', texto: texto, leida: false, creado: new Date().toISOString() }); },
      sugerencias: function () { return res(D.sugerencias.slice().sort(function (a, b) { return a.creado < b.creado ? 1 : -1; })); },
      sugNuevas: function () { return res(D.sugerencias.filter(function (x) { return !x.leida; }).length); },
      marcarSugLeidas: function (ids) { D.sugerencias.forEach(function (x) { if (ids.indexOf(x.id) >= 0) x.leida = true; }); return res(null); },
      borrarSugerencia: function (id) { D.sugerencias = D.sugerencias.filter(function (x) { return x.id !== id; }); return res(null); },
      biblioteca: function () { return res(D.biblioteca.slice().sort(function (a, b) { return a.nombre.localeCompare(b.nombre); })); },
      guardarBiblioteca: function (b) { return guardar('biblioteca', b); },
      borrarBiblioteca: function (id) {
        D.biblioteca = D.biblioteca.filter(function (b) { return b.id !== id; });
        D.ejercicios.forEach(function (e) { if (e.biblioteca_id === id) e.biblioteca_id = null; });
        return res(null);
      },
      grupos: function () {
        if (!D.grupos) D.grupos = GRUPOS.map(function (n, i) { return { id: 900 + i, nombre: n, orden: i }; });
        return res(D.grupos.slice().sort(function (a, b) { return a.orden - b.orden; }));
      },
      crearGrupo: function (nombre, orden) { return guardar('grupos', { nombre: nombre, orden: orden }); },
      ordenGrupo: function (id, orden) { return guardar('grupos', { id: id, orden: orden }); },
      renombrarGrupo: function (viejo, nuevo) {
        nuevo = nuevo.trim();
        var ex = D.grupos.find(function (g) { return g.nombre.toLowerCase() === nuevo.toLowerCase() && g.nombre !== viejo; });
        var destino = ex ? ex.nombre : nuevo;
        D.biblioteca.forEach(function (b) { if (b.grupo === viejo) b.grupo = destino; });
        if (ex) D.grupos = D.grupos.filter(function (g) { return g.nombre !== viejo; });
        else D.grupos.forEach(function (g) { if (g.nombre === viejo) g.nombre = nuevo; });
        return res(null);
      },
      borrarGrupo: function (id) { D.grupos = D.grupos.filter(function (g) { return g.id !== id; }); return res(null); },
      subirFoto: function (blob) { return new Promise(function (r) { setTimeout(function () { r(URL.createObjectURL(blob)); }, 400); }); }
    };
  }

  var api = DEMO ? apiDemo() : apiSupabase();

  // =====================================================================
  //  Estado
  // =====================================================================
  var S = {
    perfil: null,
    alumno: null,          // perfil cuya rutina se muestra (el propio, o el que el profe previsualiza)
    previa: false,         // true si el profe está viendo "como alumno"
    rutina: [], regs: [], diaSel: null, abierto: null, verVideo: null,
    profe: { vista: 'alumnos', alumnos: [], filtro: 'todos', busqueda: '', sel: null, rutina: [], regs: [], editEj: null, editDia: null, nuevoDia: false }
  };

  var cabecera = document.getElementById('cabecera');
  function mostrarCabecera(si) { cabecera.classList.toggle('oculto', !si); }
  if (DEMO) document.getElementById('banda-demo').classList.remove('oculto');

  // =====================================================================
  //  Login / registro
  // =====================================================================
  function renderLogin(modo, msg) {
    mostrarCabecera(false);
    modo = modo || 'entrar';
    var demoBtns = DEMO ?
      '<div class="msg">Esta es una demo. Elige cómo quieres entrar:</div>' +
      '<div class="acciones" style="flex-direction:column">' +
      '<button class="boton ancho" type="button" data-demo="a1">Entrar como alumna (Camila)</button>' +
      '<button class="boton boton-borde ancho" type="button" data-demo="a2">Entrar como alumno nuevo (sin mensualidad)</button>' +
      '<button class="boton boton-borde ancho" type="button" data-demo="p1">Entrar como profe</button></div>' : '';
    app.innerHTML =
      '<section class="login">' +
      '<img class="login-logo" src="../logo.png" alt="Logo Bastian Ortubia">' +
      '<h1 class="display">Zona alumnos</h1>' +
      '<p class="bajada suave">Tu rutina, tus series y tus videos, en el teléfono.</p>' +
      '<div class="tarjeta">' + demoBtns +
      (DEMO ? '' :
        '<div class="pestanas" role="tablist">' +
        '<button type="button" role="tab" data-modo="entrar" aria-selected="' + (modo === 'entrar') + '">Ingresar</button>' +
        '<button type="button" role="tab" data-modo="crear" aria-selected="' + (modo === 'crear') + '">Crear cuenta</button></div>' +
        (msg ? '<p class="msg ' + (msg.tipo || '') + '">' + esc(msg.texto) + '</p>' : '') +
        '<form id="form-login" novalidate>' +
        (modo === 'crear' ? '<div class="campo"><label for="f-nombre">Nombre y apellido</label><input id="f-nombre" autocomplete="name" required maxlength="80"></div>' +
          '<fieldset class="campo sexo-campo"><legend>Sexo</legend><div class="sexo-opciones">' +
          '<label><input type="radio" name="f-sexo" value="hombre" required> Hombre</label>' +
          '<label><input type="radio" name="f-sexo" value="mujer"> Mujer</label></div></fieldset>' +
          '<div class="campo"><label for="f-tel">WhatsApp</label><input id="f-tel" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20" placeholder="9 1234 5678">' +
          '<span class="peq suave">Solo lo ve el profe, para coordinar tu plan contigo.</span></div>' : '') +
        '<div class="campo"><label for="f-email">Correo</label><input id="f-email" type="email" autocomplete="email" inputmode="email" required placeholder="nombre@gmail.com"></div>' +
        '<div class="campo"><label for="f-clave">Clave</label><input id="f-clave" type="password" autocomplete="' + (modo === 'crear' ? 'new-password' : 'current-password') + '" required minlength="6"' + (modo === 'crear' ? ' placeholder="Mínimo 6 caracteres"' : '') + '></div>' +
        '<button class="boton ancho" type="submit">' + (modo === 'crear' ? 'Crear mi cuenta' : 'Ingresar') + '</button>' +
        '</form>' +
        (modo === 'entrar' ? '<p class="peq suave" style="margin:14px 0 0;text-align:center">¿Olvidaste tu clave? <a href="' + wa('Hola Bastian, olvidé mi clave de la zona de alumnos') + '" target="_blank" rel="noopener">Escríbele al profe</a></p>' :
          '<p class="peq suave" style="margin:14px 0 0">Entras al tiro. Tu rutina aparece cuando el profe active tu mensualidad.</p>')) +
      '</div>' +
      '<p style="text-align:center;margin-top:20px"><a href="../" class="peq">Volver a la página de inicio</a></p>' +
      '</section>';
    var f = document.getElementById('f-' + (modo === 'crear' ? 'nombre' : 'email'));
    if (f && !msg) f.focus();
  }

  app.addEventListener('submit', async function (ev) {
    if (ev.target.id !== 'form-login') return;
    ev.preventDefault();
    var crear = !!document.getElementById('f-nombre');
    var nombre = crear ? document.getElementById('f-nombre').value.trim() : '';
    var telTxt = crear ? document.getElementById('f-tel').value.trim() : '';
    var sxEl = crear ? document.querySelector('input[name="f-sexo"]:checked') : null;
    var sexo = sxEl ? sxEl.value : '';
    var tel = crear ? normalizarTel(telTxt) : null;
    var email = document.getElementById('f-email').value.trim();
    var clave = document.getElementById('f-clave').value;
    var modo = crear ? 'crear' : 'entrar';
    if ((crear && !nombre) || !email || !clave) return volverLogin(modo, 'Completa todos los campos.', nombre, email, telTxt, sexo);
    if (!/^\S+@\S+\.\S+$/.test(email)) return volverLogin(modo, 'Ese correo no parece válido.', nombre, email, telTxt, sexo);
    if (crear && !sexo) return volverLogin(modo, 'Elige si eres hombre o mujer.', nombre, email, telTxt, sexo);
    if (crear && !tel) return volverLogin(modo, 'Revisa tu WhatsApp: escribe tu número, por ejemplo 9 1234 5678.', nombre, email, telTxt, sexo);
    if (crear && clave.length < 6) return volverLogin(modo, 'La clave debe tener al menos 6 caracteres.', nombre, email, telTxt, sexo);
    var btn = ev.target.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'Un momento…';
    try {
      var u = crear ? await api.registrar(nombre, email, clave, tel, sexo) : await api.entrar(email, clave);
      if (!u) return renderLogin('entrar', { tipo: 'ok', texto: 'Cuenta creada. Te enviamos un correo para confirmarla; después ingresa aquí.' });
      await iniciar(u);
    } catch (e) {
      volverLogin(modo, errorTxt(e), nombre, email, telTxt, sexo);
    }
  });
  // Muestra el error sin borrar lo que la persona ya escribió
  function volverLogin(modo, texto, nombre, email, tel, sexo) {
    renderLogin(modo, { tipo: 'error', texto: texto });
    var em = document.getElementById('f-email'); if (em) em.value = email || '';
    var nm = document.getElementById('f-nombre'); if (nm) nm.value = nombre || '';
    var tl = document.getElementById('f-tel'); if (tl) tl.value = tel || '';
    var sx = sexo && document.querySelector('input[name="f-sexo"][value="' + sexo + '"]'); if (sx) sx.checked = true;
  }

  // =====================================================================
  //  Mi perfil: foto, datos, color del panel y clave
  // =====================================================================
  var COLORES = { azul: ['Azul', '#5CB8FF'], rosado: ['Rosado', '#FF7EB6'], morado: ['Morado', '#A98BFF'], naranjo: ['Naranjo', '#FFA24C'], amarillo: ['Amarillo', '#F2D04B'], turquesa: ['Turquesa', '#2ED3C6'] };
  var OBJETIVOS = { bajar: 'Bajar grasa', musculo: 'Ganar músculo', rendimiento: 'Mejorar rendimiento', salud: 'Salud general' };
  function aplicarColor(c) { document.documentElement.style.setProperty('--acento', (COLORES[c] || COLORES.azul)[1]); }
  function edadDe(f) {
    if (!f) return null;
    var n = new Date(f + 'T12:00:00'), h = new Date(), e = h.getFullYear() - n.getFullYear();
    if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) e--;
    return e >= 0 && e < 120 ? e : null;
  }
  function avatarHtml(p, clase) {
    return '<span class="avatar-foto' + (clase ? ' ' + clase : '') + '" aria-hidden="true">' + (p && p.foto ? '<img src="' + esc(p.foto) + '" alt="">' : esc(iniciales(p ? p.nombre : ''))) + '</span>';
  }
  function pintarAvatar() {
    var b = document.getElementById('btn-perfil');
    if (!S.perfil) { b.classList.add('oculto'); return; }
    b.innerHTML = avatarHtml(S.perfil); b.classList.remove('oculto');
  }
  function volverDePerfil() {
    S.enPerfil = false; window.scrollTo(0, 0);
    if (S.perfil.rol === 'admin') return S.miRutina ? abrirMiRutina() : abrirPanel();
    S.alumno = S.perfil;
    var e = estadoDe(S.perfil);
    if (e === 'pendiente' || e === 'vencido') return renderBloqueo(e);
    return cargarRutina();
  }
  // Ficha física en Mi perfil: solo para ver; la llena el profe cada mes
  function fichaFisicaAlumno(p) {
    if (p.rol === 'admin') return '';
    if (S.meds === undefined && api.mediciones) {
      api.mediciones(p.id).then(function (m) { S.meds = m || []; if (S.enPerfil) renderPerfil(); }).catch(function () { S.meds = []; });
      return '';
    }
    var md = S.meds || [], u = md[md.length - 1], ed = edadDe(p.nacimiento);
    var dato = function (k, v) { return '<div class="ff-dato"><span>' + k + '</span><strong>' + v + '</strong></div>'; };
    return '<section class="seccion ficha-fisica"><div class="ff-cab"><h3 style="margin:0">Mi ficha física</h3>' +
      (u ? '<span class="peq suave">Medida el ' + esc(fmtFecha(u.fecha)) + '</span>' : '') + '</div><div class="ff-datos">' +
      dato('Estatura', p.estatura ? p.estatura + ' cm' : '—') + dato('Edad', ed != null ? ed + ' años' : '—') + dato('Objetivo', p.objetivo && OBJETIVOS[p.objetivo] ? OBJETIVOS[p.objetivo] : '—') +
      dato('Peso', u && u.peso != null ? fmtNum(u.peso) + ' kg' : '—') + dato('Grasa', u && u.grasa != null ? fmtNum(u.grasa) + ' %' : '—') +
      dato('Cintura', u && u.cintura != null ? fmtNum(u.cintura) + ' cm' : '—') + dato('Brazo', u && u.brazo != null ? fmtNum(u.brazo) + ' cm' : '—') + '</div>' +
      '<p class="peq suave" style="margin:10px 0 0">' + (md.length ? 'Tu profe te mide cada mes. Mira cómo vas en ' : 'Tu profe todavía no te mide. Cuando lo haga, verás tus medidas aquí y tu avance en ') +
      '<button class="boton-texto" type="button" data-accion="historial-desde-perfil" style="color:var(--acento);padding:0;min-height:0">Mi progreso</button>.</p></section>';
  }

  function renderPerfil() {
    S.enPerfil = true; cerrarTimer(); mostrarCabecera(true); window.scrollTo(0, 0);
    var p = S.perfil, ed = edadDe(p.nacimiento);
    var h = '<p style="margin:12px 0 0"><button class="boton-texto" type="button" data-accion="cerrar-perfil" style="padding-left:0">' + ic('volver') + ' Volver</button></p>' +
      '<div class="saludo"><p class="suave peq" style="margin:0">Tu cuenta</p><h1 class="display">Mi perfil</h1></div>' +
      '<section class="seccion perfil-foto">' + avatarHtml(p, 'grande') + '<div class="foto-bib-botones">' +
      '<label class="boton boton-borde boton-chico">' + ic('camara') + (p.foto ? 'Cambiar foto' : 'Subir foto') + '<input type="file" accept="image/*" data-foto-perfil hidden></label>' +
      (p.foto ? '<button class="boton-texto boton-peligro" type="button" data-accion="quitar-foto-perfil">Quitar</button>' : '') + '</div></section>' +
      '<section class="seccion"><h3>Color del panel</h3><div class="colores" role="group" aria-label="Color del panel">' +
      Object.keys(COLORES).map(function (k) {
        return '<button type="button" class="color-op" data-color="' + k + '" aria-pressed="' + ((p.color || 'azul') === k) + '" style="--c:' + COLORES[k][1] + '"><span></span>' + COLORES[k][0] + '</button>';
      }).join('') + '</div></section>' +
      fichaFisicaAlumno(p) +
      '<section class="seccion"><h3>Mis datos</h3><form id="form-perfil">' +
      '<div class="campo"><label for="pf-nombre">Nombre</label><input id="pf-nombre" required maxlength="80" value="' + esc(p.nombre || '') + '" autocomplete="name"></div>' +
      '<div class="campo"><label for="pf-email">Correo</label><input id="pf-email" type="email" required maxlength="120" value="' + esc(p.email || '') + '" autocomplete="email"><p class="peq suave" style="margin:6px 0 0">Con este correo entras a la página.</p></div>' +
      '<div class="campo"><label for="pf-nac">Fecha de nacimiento</label><input id="pf-nac" type="date" value="' + esc(p.nacimiento || '') + '" max="' + hoy() + '">' +
      '<p class="peq suave" id="pf-edad" style="margin:6px 0 0">' + (ed != null ? ed + ' años' : '') + '</p></div>' +
      '<fieldset class="campo sexo-campo"><legend>Sexo</legend><div class="sexo-opciones">' +
      '<label><input type="radio" name="pf-sexo" value="hombre"' + (p.sexo === 'hombre' ? ' checked' : '') + '> Hombre</label>' +
      '<label><input type="radio" name="pf-sexo" value="mujer"' + (p.sexo === 'mujer' ? ' checked' : '') + '> Mujer</label></div></fieldset>' +
      '<div class="campo"><label for="pf-tel">WhatsApp</label><input id="pf-tel" type="tel" inputmode="tel" maxlength="20" value="' + esc(p.telefono ? fmtTel(p.telefono) : '') + '" placeholder="9 1234 5678"></div>' +
      '<div class="campo"><label for="pf-obj">Objetivo</label><select id="pf-obj"><option value="">Sin elegir</option>' +
      Object.keys(OBJETIVOS).map(function (k) { return '<option value="' + k + '"' + (p.objetivo === k ? ' selected' : '') + '>' + OBJETIVOS[k] + '</option>'; }).join('') + '</select></div>' +

      '<button class="boton" type="submit">Guardar mis datos</button></form></section>' +
      '<section class="seccion"><h3>Cambiar clave</h3><form id="form-clave">' +
      '<div class="campo"><label for="pc-1">Clave nueva</label><input id="pc-1" type="password" minlength="6" maxlength="72" required autocomplete="new-password"></div>' +
      '<div class="campo"><label for="pc-2">Confirmar clave nueva</label><input id="pc-2" type="password" minlength="6" maxlength="72" required autocomplete="new-password"></div>' +
      '<button class="boton boton-borde" type="submit">Cambiar clave</button></form></section>' +
      '<section class="seccion" style="border-bottom:0"><button class="boton boton-borde" type="button" data-accion="cerrar-sesion" style="width:100%">Cerrar sesión</button></section>';
    app.innerHTML = h;
  }

  // =====================================================================
  //  Entrada según el perfil
  // =====================================================================
  async function iniciar(usuario) {
    try {
      var p = await api.perfil(usuario.id);
      if (!p) { mostrarCabecera(true); app.innerHTML = '<div class="vacio"><p>No encontramos tu perfil. Escríbele al profe.</p></div>'; return; }
      S.perfil = p;
      aplicarColor(p.color); pintarAvatar();
      mostrarCabecera(true);
      dejarDeVigilar();
      if (p.rol === 'admin') return abrirPanel();
      S.alumno = p; S.previa = false;
      var e = estadoDe(p);
      if (e === 'pendiente' || e === 'vencido') return renderBloqueo(e);
      await cargarRutina();
    } catch (e) {
      mostrarCabecera(true);
      app.innerHTML = '<div class="vacio"><p class="msg error">' + esc(errorTxt(e)) + '</p><button class="boton" type="button" data-accion="recargar">Reintentar</button></div>';
    }
  }

  function estadoDe(p) {
    if (p.rol === 'admin') return 'admin';
    if (!p.activo) return 'pendiente';
    if (p.vence && p.vence < hoy()) return 'vencido';
    return 'activo';
  }
  var ESTADO_TXT = { admin: 'Coach', pendiente: 'Pendiente', vencido: 'Vencido', activo: 'Activo' };

  // ---------- Bienvenida sin mensualidad activa ----------
  var planesCache = null, vigilar = null;
  // Planes y precios para la bienvenida: siempre lo último que el profe editó en "Mi página".
  // Se guardan solo 1 minuto; si la base no responde se intenta directo y, al final, el archivo de respaldo.
  function cargarPlanes() {
    if (planesCache && Date.now() - planesCache.t < 60000) return Promise.resolve(planesCache.planes);
    var directo = function () {
      if (!CFG.supabaseUrl) return null;
      return fetch(CFG.supabaseUrl + '/rest/v1/pagina?id=eq.1&select=contenido', { headers: { apikey: CFG.supabaseKey }, cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; }).then(function (f) { return f && f[0] ? f[0].contenido : null; }).catch(function () { return null; });
    };
    return api.pagina().then(function (p) { return p && p.contenido; }).catch(function () { return null; })
      .then(function (c) { return c || directo(); })
      .then(function (c) { return c || fetch('../contenido.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }); })
      .then(function (d) {
        var planes = d && Array.isArray(d.planes) ? d.planes : [];
        planesCache = { t: Date.now(), planes: planes };
        if (d && d.contacto && d.contacto.whatsapp) CFG.whatsapp = d.contacto.whatsapp;
        return planes;
      }).catch(function () { return []; });
  }

  function dejarDeVigilar() { clearInterval(vigilar); vigilar = null; }
  // Revisa cada 20 s si el profe ya activó la cuenta; cuando pasa, muestra la rutina solo
  function vigilarActivacion() {
    dejarDeVigilar();
    vigilar = setInterval(revisarActivacion, 20000);
  }
  async function revisarActivacion() {
    if (!S.perfil || S.perfil.rol === 'admin') return dejarDeVigilar();
    try {
      var p = await api.perfil(S.perfil.id);
      if (!p) return;
      var e = estadoDe(p);
      if (e === 'activo' || e === 'admin') {
        dejarDeVigilar();
        await iniciar({ id: p.id });
        if (e === 'activo') aviso('¡Tu mensualidad está activa!');
      }
    } catch (er) { /* sin conexión: se reintenta en la próxima vuelta */ }
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && vigilar) revisarActivacion(); });

  function renderBloqueo(tipo) {
    var p = S.perfil;
    var nombre = esc((p.nombre || '').split(' ')[0]);
    var vencido = tipo === 'vencido';
    var msgGeneral = vencido ? 'Hola Bastian, quiero renovar mi mensualidad (' + p.email + ')' :
      'Hola Bastian, me creé una cuenta en la zona de alumnos (' + p.email + ') y quiero empezar a entrenar';
    app.innerHTML =
      '<div class="saludo"><p class="suave peq" style="margin:0">Tu zona de alumno</p>' +
      '<h1 class="display">' + (vencido ? 'Hola de nuevo, ' : (p.sexo === 'mujer' ? 'Bienvenida, ' : 'Bienvenido, ')) + nombre + '</h1></div>' +
      '<div class="tarjeta" style="margin-top:16px;border-left:3px solid ' + (vencido ? 'var(--error)' : 'var(--alerta)') + '">' +
      '<p style="margin:0 0 4px;font-weight:700;font-size:18px">' + (vencido ? 'Tu mensualidad venció el ' + esc(fmtFecha(p.vence)) : 'Aún no tienes una mensualidad activa') + '</p>' +
      '<p class="suave" style="margin:0 0 16px">' + (vencido ?
        'Renueva con el profe y vuelves a ver tu rutina y tu progreso, tal como lo dejaste.' :
        'Elige un plan y escríbele al profe. Cuando confirme tu pago, tu rutina aparece aquí sola, no tienes que recargar.') + '</p>' +
      '<a class="boton ancho" href="' + wa(msgGeneral) + '" target="_blank" rel="noopener">' + ic('whatsapp') + 'Escribirle al profe</a></div>' +
      (p.telefono ? '' : '<form class="tarjeta" id="form-mi-tel" style="margin-top:14px">' +
        '<p style="margin:0 0 4px;font-weight:700">Deja tu WhatsApp</p><p class="suave peq" style="margin:0 0 10px">Así el profe te puede escribir para coordinar tu plan. Solo lo ve él.</p>' +
        '<div style="display:flex;gap:8px"><label for="mi-tel" class="oculto">Tu WhatsApp</label><input id="mi-tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="9 1234 5678" style="flex:1">' +
        '<button class="boton boton-chico" type="submit" style="min-height:48px">Guardar</button></div></form>') +
      '<section class="seccion" id="planes-alumno"><h3>Planes y precios</h3><p class="suave peq">Cargando planes…</p></section>';
    vigilarActivacion();
    cargarPlanes().then(function (planes) {
      var sec = document.getElementById('planes-alumno');
      if (!sec) return;
      if (!planes.length) {
        sec.innerHTML = '<h3>Planes y precios</h3><p><a href="../#planes">Ver planes en la página de inicio</a></p>';
        return;
      }
      sec.innerHTML = '<h3>Planes y precios</h3>' + planes.map(function (pl) {
        var precios = (pl.precios || []).map(function (x) {
          return '<li style="display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--borde)"><span>' + esc(x.detalle) + '</span><strong style="white-space:nowrap">' + esc(x.precio) + '</strong></li>';
        }).join('');
        return '<article class="tarjeta" style="margin-bottom:12px">' +
          '<h4 class="display" style="font-size:24px;color:var(--acento);margin-bottom:6px">' + esc(pl.nombre) + '</h4>' +
          (pl.descripcion ? '<p class="suave peq" style="margin:0 0 8px">' + esc(pl.descripcion) + '</p>' : '') +
          '<ul style="list-style:none;margin:0 0 14px;padding:0">' + precios + '</ul>' +
          '<a class="boton boton-borde ancho" href="' + wa('Hola Bastian, me interesa el plan ' + pl.nombre + ' (' + p.email + ')') + '" target="_blank" rel="noopener">Quiero este plan</a></article>';
      }).join('');
    });
  }

  // =====================================================================
  //  Vista del alumno
  // =====================================================================
  async function cargarRutina() {
    var r = await Promise.all([api.rutina(S.alumno.id), api.registros(S.alumno.id, haceDias(120)), api.fotosDe ? api.fotosDe(S.alumno.id) : [],
      api.mediciones ? api.mediciones(S.alumno.id).catch(function () { return []; }) : []]);
    S.rutina = ordenarDias(r[0]); S.regs = r[1]; S.fotos = r[2] || []; S.meds = r[3] || [];
    if (!S.rutina.some(function (d) { return d.id === S.diaSel; })) {
      var dh = diaSemanaHoy();
      var d = S.rutina.find(function (x) { return x.dia_semana === dh; }) || S.rutina[0];
      S.diaSel = d ? d.id : null;
      S.abierto = null;
    }
    renderAlumno();
  }

  function regsDe(ejId) { return S.regs.filter(function (r) { return r.ejercicio_id === ejId; }); }
  function regsHoy(ejId) { var h = hoy(); return regsDe(ejId).filter(function (r) { return r.fecha === h; }); }
  function sesionAnterior(ejId) {
    var h = hoy(); var prev = regsDe(ejId).filter(function (r) { return r.fecha < h; });
    if (!prev.length) return null;
    var f = prev.reduce(function (m, r) { return r.fecha > m ? r.fecha : m; }, '');
    return { fecha: f, regs: prev.filter(function (r) { return r.fecha === f; }).sort(function (a, b) { return a.serie - b.serie; }) };
  }
  // Un ejercicio está listo cuando cada una de sus series (1..N) tiene registro hoy; se cuentan series distintas,
  // así un toque doble nunca adelanta el ejercicio
  function seriesHechas(e) {
    var vistas = {};
    regsHoy(e.id).forEach(function (r) { if (r.serie >= 1 && r.serie <= e.series) vistas[r.serie] = true; });
    return Object.keys(vistas).length;
  }
  function ejListo(e) { return seriesHechas(e) >= e.series; }

  // Días de la rutina en orden de la semana (lunes a domingo); los que no tienen día asignado van al final
  function ordenarDias(ds) {
    return (ds || []).slice().sort(function (a, b) { return ((a.dia_semana || 8) - (b.dia_semana || 8)) || ((a.orden || 0) - (b.orden || 0)); });
  }

  // Cómo quedó cada día de la rutina esta semana (lunes a hoy), según la última vez que se entrenó:
  // 'completo' = todos los ejercicios con sus series, 'medias' = se empezó pero quedó incompleto, '' = no se hizo
  function estadoDia(d) {
    var ejs = d.ejercicios || [];
    if (!ejs.length) return '';
    var lunes = haceDias(diaSemanaHoy() - 1), ids = {};
    ejs.forEach(function (e) { ids[e.id] = true; });
    var regs = S.regs.filter(function (r) { return ids[r.ejercicio_id] && r.fecha >= lunes; });
    if (!regs.length) return '';
    var f = regs.reduce(function (m, r) { return r.fecha > m ? r.fecha : m; }, '');
    var completo = ejs.every(function (e) { return regs.filter(function (r) { return r.ejercicio_id === e.id && r.fecha === f; }).length >= e.series; });
    return completo ? 'completo' : 'medias';
  }

  // ---------- Salud: mediciones del profe y estimación de calorías ----------
  var MEDIDAS = [['peso', 'Peso', 'kg', -1], ['cintura', 'Cintura', 'cm', -1], ['brazo', 'Brazo', 'cm', 1], ['grasa', 'Grasa', '%', -1]];
  function fmtNum(n) { return (Math.round(n * 10) / 10).toString().replace('.', ','); }
  function ultimaCon(meds, k, hasta) {
    for (var i = meds.length - 1; i >= 0; i--) if (meds[i][k] != null && (!hasta || meds[i].fecha <= hasta)) return meds[i][k];
    return null;
  }
  // Mantenimiento: Katch-McArdle si hay % de grasa; si no, Mifflin-St Jeor. Actividad según días de rutina por semana.
  function calorias(p, meds, rutina) {
    var peso = ultimaCon(meds, 'peso'), grasa = ultimaCon(meds, 'grasa'), edad = edadDe(p.nacimiento), faltan = [];
    if (!peso) faltan.push('tu peso (lo anota tu profe)');
    if (grasa == null) {
      if (!p.estatura) faltan.push('tu estatura (la anota tu profe)');
      if (edad == null) faltan.push('tu fecha de nacimiento (en Mi perfil)');
      if (!p.sexo) faltan.push('si eres hombre o mujer (en Mi perfil)');
    }
    if (faltan.length) return { faltan: faltan };
    var bmr = grasa != null ? 370 + 21.6 * peso * (1 - grasa / 100) : 10 * peso + 6.25 * p.estatura - 5 * edad + (p.sexo === 'hombre' ? 5 : -161);
    var dias = (rutina || []).filter(function (d) { return d.dia_semana; }).length || (rutina || []).length;
    var factor = dias >= 6 ? 1.725 : dias >= 4 ? 1.55 : dias >= 2 ? 1.375 : 1.2;
    var tdee = bmr * factor;
    return { bmr: Math.round(bmr), tdee: Math.round(tdee / 10) * 10, bajar: Math.round(Math.max(tdee * 0.8, bmr) / 10) * 10, dias: dias, conGrasa: grasa != null };
  }
  // Gasto de una sesión de pesas: MET 4,5 × peso × horas (cada serie ~45 s más su descanso)
  function kcalSesiones(regs, rutina, meds) {
    var ejs = {}, por = {};
    (rutina || []).forEach(function (d) { (d.ejercicios || []).forEach(function (e) { ejs[e.id] = e; }); });
    regs.forEach(function (r) { var e = ejs[r.ejercicio_id]; if (!e) return; por[r.fecha] = (por[r.fecha] || 0) + 45 + Math.min(e.descanso_seg || 60, 300); });
    var out = {};
    Object.keys(por).forEach(function (f) { var peso = ultimaCon(meds, 'peso', f) || ultimaCon(meds, 'peso'); if (peso) out[f] = Math.round(4.5 * peso * por[f] / 3600); });
    return out;
  }
  function chispa(vals) {
    if (vals.length < 2) return '';
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), r = mx - mn || 1, w = 120, h = 32;
    var pts = vals.map(function (v, i) { return (i * w / (vals.length - 1)).toFixed(1) + ',' + (h - 4 - (v - mn) / r * (h - 8)).toFixed(1); }).join(' ');
    return '<svg class="chispa" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><polyline points="' + pts + '" fill="none" stroke="var(--acento)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/></svg>';
  }
  function saludHtml() {
    var meds = S.meds || [], h = '<section class="seccion"><h3>Mis medidas</h3>';
    if (!meds.length) h += '<p class="suave">Tu profe todavía no anota tus medidas. Cada mes te va a medir peso, brazo, cintura y grasa, y aquí verás cómo vas.</p>';
    else {
      var ult = meds[meds.length - 1];
      h += '<p class="peq suave" style="margin:-4px 0 12px">Última medición: ' + esc(fmtFecha(ult.fecha)) + ' · ' + meds.length + (meds.length === 1 ? ' medición' : ' mediciones') + '</p><div class="medidas">';
      MEDIDAS.forEach(function (m) {
        var vals = meds.filter(function (x) { return x[m[0]] != null; }).map(function (x) { return x[m[0]]; });
        if (!vals.length) return;
        var dif = vals[vals.length - 1] - vals[0], bueno = dif * m[3] > 0;
        h += '<div class="medida"><span class="medida-nom">' + m[1] + '</span><strong>' + fmtNum(vals[vals.length - 1]) + ' ' + m[2] + '</strong>' +
          (vals.length > 1 ? '<span class="medida-dif ' + (dif === 0 ? '' : bueno ? 'bien' : 'ojo') + '">' + (dif > 0 ? '+' : dif < 0 ? '−' : '') + fmtNum(Math.abs(dif)) + ' ' + m[2] + ' desde el inicio</span>' : '') + chispa(vals) + '</div>';
      });
      h += '</div>';
    }
    h += '</section>';
    var c = calorias(S.perfil, meds, S.rutina);
    h += '<section class="seccion"><h3>Calorías (estimación)</h3>';
    if (c.faltan) h += '<p class="suave">Para calcularlas falta ' + c.faltan.join(', ') + '.</p>';
    else h += '<div class="medidas"><div class="medida"><span class="medida-nom">Para mantener tu peso</span><strong>~' + c.tdee.toLocaleString('es-CL') + ' kcal/día</strong></div>' +
      '<div class="medida"><span class="medida-nom">Para bajar de peso</span><strong>~' + c.bajar.toLocaleString('es-CL') + ' kcal/día</strong><span class="medida-dif">20% menos, sin bajar de lo que gastas en reposo</span></div></div>' +
      '<p class="peq suave" style="margin:10px 0 0">Calculado con tu ' + (c.conGrasa ? 'peso y % de grasa' : 'peso, estatura, edad y sexo') + ' y ' + c.dias + (c.dias === 1 ? ' día' : ' días') + ' de rutina a la semana. Es una guía con margen de error: para un plan de comidas, consulta con tu profe o un nutricionista.</p>';
    var ks = kcalSesiones(S.regs, S.rutina, meds), lunes = haceDias(diaSemanaHoy() - 1), mes = hoy().slice(0, 7), sem = 0, mm = 0, tot = 0;
    Object.keys(ks).forEach(function (f) { tot += ks[f]; if (f >= lunes) sem += ks[f]; if (f.slice(0, 7) === mes) mm += ks[f]; });
    if (tot) h += '<div class="medidas" style="margin-top:14px"><div class="medida"><span class="medida-nom">Quemadas entrenando esta semana</span><strong>~' + sem.toLocaleString('es-CL') + ' kcal</strong></div>' +
      '<div class="medida"><span class="medida-nom">Este mes</span><strong>~' + mm.toLocaleString('es-CL') + ' kcal</strong><span class="medida-dif">Total registrado: ~' + tot.toLocaleString('es-CL') + ' kcal</span></div></div>' +
      '<p class="peq suave" style="margin:10px 0 0">Estimado según tu peso y el tiempo de tus series y descansos. Sin reloj que mida el pulso puede variar bastante; úsalo para motivarte, no para contar exacto.</p>';
    return h + '</section>';
  }

  // ---------- Historial del alumno: calendario por mes, detalle del día y su foto ----------
  var ESTADO_FOTO = { pendiente: 'Esperando que el profe la apruebe para el inicio', aprobada: 'Sale en el inicio de la página del profe', privada: 'La ven tú y tu profe (no sale en el inicio)' };
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function sesionDelDia(f) {
    var regs = S.regs.filter(function (r) { return r.fecha === f; });
    if (!regs.length) return null;
    var mejor = null;
    S.rutina.forEach(function (d) {
      var ids = {}; d.ejercicios.forEach(function (e) { ids[e.id] = true; });
      var n = regs.filter(function (r) { return ids[r.ejercicio_id]; }).length;
      if (n && (!mejor || n > mejor.n)) mejor = { dia: d, n: n };
    });
    if (!mejor) return null;
    var completo = mejor.dia.ejercicios.every(function (e) { return regs.filter(function (r) { return r.ejercicio_id === e.id; }).length >= e.series; });
    return { dia: mejor.dia, regs: regs, estado: completo ? 'completo' : 'medias' };
  }
  function historialHtml() {
    var m = S.histMes || hoy().slice(0, 7), y = +m.slice(0, 4), mo = +m.slice(5, 7);
    var primero = new Date(y, mo - 1, 1), dias = new Date(y, mo, 0).getDate(), vacios = (primero.getDay() + 6) % 7;
    var h = '<div class="hist-cab"><button class="boton-texto" type="button" data-accion="cerrar-historial" style="color:var(--acento)">‹ Volver a mi rutina</button></div>' +
      saludHtml() + '<section class="seccion" style="margin-top:8px"><h3>Mis entrenamientos</h3><div class="mes-nav"><button class="icono" type="button" data-mes="-1" aria-label="Mes anterior">‹</button>' +
      '<h3 style="margin:0">' + MESES[mo - 1] + ' ' + y + '</h3><button class="icono" type="button" data-mes="1" aria-label="Mes siguiente"' + (m >= hoy().slice(0, 7) ? ' disabled' : '') + '>›</button></div>' +
      '<div class="cal">' + ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(function (x) { return '<span class="cal-dow">' + x + '</span>'; }).join('');
    for (var v = 0; v < vacios; v++) h += '<span></span>';
    for (var i = 1; i <= dias; i++) {
      var f = m + '-' + (i < 10 ? '0' : '') + i, ses = sesionDelDia(f), foto = (S.fotos || []).some(function (x) { return x.fecha === f; });
      var cls = 'cal-dia' + (ses ? ' dia-' + ses.estado : '') + (f === hoy() ? ' hoy' : '') + (f === S.histSel ? ' sel' : '');
      h += '<button type="button" class="' + cls + '" data-hdia="' + f + '"' + (f > hoy() ? ' disabled' : '') + ' aria-label="' + i + ' de ' + MESES[mo - 1] +
        (ses ? (ses.estado === 'completo' ? ', rutina completa' : ', rutina a medias') : '') + (foto ? ', con foto' : '') + '">' + i + (foto ? '<span class="cal-foto"></span>' : '') + '</button>';
    }
    h += '</div><p class="peq suave cal-ley"><span class="ley completo"></span>Completa <span class="ley medias"></span>A medias <span class="cal-foto ley-foto"></span>Con foto</p></section>';
    if (S.histSel) h += detalleDiaHtml(S.histSel);
    return h;
  }
  function detalleDiaHtml(f) {
    var ses = sesionDelDia(f), foto = (S.fotos || []).find(function (x) { return x.fecha === f; });
    var d = new Date(f + 'T12:00:00');
    var h = '<section class="seccion detalle-dia"><h3>' + esc(DIAS[((d.getDay() + 6) % 7) + 1]) + ' ' + esc(fmtFecha(f)) + '</h3>';
    if (!ses && !foto) return h + '<p class="suave">Ese día no anotaste entrenamiento.</p></section>';
    if (ses) {
      h += '<p class="suave" style="margin:-4px 0 12px">' + esc(ses.dia.nombre) + ' · ' + (ses.estado === 'completo' ? 'completa' : 'a medias') + '</p><ul class="hist-ejs">';
      ses.dia.ejercicios.forEach(function (e) {
        var rs = ses.regs.filter(function (r) { return r.ejercicio_id === e.id; }).sort(function (a, b) { return a.serie - b.serie; });
        h += '<li><span class="ej-nombre" style="font-size:15px">' + esc(e.nombre) + '</span><span class="ej-meta">' +
          (rs.length ? rs.map(function (x) { return fmtKg(x.kg) + ' kg × ' + (x.reps == null ? '–' : x.reps); }).join(' · ') : 'No lo hiciste') + '</span></li>';
      });
      h += '</ul>';
    }
    if (foto) h += '<figure class="hist-foto"><img src="' + esc(foto.url) + '" alt="Tu foto de ese día"><figcaption><span>' + ESTADO_FOTO[foto.estado] + '</span>' +
      '<button class="boton-texto boton-peligro" type="button" data-borrar-foto="' + foto.id + '">Borrar foto</button></figcaption>' +
      (foto.estado === 'privada' ? '<button class="boton boton-borde boton-chico" type="button" data-foto-publica="' + foto.id + '">Que salga en el inicio</button>'
        : '<button class="boton-texto" type="button" data-foto-privada="' + foto.id + '" style="color:var(--acento)">Que no salga en el inicio</button>') + '</figure>';
    return h + '</section>';
  }

  // Estado de la mensualidad bajo el saludo (los coaches no tienen mensualidad)
  function lineaPlan(p) {
    if (p.rol === 'admin') return '';
    var e = estadoDe(p), txt, color = 'var(--texto-suave)';
    if (e !== 'activo') { txt = e === 'vencido' ? 'Mensualidad vencida el ' + fmtFecha(p.vence) : 'Mensualidad inactiva'; color = 'var(--error)'; }
    else if (!p.vence) txt = 'Mensualidad activa';
    else if (p.vence === hoy()) { txt = 'Tu mensualidad vence hoy'; color = 'var(--alerta)'; }
    else txt = 'Mensualidad activa hasta el ' + fmtFecha(p.vence);
    return '<p class="peq" style="margin:4px 0 0;color:' + color + '">' + esc(txt) + '</p>';
  }

  function renderAlumno() {
    mostrarCabecera(true);
    var cambiar = document.getElementById('btn-cambiar-vista');
    cambiar.classList.toggle('oculto', !S.previa && !S.miRutina);
    cambiar.textContent = 'Volver al panel';
    var nombre = (S.alumno.nombre || '').split(' ')[0];
    var html = '';
    if (S.previa) html += '<p class="msg" style="margin-top:16px">Vista previa: así ve su rutina ' + esc(S.alumno.nombre) + '. Aquí no se guardan series.</p>';
    html += '<div class="saludo"><p class="suave peq" style="margin:0">' + esc(DIAS[diaSemanaHoy()]) + ' ' + esc(fmtFecha(hoy())) + '</p>' +
      '<h1 class="display">' + (S.previa ? 'Rutina de ' : 'Vamos, ') + '<span class="nombre-acento">' + esc(nombre) + '</span></h1>' +
      lineaPlan(S.alumno) + '</div>';
    if (S.historial) { app.innerHTML = html + historialHtml(); return; }
    if (S.miRutina || (api.fotosDe && S.rutina.length)) html += '<div class="botones-saludo">' +
      (api.fotosDe && S.rutina.length ? '<button class="boton boton-borde boton-chico btn-historial" type="button" data-accion="historial">' + ic('calendario') + 'Mi progreso</button>' : '') +
      (S.miRutina ? '<button class="boton boton-borde boton-chico btn-historial" type="button" data-accion="editar-mi-rutina">' + ic('editar') + 'Editar mi rutina</button>' : '') + '</div>';

    if (!S.rutina.length) {
      app.innerHTML = html + '<div class="vacio tarjeta" style="margin-top:20px"><p style="margin:0">' + (S.miRutina ? 'Todavía no tienes rutina. Toca <strong>Editar mi rutina</strong> para armarla igual que a un alumno.' : 'El profe todavía no carga tu rutina. Vuelve a revisar pronto.') + '</p></div>';
      return;
    }
    html += '<div class="chips" role="group" aria-label="Días de la rutina">' + S.rutina.map(function (d) {
      var est = estadoDia(d);
      return '<button class="chip' + (est ? ' dia-' + est : '') + '" type="button" data-dia="' + d.id + '" aria-pressed="' + (d.id === S.diaSel) + '"' +
        (est ? ' title="' + (est === 'completo' ? 'Rutina completa esta semana' : 'Rutina a medias esta semana') + '"' : '') + '>' +
        (est === 'completo' ? ic('check') : '') + esc(d.nombre) +
        (d.dia_semana ? '<small>' + DIAS_C[d.dia_semana] + '</small>' : '') +
        (est ? '<span class="sr-only">' + (est === 'completo' ? ' (completa)' : ' (a medias)') + '</span>' : '') + '</button>';
    }).join('') + '</div>';

    var dia = S.rutina.find(function (d) { return d.id === S.diaSel; });
    var ejs = dia.ejercicios;
    var listos = ejs.filter(ejListo).length;
    html += '<div class="cabecera-dia"><h2 class="display">' + esc(dia.nombre) + '</h2>' +
      '<span class="suave peq">' + listos + ' de ' + ejs.length + ' listos</span></div>' +
      '<div class="progreso"><div style="width:' + (ejs.length ? Math.round(listos / ejs.length * 100) : 0) + '%"></div></div>';
    if (!ejs.length) html += '<p class="suave">Este día aún no tiene ejercicios.</p>';
    html += ejs.map(function (e, i) { return tarjetaEjercicio(e, i); }).join('');
    if (ejs.length && listos === ejs.length) {
      var fotoHoy = (S.fotos || []).find(function (f) { return f.fecha === hoy(); });
      var kHoy = kcalSesiones(S.regs, S.rutina, S.meds || [])[hoy()];
      html += '<div class="vacio"><h2 class="display" style="font-size:30px">Rutina lista</h2><p class="suave">Buen trabajo. Nos vemos en la próxima.</p>' +
        (kHoy ? '<p class="kcal-hoy">' + ic('fuego') + 'Hoy quemaste ~' + kHoy + ' kcal <small>(estimado)</small></p>' : '');
      if (api.fotosDe && !S.previa) {
        if (fotoHoy) html += '<div class="foto-hoy"><img src="' + esc(fotoHoy.url) + '" alt="Tu foto de hoy"><div><strong>Foto de hoy guardada</strong><p class="peq suave">' + ESTADO_FOTO[fotoHoy.estado] + '</p>' +
          (fotoHoy.estado === 'privada'
            ? '<button class="boton boton-borde boton-chico" type="button" data-foto-publica="' + fotoHoy.id + '" style="margin:2px 0 8px">Que salga en el inicio</button>'
            : '<button class="boton-texto" type="button" data-foto-privada="' + fotoHoy.id + '" style="display:block;margin:0 0 4px;padding-left:0">Que no salga en el inicio</button>') +
          '<button class="boton-texto" type="button" data-accion="historial" style="color:var(--acento);padding-left:0">Verla en mi progreso</button></div></div>';
        else html += '<div class="subir-foto"><p class="foto-invita"><strong>Mira tu avance día a día</strong>Sácate una foto después de cada entrenamiento y compárala en Mi progreso. Tu profe también la ve para seguir tu progreso.</p>' +
          '<label class="boton">' + ic('camara') + 'Sacarme la foto de hoy<input type="file" accept="image/*" data-foto-dia hidden></label>' +
          '<label class="check-linea"><input type="checkbox" id="foto-publica"> Que también salga en el inicio de la página del profe</label>' +
          '<p class="peq suave" style="margin:6px 0 0">Si la marcas, el profe la revisa antes de mostrarla. Evita que salgan otras personas sin su permiso.</p></div>';
      }
      html += '</div>';
    }
    if (api.enviarSugerencia && !S.previa && !S.miRutina) {
      html += '<div class="sug-alumno">' + (S.sugAbierta ?
        '<form id="form-sug"><label for="sug-texto"><strong>Cuéntame qué te gustaría agregar a la página</strong></label>' +
        '<textarea id="sug-texto" rows="4" maxlength="600" placeholder="Por ejemplo: ver un gráfico de mi progreso…" required></textarea>' +
        '<div style="display:flex;gap:10px;align-items:center"><button class="boton boton-chico" type="submit">Enviar</button>' +
        '<button class="boton-texto" type="button" data-accion="cerrar-sug">Cancelar</button></div></form>' :
        '<button class="sug-abrir" type="button" data-accion="abrir-sug">' + ic('mensaje') + 'Cuéntame qué te gustaría agregar a la página</button>') + '</div>';
    }
    app.innerHTML = html;
  }

  function tarjetaEjercicio(e, i) {
    var abierto = S.abierto === e.id;
    var listo = ejListo(e);
    var meta = e.series + ' × ' + esc(e.reps) + ' · descanso ' + descansoTxt(e.descanso_seg);
    var h = '<article class="ejercicio' + (abierto ? ' abierto' : '') + (listo ? ' listo' : '') + '" data-ej="' + e.id + '">' +
      '<button class="ej-cab" type="button" data-abrir="' + e.id + '" aria-expanded="' + abierto + '">' +
      '<span class="ej-num">' + (listo ? ic('check') : (i + 1)) + '</span>' + (e.imagen ? miniatura(e.imagen, 'chica') : '') +
      '<span class="ej-info"><span class="ej-nombre">' + esc(e.nombre) + '</span><span class="ej-meta">' + meta + '</span></span>' +
      '<span class="ej-flecha">' + ic('abajo') + '</span></button>';
    if (abierto) {
      // El video queda escondido hasta que el alumno lo pida
      var tieneVideo = !!videoEmbed(e.video);
      var ver = S.verVideo === e.id;
      h += '<div class="ej-cuerpo">';
      // Solo la miniatura junto al nombre (el crédito de las ilustraciones está al pie de la página de inicio)
      if (tieneVideo || DEMO) {
        h += '<button class="boton boton-borde boton-chico ancho boton-video" type="button" data-video="' + e.id + '" aria-expanded="' + ver + '">' +
          ic('play') + (ver ? 'Ocultar video' : 'Ver cómo se hace') + '</button>';
        if (ver) h += tieneVideo ? iframeVideo(e.video, e.nombre, e.video_formato) : '<div class="sin-video">Aquí aparece el video de Drive o YouTube que suba el profe.</div>';
      }
      h += (e.notas_bib ? '<p class="notas">' + esc(e.notas_bib) + '</p>' : '') + (e.notas ? '<p class="notas">' + esc(e.notas) + '</p>' : '');
      var hoyR = regsHoy(e.id);
      var ant = sesionAnterior(e.id);
      var repsDef = primerNumero(e.reps);
      h += '<table class="series"><thead><tr><th scope="col">Serie</th><th scope="col">Kg</th><th scope="col">Reps</th><th scope="col"><span class="oculto">Hecha</span></th></tr></thead><tbody>';
      for (var s = 1; s <= e.series; s++) {
        var r = hoyR.find(function (x) { return x.serie === s; });
        var a = ant && ant.regs.find(function (x) { return x.serie === s; });
        var phKg = a && a.kg != null ? fmtKg(a.kg) : 'kg';
        var phR = a && a.reps != null ? a.reps : (repsDef != null ? repsDef : '');
        h += '<tr data-serie="' + s + '"><td>' + s + '</td>' +
          '<td><input inputmode="decimal" aria-label="Kg serie ' + s + '" data-campo="kg" value="' + (r && r.kg != null ? fmtKg(r.kg) : '') + '" placeholder="' + esc(phKg) + '"></td>' +
          '<td><input inputmode="numeric" aria-label="Reps serie ' + s + '" data-campo="reps" value="' + (r && r.reps != null ? r.reps : '') + '" placeholder="' + esc(phR) + '"></td>' +
          '<td><button class="check" type="button" data-check="' + s + '" aria-pressed="' + !!r + '" aria-label="Marcar serie ' + s + ' como hecha"' + (S.previa ? ' disabled' : '') + '>' + ic('check') + '</button></td></tr>';
      }
      h += '</tbody></table>';
      if (ant) h += '<p class="anterior">Última vez (' + esc(fmtFecha(ant.fecha)) + '): ' + ant.regs.map(function (x) { return fmtKg(x.kg) + ' kg × ' + (x.reps == null ? '–' : x.reps); }).join(' · ') + '</p>';
      else h += '<p class="anterior">Si dejas kg o reps vacíos, se guarda lo que aparece en gris.</p>';
      h += '</div>';
    }
    return h + '</article>';
  }

  function ejercicioPorId(id) {
    for (var i = 0; i < S.rutina.length; i++) {
      var e = S.rutina[i].ejercicios.find(function (x) { return x.id === id; });
      if (e) return e;
    }
    return null;
  }

  var seriesEnCurso = {};
  async function guardarSerie(ejId, serie, forzarCheck) {
    if (S.previa) return;
    var clave = ejId + '-' + serie;
    if (seriesEnCurso[clave]) return;          // toque doble mientras se guarda: se ignora
    seriesEnCurso[clave] = true;
    var btnS = app.querySelector('[data-ej="' + ejId + '"] [data-check="' + serie + '"]');
    if (btnS && !forzarCheck) btnS.classList.add('guardando');
    try { await guardarSerieAhora(ejId, serie, forzarCheck); }
    finally { delete seriesEnCurso[clave]; if (btnS) btnS.classList.remove('guardando'); }
  }
  async function guardarSerieAhora(ejId, serie, forzarCheck) {
    var e = ejercicioPorId(ejId);
    var fila = app.querySelector('[data-ej="' + ejId + '"] tr[data-serie="' + serie + '"]');
    var inKg = fila.querySelector('[data-campo=kg]'), inR = fila.querySelector('[data-campo=reps]');
    var kg = num(inKg.value); if (kg == null) kg = num(inKg.placeholder);
    var reps = num(inR.value); if (reps == null) reps = num(inR.placeholder);
    var reg = { alumno_id: S.alumno.id, ejercicio_id: ejId, fecha: hoy(), serie: serie, kg: kg, reps: reps == null ? null : Math.round(reps) };
    var existe = S.regs.find(function (r) { return r.ejercicio_id === ejId && r.fecha === reg.fecha && r.serie === serie; });
    try {
      if (existe && !forzarCheck) {          // desmarcar
        await api.borrarRegistro(reg);
        S.regs = S.regs.filter(function (r) { return !(r.ejercicio_id === ejId && r.fecha === reg.fecha && r.serie === serie); });
        renderAlumno();
        return;
      }
      var g = await api.guardarRegistro(reg);
      if (!forzarCheck) S.verVideo = null;
      S.regs = S.regs.filter(function (r) { return !(r.ejercicio_id === ejId && r.fecha === reg.fecha && r.serie === serie); });
      S.regs.unshift(g);
      var eraUltima = !forzarCheck && serie === e.series;
      var dia = S.rutina.find(function (d) { return d.id === S.diaSel; });
      if (!forzarCheck && ejListo(e)) {
        var sig = dia.ejercicios.find(function (x) { return !ejListo(x); });
        S.abierto = sig ? sig.id : null;
      }
      renderAlumno();
      if (!forzarCheck && e.descanso_seg > 0 && dia.ejercicios.some(function (x) { return !ejListo(x); })) {
        iniciarTimer(e.descanso_seg, eraUltima ? 'Descanso · sigue el próximo ejercicio' : 'Descanso · serie ' + (serie + 1) + ' de ' + e.series);
      }
      if (!forzarCheck && S.abierto && S.abierto !== ejId) {
        var t = app.querySelector('[data-ej="' + S.abierto + '"]');
        if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (er) { aviso(errorTxt(er)); }
  }

  // ---------- temporizador de descanso ----------
  var timer = { el: document.getElementById('timer'), id: null, fin: 0, total: 0 };
  function iniciarTimer(seg, txt) {
    clearInterval(timer.id);
    timer.fin = Date.now() + seg * 1000; timer.total = seg;
    timer.el.classList.remove('oculto', 'fin');
    document.getElementById('timer-txt').textContent = txt;
    tick();
    timer.id = setInterval(tick, 250);
  }
  function tick() {
    var resta = (timer.fin - Date.now()) / 1000;
    document.getElementById('timer-num').textContent = fmtSeg(Math.ceil(resta));
    document.getElementById('timer-barra').style.width = Math.max(0, Math.min(100, resta / timer.total * 100)) + '%';
    if (resta <= 0) {
      clearInterval(timer.id);
      timer.el.classList.add('fin');
      document.getElementById('timer-txt').textContent = 'Descanso terminado';
      document.getElementById('timer-num').textContent = '¡Dale!';
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
      timer.id = setTimeout(cerrarTimer, 4000);
    }
  }
  function cerrarTimer() { clearInterval(timer.id); clearTimeout(timer.id); timer.el.classList.add('oculto'); }
  document.getElementById('timer-saltar').addEventListener('click', cerrarTimer);

  // =====================================================================
  //  Panel del profe
  // =====================================================================
  function cabeceraPanel(activa) {
    var ns = S.profe.sugNuevas || 0;
    return '<div class="saludo saludo-panel"><button class="sug-btn" type="button" data-accion="ver-sug" aria-label="Sugerencias de alumnos' + (ns ? ', ' + ns + ' nuevas' : '') + '">' + ic('mensaje') +
      (ns ? '<span class="burbuja">' + ns + '</span>' : '') + '</button><p class="suave peq" style="margin:0">Panel del profe</p>' +
      '<h1 class="display">' + ({ pagina: 'Mi página', coaches: 'Coaches', biblioteca: 'Biblioteca', avances: 'Avances' }[activa] || 'Alumnos') + '</h1></div>' +
      '<div class="segmento seg-panel" role="tablist" aria-label="Secciones del panel">' +
      [['alumnos', 'Alumnos'], ['avances', 'Avances'], ['biblioteca', 'Biblioteca'], ['coaches', 'Coaches'], ['pagina', 'Mi página']].map(function (x) {
        var n = x[0] === 'avances' ? fotosPendientes() : 0;
        return '<button type="button" role="tab" data-vista="' + x[0] + '" aria-selected="' + (activa === x[0]) + '">' + x[1] +
          (n ? '<span class="burbuja" aria-label="' + n + ' por aprobar">+' + n + '</span>' : '') + '</button>';
      }).join('') + '</div>';
  }

  // ---------- Sugerencias de alumnos (ventana sobre el panel, sin pestaña propia) ----------
  async function abrirSugerencias() {
    var P = S.profe, lista;
    try { lista = await api.sugerencias(); } catch (e) { return aviso(errorTxt(e)); }
    var nuevas = lista.filter(function (x) { return !x.leida; }).map(function (x) { return x.id; });
    var nombre = function (id) { var a = (P.alumnos || []).find(function (x) { return x.id === id; }); return a ? a.nombre : 'Alumno'; };
    var m = document.getElementById('sug-modal');
    if (!m) {
      m = document.createElement('div'); m.id = 'sug-modal'; m.className = 'modal'; document.body.appendChild(m);
      m.addEventListener('click', async function (ev) {
        if (ev.target === m || ev.target.closest('[data-sug-cerrar]')) { m.remove(); document.body.style.overflow = ''; return; }
        var b = ev.target.closest('[data-sug-borrar]');
        if (b) {
          if (!confirmar(b, 'Toca de nuevo para borrarla')) return;
          try { await api.borrarSugerencia(+b.dataset.sugBorrar); b.closest('li').remove(); aviso('Sugerencia borrada');
            if (!m.querySelector('.sug-lista li')) m.querySelector('.sug-lista').outerHTML = '<p class="suave">No hay sugerencias.</p>'; }
          catch (e) { aviso(errorTxt(e)); }
        }
      });
    }
    m.innerHTML = '<div class="modal-caja" role="dialog" aria-modal="true" aria-labelledby="sug-tit"><div class="modal-cab"><h2 id="sug-tit">Sugerencias de alumnos</h2>' +
      '<button class="icono" type="button" data-sug-cerrar aria-label="Cerrar">✕</button></div>' +
      (lista.length ? '<ul class="sug-lista">' + lista.map(function (x) {
        return '<li><div class="sug-meta"><strong>' + esc(nombre(x.alumno_id)) + '</strong> · ' + esc(fmtFecha(x.creado.slice(0, 10))) + (x.leida ? '' : ' <span class="estado pendiente">Nueva</span>') + '</div>' +
          '<p>' + esc(x.texto) + '</p><button class="boton-texto boton-peligro" type="button" data-sug-borrar="' + x.id + '">Borrar</button></li>';
      }).join('') + '</ul>' : '<p class="suave">Todavía no hay sugerencias. Los alumnos las envían desde el final de su rutina.</p>') + '</div>';
    document.body.style.overflow = 'hidden';
    if (nuevas.length) {
      try { await api.marcarSugLeidas(nuevas); P.sugNuevas = 0; var bb = document.querySelector('.sug-btn .burbuja'); if (bb) bb.remove(); } catch (e) {}
    }
  }

  function fotosPendientes() { return (S.profe && S.profe.fotos || []).filter(function (f) { return f.estado === 'pendiente'; }).length; }

  // Coaches: botón "Mi rutina" en la barra de arriba para entrenar con su propia rutina
  function botonMiRutina() {
    var b = document.getElementById('btn-cambiar-vista');
    b.classList.toggle('oculto', !(S.perfil && S.perfil.rol === 'admin'));
    b.textContent = 'Mi rutina';
  }
  function abrirMiRutina() {
    cerrarTimer(); window.scrollTo(0, 0);
    S.alumno = S.perfil; S.previa = false; S.miRutina = true; S.diaSel = null; S.historial = false;
    return cargarRutina();
  }

  async function abrirPanel() {
    S.previa = false; S.miRutina = false;
    if (S.profe.vista === 'pagina') return abrirPagina();
    if (S.profe.vista === 'biblioteca' && !S.profe.sel) return abrirBiblioteca();
    botonMiRutina();
    var ra = await Promise.all([api.alumnos(), api.fotosTodas ? api.fotosTodas().catch(function () { return S.profe.fotos || []; }) : [],
      api.sugNuevas ? api.sugNuevas().catch(function () { return S.profe.sugNuevas || 0; }) : 0]);
    S.profe.alumnos = ra[0]; S.profe.fotos = ra[1]; S.profe.sugNuevas = ra[2];
    if (S.profe.sel) {
      S.profe.sel = S.profe.alumnos.find(function (a) { return a.id === S.profe.sel.id; }) || null;
      if (S.profe.sel) return cargarAlumnoProfe();
    }
    if (S.profe.vista === 'coaches') return renderCoaches();
    if (S.profe.vista === 'avances') return renderAvances();
    renderPanel();
  }

  // ---------- Pestaña Coaches ----------
  function renderCoaches() {
    mostrarCabecera(true);
    var P = S.profe;
    var coaches = P.alumnos.filter(function (a) { return a.rol === 'admin'; });
    var candidatos = P.alumnos.filter(function (a) { return a.rol !== 'admin'; });
    var h = cabeceraPanel('coaches') +
      '<p class="suave" style="margin:0 0 14px">Los coaches pueden activar alumnos, editar rutinas y cambiar la página de inicio. Dale este permiso solo a gente de confianza.</p>' +
      '<ul class="lista">' + coaches.map(function (a) {
        var yo = S.perfil && S.perfil.id === a.id;
        return '<li style="display:flex;align-items:center;gap:8px">' +
          '<button class="alumno-fila" type="button" data-alumno="' + esc(a.id) + '" style="flex:1;min-width:0">' +
          '<span class="avatar" aria-hidden="true">' + esc(iniciales(a.nombre)) + '</span>' +
          '<span class="ej-info"><span class="ej-nombre">' + esc(a.nombre || '(sin nombre)') + (yo ? ' <span class="estado admin">Tú</span>' : '') + '</span>' +
          '<span class="ej-meta" style="overflow-wrap:anywhere">' + esc(a.email) + '</span></span></button>' +
          (yo ? '' : '<button class="boton-texto boton-peligro" type="button" data-accion="quitar-coach" data-id="' + esc(a.id) + '">Quitar</button>') +
          '</li>';
      }).join('') + '</ul>' +
      '<div class="tarjeta" style="margin-top:20px">' +
      '<p style="margin:0 0 10px;font-weight:700">Agregar coach</p>' +
      (candidatos.length ?
        '<div class="campo"><label for="nuevo-coach">Elige a la persona (tiene que haber creado su cuenta)</label>' +
        '<select id="nuevo-coach"><option value="">Elegir…</option>' + candidatos.map(function (a) {
          return '<option value="' + esc(a.id) + '">' + esc((a.nombre || '(sin nombre)') + ' · ' + a.email) + '</option>';
        }).join('') + '</select></div>' +
        '<button class="boton boton-borde" type="button" data-accion="hacer-coach">Hacer coach</button>' :
        '<p class="suave peq" style="margin:0">Primero la persona tiene que crear su cuenta en esta página.</p>') +
      '</div>';
    app.innerHTML = h;
  }

  function renderPanel() {
    mostrarCabecera(true);
    var P = S.profe;
    var lista = P.alumnos.filter(function (a) { return a.rol !== 'admin'; });
    var cuenta = { todos: lista.length, pendiente: 0, activo: 0, vencido: 0, coach: P.alumnos.length - lista.length };
    lista.forEach(function (a) { cuenta[estadoDe(a)]++; });
    var filtros = [['todos', 'Todos'], ['pendiente', 'Pendientes'], ['activo', 'Activos'], ['vencido', 'Vencidos']];
    app.innerHTML = cabeceraPanel('alumnos') +
      '<div class="filtros" role="group" aria-label="Filtrar alumnos" style="margin-top:14px">' + filtros.map(function (f) {
        return '<button class="chip" type="button" data-filtro="' + f[0] + '" aria-pressed="' + (P.filtro === f[0]) + '">' + f[1] + '<small>' + cuenta[f[0]] + '</small></button>';
      }).join('') + '</div>' +
      '<div class="campo"><label for="buscar" class="oculto">Buscar alumno</label><input id="buscar" type="search" placeholder="Buscar por nombre, correo o teléfono" value="' + esc(P.busqueda) + '"></div>' +
      (fotosPendientes() ? '<button class="aviso-fotos" type="button" data-vista="avances">' + ic('camara') + '<span>' + fotosPendientes() +
        (fotosPendientes() === 1 ? ' foto nueva' : ' fotos nuevas') + ' para aprobar en Avances</span>›</button>' : '') +
      '<ul class="lista" id="lista-alumnos"></ul>' +
      (cuenta.pendiente ? '' : '<p class="peq suave" style="margin-top:20px">Los alumnos crean su cuenta en esta misma página y aparecen aquí como pendientes para que los actives.</p>');
    pintarLista();
  }

  // ---------- Pestaña Avances: fotos por aprobar, las que están en el inicio y las últimas de todos ----------
  function renderAvances() {
    mostrarCabecera(true);
    var P = S.profe;
    // fotos agrupadas por alumno, alumnos en orden alfabético
    var grupos = {};
    (P.fotos || []).forEach(function (f) { (grupos[f.alumno_id] = grupos[f.alumno_id] || []).push(f); });
    var alumnos = Object.keys(grupos).map(function (id) {
      var a = P.alumnos.find(function (x) { return x.id === id; });
      var fs = grupos[id].slice().sort(function (x, y) { return x.fecha < y.fecha ? -1 : x.fecha > y.fecha ? 1 : x.id - y.id; });
      return { id: id, nombre: a ? a.nombre : 'Alumno', existe: !!a, fotos: fs };
    }).sort(function (x, y) { return x.nombre.localeCompare(y.nombre, 'es'); });
    var h = cabeceraPanel('avances') + '<div id="fotos-panel"></div><section class="seccion"><h3>Avances por alumno</h3>';
    if (!alumnos.length) h += '<p class="suave">Cuando tus alumnos terminen su rutina y se saquen una foto, aparecerán aquí, aunque no quieran salir en la página.</p>';
    else {
      h += '<p class="peq suave" style="margin:-4px 0 10px">Toca un alumno para comparar su primera y su última foto.</p><ul class="lista av-lista">';
      alumnos.forEach(function (al) {
        var abierto = P.avSel === al.id, fs = al.fotos, ult = fs[fs.length - 1];
        h += '<li><button class="alumno-fila av-fila" type="button" data-av="' + esc(al.id) + '" aria-expanded="' + abierto + '">' +
          '<span class="avatar" aria-hidden="true">' + esc(iniciales(al.nombre)) + '</span>' +
          '<span class="ej-info"><span class="ej-nombre">' + esc(al.nombre) + '</span><span class="ej-meta">' + fs.length + (fs.length === 1 ? ' foto' : ' fotos') + ' · última ' + esc(fmtFecha(ult.fecha)) + '</span></span>' +
          '<span class="av-flecha" aria-hidden="true">›</span></button>';
        if (abierto) {
          var foto = function (f, et) {
            return '<a class="av-foto" href="' + esc(f.url) + '" target="_blank" rel="noopener"><img src="' + esc(f.url) + '" alt="' + et + ' foto, ' + esc(fmtFecha(f.fecha)) + '" loading="lazy">' +
              '<span>' + (et ? '<strong>' + et + '</strong> · ' : '') + esc(fmtFecha(f.fecha)) + (f.estado === 'aprobada' ? ' · en el inicio' : '') + '</span></a>';
          };
          h += '<div class="av-detalle">';
          if (P.avTodas) {
            h += '<div class="avances">' + fs.slice().reverse().map(function (f) { return foto(f, ''); }).join('') + '</div>' +
              '<button class="boton-texto" type="button" data-av-todas="0" style="color:var(--acento)">Ver solo primera y última</button>';
          } else {
            h += '<div class="av-par">' + foto(fs[0], fs.length > 1 ? 'Primera' : 'Única') + (fs.length > 1 ? foto(ult, 'Última') : '') +
              (fs.length > 2 ? '<button class="av-mas" type="button" data-av-todas="1" aria-label="Ver las ' + fs.length + ' fotos"><span>…</span><small>Ver las ' + fs.length + '</small></button>' : '') + '</div>';
          }
          if (al.existe) h += '<button class="boton-texto" type="button" data-alumno="' + esc(al.id) + '" style="color:var(--acento);margin-top:6px">Abrir ficha de ' + esc(al.nombre.split(' ')[0]) + ' ›</button>';
          h += '</div>';
        }
        h += '</li>';
      });
      h += '</ul>';
    }
    app.innerHTML = h + '</section>';
    pintarFotosPanel();
  }

  // Tarjeta de fotos en el panel: pestaña "Por aprobar" y pestaña "En el inicio" (para quitar las ya publicadas)
  function pintarFotosPanel() {
    var P = S.profe, el = document.getElementById('fotos-panel');
    if (!el || !P.fotos) return;
    var pend = P.fotos.filter(function (f) { return f.estado === 'pendiente'; }), apr = P.fotos.filter(function (f) { return f.estado === 'aprobada'; });
    var tab = P.tabFotos || (pend.length ? 'pend' : 'inicio');
    var nombre = function (id) { var a = P.alumnos.find(function (x) { return x.id === id; }); return a ? (a.nombre || '').split(' ')[0] : 'Alumno'; };
    var h = '<div class="tarjeta fotos-tarjeta"><h3 style="margin:0 0 10px">Fotos de alumnos</h3>' +
      '<div class="segmento seg-fotos" role="tablist"><button type="button" role="tab" data-tab-fotos="pend" aria-selected="' + (tab === 'pend') + '">Por aprobar' + (pend.length ? ' (' + pend.length + ')' : '') + '</button>' +
      '<button type="button" role="tab" data-tab-fotos="inicio" aria-selected="' + (tab === 'inicio') + '">En el inicio (' + apr.length + ')</button></div>';
    var lista = tab === 'pend' ? pend : apr;
    if (!lista.length) h += '<p class="peq suave" style="margin:12px 0 0">' + (tab === 'pend' ? 'No hay fotos nuevas por aprobar.' : 'Todavía no hay fotos en el inicio.') + '</p>';
    else {
      h += '<p class="peq suave" style="margin:10px 0 12px">' + (tab === 'pend' ? 'Las que apruebes salen al final de la página de inicio.' : 'Al quitar una, deja de salir en el inicio; el alumno la sigue viendo en su progreso.') + '</p><div class="fotos-pend">';
      lista.forEach(function (f) {
        h += '<div class="foto-pend"><img src="' + esc(f.url) + '" alt="Foto de ' + esc(nombre(f.alumno_id)) + '" loading="lazy"><span class="peq suave">' + esc(nombre(f.alumno_id)) + ' · ' + esc(fmtFecha(f.fecha)) + '</span><div class="foto-acc">' +
          (tab === 'pend' ? '<button class="boton boton-chico" type="button" data-foto-ok="' + f.id + '">Aprobar</button><button class="boton-texto" type="button" data-foto-no="' + f.id + '">No mostrar</button>'
            : '<button class="boton-texto boton-peligro" type="button" data-foto-no="' + f.id + '">Quitar del inicio</button>') + '</div></div>';
      });
      h += '</div>';
    }
    el.innerHTML = h + '</div>';
  }

  function pintarLista() {
    var P = S.profe, q = P.busqueda.toLowerCase();
    var items = P.alumnos.filter(function (a) {
      if (P.filtro === 'coach') { if (a.rol !== 'admin') return false; }
      else {
        if (a.rol === 'admin') return false;
        if (P.filtro !== 'todos' && estadoDe(a) !== P.filtro) return false;
      }
      return !q || (a.nombre + ' ' + a.email + ' ' + (a.telefono || '')).toLowerCase().indexOf(q.replace(/^\+/, '')) >= 0;
    });
    document.getElementById('lista-alumnos').innerHTML = items.length ? items.map(function (a) {
      var e = estadoDe(a);
      return '<li style="display:flex;align-items:center;gap:4px"><button class="alumno-fila" type="button" data-alumno="' + esc(a.id) + '" style="flex:1;min-width:0">' +
        '<span class="avatar" aria-hidden="true">' + esc(iniciales(a.nombre)) + '</span>' +
        '<span class="ej-info"><span class="ej-nombre">' + esc(a.nombre || '(sin nombre)') + '</span><span class="ej-meta" style="overflow-wrap:anywhere">' + esc(a.telefono ? fmtTel(a.telefono) : a.email) +
        (a.vence ? ' · vence ' + esc(fmtFecha(a.vence)) : (a.rol !== 'admin' ? ' · <span style="color:var(--alerta)">sin mensualidad</span>' : '')) + '</span></span>' +
        '<span class="estado ' + e + '">' + ESTADO_TXT[e] + '</span></button>' +
        (a.telefono ? '<a class="icono icono-wa" href="' + esc(waA(a.telefono, mensajeAlumno(a))) + '" target="_blank" rel="noopener" aria-label="WhatsApp a ' + esc(a.nombre) + '">' + ic('whatsapp') + '</a>' : '') + '</li>';
    }).join('') : '<li class="suave" style="padding:20px 4px">No hay alumnos en esta lista.</li>';
  }

  // Mensaje listo para WhatsApp según el estado del alumno
  function mensajeAlumno(a) {
    var n = (a.nombre || '').split(' ')[0];
    var e = estadoDe(a);
    if (e === 'pendiente') return 'Hola ' + n + ', te escribo de parte de Bastian Ortubia, Personal Trainer. Vi que te registraste en la zona de alumnos de bastiantrainer.cl. ¿Te gustaría partir con algún plan? Te cuento las opciones.';
    if (e === 'vencido') return 'Hola ' + n + ', te escribo de parte de Bastian Ortubia. Tu mensualidad venció el ' + fmtFecha(a.vence) + '. ¿Quieres renovarla para seguir con tu rutina?';
    return 'Hola ' + n + ', ';
  }

  async function cargarAlumnoProfe() {
    var a = S.profe.sel;
    var r = await Promise.all([api.rutina(a.id), api.registros(a.id, haceDias(30)), api.fotosDe ? api.fotosDe(a.id) : [],
      api.mediciones ? api.mediciones(a.id).catch(function () { return []; }) : []]);
    S.profe.rutina = r[0]; S.profe.regs = r[1]; S.profe.meds = r[3] || []; S.profe.fotosAl = (r[2] || []).sort(function (x, y) { return x.fecha < y.fecha ? 1 : -1; });
    renderAlumnoProfe();
  }

  function sumarMes(base) {
    var d = new Date((base > hoy() ? base : hoy()) + 'T12:00:00');
    d.setMonth(d.getMonth() + 1);
    return fechaLocal(d);
  }

  function renderAlumnoProfe() {
    var P = S.profe, a = P.sel, e = estadoDe(a);
    var y = window.scrollY;
    var h = '<p style="margin:12px 0 0"><button class="boton-texto" type="button" data-accion="volver-lista" style="padding-left:0">' + ic('volver') + (P.desdeMiRutina ? ' Mi rutina' : P.vista === 'coaches' ? ' Coaches' : ' Alumnos') + '</button></p>' +
      '<div style="display:flex;align-items:center;gap:14px;margin:6px 0 18px">' +
      '<span class="avatar" style="width:52px;height:52px;font-size:18px" aria-hidden="true">' + esc(iniciales(a.nombre)) + '</span>' +
      '<div style="min-width:0;flex:1"><h1 class="display" style="font-size:30px">' + esc(a.nombre || '(sin nombre)') + '</h1>' +
      '<p class="suave peq" style="margin:2px 0 0;overflow-wrap:anywhere">' + esc(a.email) + (a.telefono ? ' · ' + esc(fmtTel(a.telefono)) : '') + '</p>' +
      '<label class="peq suave" style="display:inline-flex;align-items:center;gap:6px;margin-top:4px">Sexo ' +
      '<select id="p-sexo" style="min-height:36px;width:auto;padding:4px 8px"><option value="">Sin indicar</option>' +
      '<option value="hombre"' + (a.sexo === 'hombre' ? ' selected' : '') + '>Hombre</option>' +
      '<option value="mujer"' + (a.sexo === 'mujer' ? ' selected' : '') + '>Mujer</option></select></label>' +
      (function () {
        var ed = edadDe(a.nacimiento), xs = [];
        if (ed != null) xs.push(ed + ' años'); if (a.objetivo && OBJETIVOS[a.objetivo]) xs.push(OBJETIVOS[a.objetivo]);
        return xs.length ? '<p class="peq suave" style="margin:4px 0 0">' + esc(xs.join(' · ')) + '</p>' : '';
      })() + '</div>' +
      '<span class="estado ' + e + '">' + ESTADO_TXT[e] + '</span></div>' +
      (a.telefono ? '<a class="boton ancho boton-wa" href="' + esc(waA(a.telefono, mensajeAlumno(a))) + '" target="_blank" rel="noopener" style="margin-bottom:14px">' + ic('whatsapp') +
        (e === 'pendiente' ? 'Escribirle para ofrecerle un plan' : e === 'vencido' ? 'Escribirle para renovar' : 'Escribirle por WhatsApp') + '</a>' :
        (a.rol !== 'admin' ? '<p class="peq suave" style="margin:0 0 14px">Sin WhatsApp registrado: se le pedirá la próxima vez que entre.</p>' : ''));

    // Plan (solo alumnos)
    if (a.rol !== 'admin') h += '<form class="tarjeta" id="form-plan">' +
      '<label style="display:flex;align-items:center;gap:12px;min-height:44px;margin-bottom:10px;font-weight:700;cursor:pointer">' +
      '<input type="checkbox" id="p-activo" style="width:24px;min-height:24px;height:24px;accent-color:var(--acento)"' + (a.activo ? ' checked' : '') + '> Cuenta activa (pagó)</label>' +
      '<div class="campo"><label for="p-vence">Plan vence el</label>' +
      '<div style="display:flex;gap:8px"><input type="date" id="p-vence" value="' + esc(a.vence || '') + '" style="flex:1">' +
      '<button class="boton boton-borde boton-chico" type="button" data-accion="mas-mes" style="min-height:48px">+1 mes</button></div>' +
      '<span class="peq suave">Usa <strong>+1 mes</strong> al recibir el pago. <button class="boton-texto" type="button" data-accion="sin-fecha" style="min-height:32px;padding:0 4px;color:var(--acento)">Quitar fecha</button></span></div>' +
      '<div class="acciones"><button class="boton" type="submit">Guardar plan</button>' +
      '<button class="boton boton-borde" type="button" data-accion="previa">' + ic('play') + 'Ver como alumno</button></div></form>';

    if (a.rol === 'admin') h += '<p style="margin-top:10px"><button class="boton boton-borde boton-chico" type="button" data-accion="previa">' + ic('play') + 'Ver su rutina como alumno</button></p>';

    // Ficha física: estatura y mediciones del mes (arriba, para no tener que bajar)
    if (a.rol !== 'admin') {
      var md = P.meds || [], mesAct = hoy().slice(0, 7), hechoMes = md.some(function (m) { return m.fecha.slice(0, 7) === mesAct; });
      var ultM = md[md.length - 1], edF = edadDe(a.nacimiento);
      var dato = function (k, v) { return '<div class="ff-dato"><span>' + k + '</span><strong>' + v + '</strong></div>'; };
      h += '<section class="seccion ficha-fisica"><div class="ff-cab"><h3 style="margin:0">Ficha física</h3>' +
        '<span class="estado ' + (hechoMes ? 'activo' : 'pendiente') + '">' + (hechoMes ? 'Medido en ' : 'Falta medir ') + MESES[+mesAct.slice(5, 7) - 1] + '</span></div>' +
        '<div class="ff-datos">' +
        '<label class="ff-dato"><span>Estatura</span><span class="ff-est"><input id="p-estatura" type="number" inputmode="numeric" min="100" max="230" step="1" value="' + (a.estatura || '') + '" placeholder="—"> cm</span></label>' +
        dato('Edad', edF != null ? edF + ' años' : '—') + dato('Objetivo', a.objetivo && OBJETIVOS[a.objetivo] ? OBJETIVOS[a.objetivo] : '—') +
        dato('Peso', ultM && ultM.peso != null ? fmtNum(ultM.peso) + ' kg' : '—') + dato('Grasa', ultM && ultM.grasa != null ? fmtNum(ultM.grasa) + ' %' : '—') +
        dato('Cintura', ultM && ultM.cintura != null ? fmtNum(ultM.cintura) + ' cm' : '—') + dato('Brazo', ultM && ultM.brazo != null ? fmtNum(ultM.brazo) + ' cm' : '—') + '</div>';
      var cp = calorias(a, md, P.rutina);
      if (!cp.faltan) h += '<p class="peq suave" style="margin:8px 0 0">Calorías estimadas: mantener ~' + cp.tdee.toLocaleString('es-CL') + ' kcal/día · bajar ~' + cp.bajar.toLocaleString('es-CL') + ' kcal/día.</p>';
      h += P.medAbierta ? '<form id="form-med" class="form-ej" style="margin-top:12px"><h4 style="margin:0 0 8px">Medición de ' + MESES[+mesAct.slice(5, 7) - 1] + '</h4>' +
        '<div class="campo"><label for="m-fecha">Fecha</label><input id="m-fecha" type="date" required value="' + hoy() + '" max="' + hoy() + '"></div>' +
        '<div class="fila-2"><div class="campo"><label for="m-peso">Peso (kg)</label><input id="m-peso" type="number" inputmode="decimal" min="20" max="300" step="0.1"></div>' +
        '<div class="campo"><label for="m-grasa">Grasa (%)</label><input id="m-grasa" type="number" inputmode="decimal" min="3" max="70" step="0.1"></div>' +
        '<div class="campo"><label for="m-cintura">Cintura (cm)</label><input id="m-cintura" type="number" inputmode="decimal" min="40" max="200" step="0.5"></div>' +
        '<div class="campo"><label for="m-brazo">Brazo (cm)</label><input id="m-brazo" type="number" inputmode="decimal" min="15" max="70" step="0.5"></div></div>' +
        '<div class="acciones"><button class="boton" type="submit">Guardar medición</button><button class="boton boton-borde" type="button" data-accion="med-cerrar">Cancelar</button></div></form>' :
        '<div class="acciones" style="margin-top:12px"><button class="boton boton-chico" type="button" data-accion="med-nueva">+ Medición de ' + MESES[+mesAct.slice(5, 7) - 1] + '</button>' +
        (md.length ? '<button class="boton-texto" type="button" data-accion="med-historial" style="color:var(--acento)">' + (P.medHist ? 'Ocultar historial' : 'Ver historial (' + md.length + ')') + '</button>' : '') + '</div>';
      if (P.medHist && md.length) h += '<div class="tabla-med" role="table" style="margin-top:12px"><div class="tm-fila tm-cab" role="row"><span>Fecha</span><span>Peso</span><span>Cintura</span><span>Brazo</span><span>Grasa</span><span></span></div>' +
        md.slice().reverse().map(function (m) {
          return '<div class="tm-fila" role="row"><span>' + esc(fmtFecha(m.fecha)) + '</span><span>' + (m.peso != null ? fmtNum(m.peso) + ' kg' : '–') + '</span><span>' + (m.cintura != null ? fmtNum(m.cintura) + ' cm' : '–') +
            '</span><span>' + (m.brazo != null ? fmtNum(m.brazo) + ' cm' : '–') + '</span><span>' + (m.grasa != null ? fmtNum(m.grasa) + ' %' : '–') +
            '</span><button class="icono" type="button" data-med-borrar="' + m.id + '" aria-label="Borrar medición del ' + esc(fmtFecha(m.fecha)) + '">' + ic('borrar') + '</button></div>';
        }).join('') + '</div>';
      h += '</section>';
    }

    // Rutina (solo se arma si el alumno tiene fecha de mensualidad, aunque esté vencida)
    var sinPlan = a.rol !== 'admin' && !a.vence;
    if (sinPlan) {
      h += '<section class="seccion"><h3>Rutina</h3><div class="aviso-plan">' + ic('alerta') +
        '<div><strong>Primero ponle la mensualidad</strong><p>Para armar o cambiar su rutina, elige arriba la fecha en que vence su mensualidad (aunque ya esté vencida) y toca Guardar.</p>' +
        (P.rutina.length ? '<p>Ya tiene ' + P.rutina.length + (P.rutina.length === 1 ? ' día cargado' : ' días cargados') + '; los sigue viendo igual.</p>' : '') +
        '<button class="boton boton-chico" type="button" data-accion="ir-plan">Poner mensualidad</button></div></div>';
    } else {
      // Rutina
      h += '<section class="seccion"><h3>Rutina</h3>';
      if (!P.rutina.length) h += '<p class="suave">Todavía no tiene días. Agrega el primero o copia la rutina de otro alumno.</p>';
      P.rutina.forEach(function (d, i) {
        h += '<div class="dia-ed" data-dia-ed="' + d.id + '">';
        if (P.editDia === d.id) h += formDia(d);
        else h += '<div class="dia-ed-cab"><strong>' + esc(d.nombre) + (d.dia_semana ? ' <span class="suave peq">· ' + DIAS[d.dia_semana] + '</span>' : '') + '</strong>' +
          '<button class="icono" type="button" data-mover-dia="-1" data-id="' + d.id + '" aria-label="Subir día"' + (i === 0 ? ' disabled' : '') + '>' + ic('arriba') + '</button>' +
          '<button class="icono" type="button" data-mover-dia="1" data-id="' + d.id + '" aria-label="Bajar día"' + (i === P.rutina.length - 1 ? ' disabled' : '') + '>' + ic('abajo') + '</button>' +
          '<button class="icono" type="button" data-editar-dia="' + d.id + '" aria-label="Editar día">' + ic('editar') + '</button>' +
          '<button class="icono boton-peligro" type="button" data-borrar-dia="' + d.id + '" aria-label="Borrar día">' + ic('borrar') + '</button></div>';
        d.ejercicios.forEach(function (x, j) {
          if (P.editEj === x.id) { h += formEjercicio(x, d.id); return; }
          h += '<div class="ej-ed">' + (x.imagen ? miniatura(x.imagen, 'chica') : '') + '<span class="ej-info" data-editar-ej="' + x.id + '"><span class="ej-nombre" style="font-size:15px">' + (j + 1) + '. ' + esc(x.nombre) + '</span>' +
            '<span class="ej-meta">' + x.series + ' × ' + esc(x.reps) + ' · ' + descansoTxt(x.descanso_seg) + (x.video ? (videoEmbed(x.video) ? ' · con video' : ' · link de video no válido') : '') + (x.biblioteca_id ? ' · biblioteca' : '') + '</span></span>' +
            '<button class="icono" type="button" data-mover-ej="-1" data-id="' + x.id + '" aria-label="Subir ejercicio"' + (j === 0 ? ' disabled' : '') + '>' + ic('arriba') + '</button>' +
            '<button class="icono" type="button" data-mover-ej="1" data-id="' + x.id + '" aria-label="Bajar ejercicio"' + (j === d.ejercicios.length - 1 ? ' disabled' : '') + '>' + ic('abajo') + '</button>' +
            '<button class="icono" type="button" data-editar-ej="' + x.id + '" aria-label="Editar ejercicio">' + ic('editar') + '</button>' +
            '<button class="icono boton-peligro" type="button" data-borrar-ej="' + x.id + '" aria-label="Borrar ejercicio">' + ic('borrar') + '</button></div>';
        });
        if (P.editEj === 'nuevo-' + d.id) h += formEjercicio(null, d.id);
        else if (P.picker === d.id) h += pickerHtml(d.id);
        else h += '<div class="agregar-ej"><button class="boton boton-chico" type="button" data-picker="' + d.id + '">+ Desde la biblioteca</button>' +
          '<button class="boton-texto" type="button" data-nuevo-ej="' + d.id + '" style="color:var(--acento)">+ Escribir uno nuevo</button></div>';
        h += '</div>';
      });
      if (P.nuevoDia) h += '<div class="dia-ed">' + formDia(null) + '</div>';
      else h += '<button class="boton boton-borde ancho" type="button" data-accion="nuevo-dia">+ Agregar día</button>';

      var otros = P.alumnos.filter(function (o) { return o.id !== a.id && o.rol !== 'admin'; });
      if (otros.length) h += '<div class="campo" style="margin-top:18px"><label for="copiar-de">Copiar la rutina de otro alumno</label>' +
        '<div style="display:flex;gap:8px"><select id="copiar-de" style="flex:1"><option value="">Elegir alumno…</option>' +
        otros.map(function (o) { return '<option value="' + esc(o.id) + '">' + esc(o.nombre || o.email) + '</option>'; }).join('') +
        '</select><button class="boton boton-borde boton-chico" type="button" data-accion="copiar" style="min-height:48px">Copiar</button></div>' +
        '<span class="peq suave">Se agregan sus días al final; después puedes ajustarlos.</span></div>';
    }
    h += '</section>';

    // Avances en fotos (todas: también las que el alumno no quiso mostrar en la página)
    if (a.rol !== 'admin') {
      var fa = P.fotosAl || [];
      h += '<section class="seccion"><h3>Avances en fotos</h3>';
      if (!fa.length) h += '<p class="suave">Todavía no sube fotos. Al terminar su rutina la página le invita a sacarse una.</p>';
      else h += '<p class="peq suave" style="margin:-4px 0 10px">Las más nuevas primero. Toca una para verla en grande.</p><div class="avances">' + fa.map(function (f) {
        return '<a href="' + esc(f.url) + '" target="_blank" rel="noopener"><img src="' + esc(f.url) + '" alt="Foto del ' + esc(fmtFecha(f.fecha)) + '" loading="lazy">' +
          '<span>' + esc(fmtFecha(f.fecha)) + (f.estado === 'aprobada' ? ' · en el inicio' : '') + '</span></a>';
      }).join('') + '</div>';
      h += '</section>';
    }

    // Clave: el profe le pone una nueva sin ver la anterior
    if (!(S.perfil && S.perfil.id === a.id)) {
      h += '<section class="seccion"><h3>Clave de acceso</h3>' + (P.claveAbierta ?
        '<form id="form-clave-alumno"><p class="peq suave" style="margin:-4px 0 10px">Escribe la clave nueva que quieras darle (por ejemplo 123456) y avísale por WhatsApp. No se puede ver la clave anterior.</p>' +
        '<div class="campo"><label for="pa-1">Clave nueva</label><input id="pa-1" type="text" minlength="6" maxlength="72" required autocomplete="off"></div>' +
        '<div class="campo"><label for="pa-2">Confirmar clave nueva</label><input id="pa-2" type="text" minlength="6" maxlength="72" required autocomplete="off"></div>' +
        '<div class="acciones"><button class="boton" type="submit">Cambiar clave</button><button class="boton boton-borde" type="button" data-accion="clave-alumno">Cancelar</button></div></form>' :
        '<p class="peq suave" style="margin:-4px 0 10px">Si se le olvidó, puedes ponerle una nueva.</p><button class="boton boton-borde boton-chico" type="button" data-accion="clave-alumno">Cambiar su clave</button>') + '</section>';
    }

    // Registros
    h += '<section class="seccion"><h3>Lo que anotó (30 días)</h3>';
    if (!P.regs.length) h += '<p class="suave">Aún no anota series.</p>';
    else {
      var nombres = {};
      P.rutina.forEach(function (d) { d.ejercicios.forEach(function (x) { nombres[x.id] = x.nombre; }); });
      var porFecha = {};
      P.regs.forEach(function (r) { (porFecha[r.fecha] = porFecha[r.fecha] || {}); (porFecha[r.fecha][r.ejercicio_id] = porFecha[r.fecha][r.ejercicio_id] || []).push(r); });
      Object.keys(porFecha).sort().reverse().forEach(function (f) {
        h += '<div class="registros-dia tarjeta" style="padding:14px 16px"><h4>' + esc(DIAS[((new Date(f + 'T12:00:00').getDay() + 6) % 7) + 1]) + ' ' + esc(fmtFecha(f)) + '</h4>';
        Object.keys(porFecha[f]).forEach(function (ej) {
          var rs = porFecha[f][ej].sort(function (x, y) { return x.serie - y.serie; });
          h += '<p><strong>' + esc(nombres[ej] || 'Ejercicio borrado') + ':</strong> <span class="suave">' + rs.map(function (r) { return fmtKg(r.kg) + '×' + (r.reps == null ? '–' : r.reps); }).join(' · ') + '</span></p>';
        });
        h += '</div>';
      });
    }
    h += '</section>';
    app.innerHTML = h;
    if (P.picker) pintarBib('pk');
    window.scrollTo(0, y);
  }

  function formDia(d) {
    return '<form class="form-ej" data-form-dia="' + (d ? d.id : 'nuevo') + '">' +
      '<div class="campo"><label for="d-nombre">Nombre del día</label><input id="d-nombre" required maxlength="40" placeholder="Pierna" value="' + esc(d ? d.nombre : '') + '"></div>' +
      '<div class="campo"><label for="d-semana">¿Qué día de la semana? (opcional)</label><select id="d-semana"><option value="">Sin día fijo</option>' +
      DIAS.slice(1).map(function (n, i) { return '<option value="' + (i + 1) + '"' + (d && d.dia_semana === i + 1 ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select>' +
      '<span class="peq suave">Si lo pones, al alumno se le abre solo ese día cuando corresponde.</span></div>' +
      '<div class="acciones"><button class="boton" type="submit">Guardar día</button><button class="boton boton-borde" type="button" data-accion="cancelar">Cancelar</button></div></form>';
  }

  var DESCANSOS = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];
  function selectDescanso(id, valor) {
    var opciones = DESCANSOS.indexOf(valor) < 0 ? DESCANSOS.concat([valor]).sort(function (a, b) { return a - b; }) : DESCANSOS;
    return '<select id="' + id + '">' + opciones.map(function (s) {
      return '<option value="' + s + '"' + (s === valor ? ' selected' : '') + '>' + (s ? descansoTxt(s) : 'Ninguno') + '</option>';
    }).join('') + '</select>';
  }
  function camposSeries(pref, x) {
    return '<div class="fila-3"><div class="campo"><label for="' + pref + '-series">Series</label><input id="' + pref + '-series" type="number" inputmode="numeric" min="1" max="20" required value="' + x.series + '"></div>' +
      '<div class="campo"><label for="' + pref + '-reps">Reps</label><input id="' + pref + '-reps" required maxlength="20" placeholder="10-12" value="' + esc(x.reps) + '"></div>' +
      '<div class="campo"><label for="' + pref + '-desc">Descanso</label>' + selectDescanso(pref + '-desc', x.descanso_seg) + '</div></div>';
  }
  function camposVideo(pref, x) {
    return '<div class="campo"><label for="' + pref + '-video">Link del video (Google Drive o YouTube)</label><input id="' + pref + '-video" type="url" inputmode="url" placeholder="https://drive.google.com/file/d/…" value="' + esc(x.video || '') + '">' +
      '<span class="peq suave">En Drive: Compartir → "Cualquier persona con el enlace" → Copiar enlace.</span>' +
      '<p class="peq oculto" id="' + pref + '-video-error" style="color:var(--error);margin:4px 0 0"></p></div>' +
      '<div class="campo"><label for="' + pref + '-formato">Formato del video</label><select id="' + pref + '-formato">' +
      '<option value="vertical"' + (x.video_formato !== 'horizontal' ? ' selected' : '') + '>Vertical (celular parado)</option>' +
      '<option value="horizontal"' + (x.video_formato === 'horizontal' ? ' selected' : '') + '>Horizontal (celular acostado)</option></select>' +
      '<div><button class="boton-texto" type="button" data-accion="probar-video" data-pref="' + pref + '" style="padding-left:0;color:var(--acento)">' + ic('play') + ' Probar video</button></div><div id="' + pref + '-video-prev"></div></div>';
  }

  function formEjercicio(x, diaId) {
    // Vinculado a la biblioteca: solo se ajustan series, reps, descanso y una nota extra
    if (x && x.biblioteca_id) {
      return '<form class="form-ej" data-form-ej="' + x.id + '" data-dia="' + diaId + '" data-vinculado="1">' +
        '<p style="margin:0 0 4px;font-weight:700;font-size:17px">' + esc(x.nombre) + '</p>' +
        '<p class="peq suave" style="margin:0 0 14px">' + (x.nivel ? '<span class="estado ' + NIVEL_CLASE[x.nivel] + '">' + NIVELES[x.nivel] + '</span> ' : '') +
        'De la biblioteca: el nombre, el video y las indicaciones se cambian en la pestaña Biblioteca y se actualizan solos aquí.</p>' +
        camposSeries('e', x) +
        '<div class="campo"><label for="e-notas">Nota extra para este alumno (opcional)</label><textarea id="e-notas" maxlength="500" placeholder="Usa 2 kg menos que la semana pasada">' + esc(x.notas || '') + '</textarea></div>' +
        '<div class="acciones"><button class="boton" type="submit">Guardar</button><button class="boton boton-borde" type="button" data-accion="cancelar">Cancelar</button></div></form>';
    }
    x = x || { nombre: '', series: 3, reps: '10', descanso_seg: 60, video: '', video_formato: 'vertical', notas: '' };
    return '<form class="form-ej" data-form-ej="' + (x.id || 'nuevo') + '" data-dia="' + diaId + '">' +
      '<div class="campo"><label for="e-nombre">Ejercicio</label><input id="e-nombre" required maxlength="80" placeholder="Sentadilla con barra" value="' + esc(x.nombre) + '"></div>' +
      camposSeries('e', x) + campoImagen('e', x.imagen, 'Se ve al lado del nombre del ejercicio.') + camposVideo('e', x) +
      '<div class="campo"><label for="e-notas">Indicaciones (opcional)</label><textarea id="e-notas" maxlength="500" placeholder="Baja lento, 3 segundos">' + esc(x.notas || '') + '</textarea></div>' +
      '<div class="acciones"><button class="boton" type="submit">Guardar ejercicio</button><button class="boton boton-borde" type="button" data-accion="cancelar">Cancelar</button></div></form>';
  }

  function validarVideo(pref) {
    pref = pref || 'e';
    var v = document.getElementById(pref + '-video').value.trim();
    var err = document.getElementById(pref + '-video-error');
    var malo = v && !videoEmbed(v);
    err.textContent = malo ? 'No reconozco ese link. Copia el enlace de compartir de Drive (o de YouTube).' : '';
    err.classList.toggle('oculto', !malo);
    return !malo;
  }

  // =====================================================================
  //  Panel del profe: biblioteca de ejercicios
  // =====================================================================
  var BIB = { items: null, grupos: [], editGrupo: null, gruposAbierto: false, edit: null, f: { bib: { q: '', nivel: '', grupo: '' }, pk: { q: '', nivel: '', grupo: '' } } };
  async function cargarBib(forzar) {
    if (!BIB.items || forzar) {
      var r = await Promise.all([api.biblioteca(), api.grupos().catch(function () { return null; })]);
      BIB.items = r[0];
      if (r[1] && r[1].length) { BIB.grupos = r[1]; GRUPOS = r[1].map(function (g) { return g.nombre; }); }
      ['bib', 'pk'].forEach(function (k) { if (BIB.f[k].grupo && GRUPOS.indexOf(BIB.f[k].grupo) < 0) BIB.f[k].grupo = ''; });
    }
    return BIB.items;
  }

  function filtrosBibHtml(pref) {
    var f = BIB.f[pref];
    return '<div class="campo" style="margin-bottom:10px"><label for="' + pref + '-q" class="oculto">Buscar ejercicio</label>' +
      '<input id="' + pref + '-q" type="search" placeholder="Buscar ejercicio" value="' + esc(f.q) + '"></div>' +
      '<div class="filtros" role="group" aria-label="Filtrar por nivel" style="margin-bottom:10px">' +
      [['', 'Todos'], ['facil', 'Fácil'], ['intermedio', 'Intermedio'], ['dificil', 'Difícil']].map(function (n) {
        return '<button class="chip" type="button" data-fnivel="' + n[0] + '" data-fpref="' + pref + '" aria-pressed="' + (f.nivel === n[0]) + '">' + n[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="campo"><label for="' + pref + '-grupo" class="oculto">Grupo muscular</label><select id="' + pref + '-grupo">' +
      '<option value="">Todos los músculos</option>' + GRUPOS.map(function (g) { return '<option' + (f.grupo === g ? ' selected' : '') + '>' + g + '</option>'; }).join('') +
      '</select></div>';
  }

  function filtrarBib(pref) {
    var f = BIB.f[pref], q = sinTildes(f.q);
    return (BIB.items || []).filter(function (b) {
      if (f.nivel && b.nivel !== f.nivel) return false;
      if (f.grupo && b.grupo !== f.grupo) return false;
      return !q || sinTildes(b.nombre + ' ' + b.grupo).indexOf(q) >= 0;
    });
  }

  // Foto o GIF del ejercicio (o un recuadro vacío si aún no tiene)
  function miniatura(src, clase) {
    return '<span class="mini' + (clase ? ' ' + clase : '') + (src ? '' : ' vacia') + '" aria-hidden="true">' +
      (src ? '<img src="' + esc(src) + '" alt="" loading="lazy">' : ic('foto')) + '</span>';
  }
  function metaBib(b) {
    return '<span class="estado ' + NIVEL_CLASE[b.nivel] + '">' + NIVELES[b.nivel] + '</span> ' + esc(b.grupo) + ' · ' + b.series + ' × ' + esc(b.reps) +
      (b.video ? (videoEmbed(b.video) ? ' · con video' : ' · link no válido') : ' · sin video');
  }

  function pintarBib(pref) {
    var ul = document.getElementById(pref + '-lista');
    if (!ul) return;
    if (!BIB.items) { ul.innerHTML = '<li class="suave" style="padding:14px 4px">Cargando biblioteca…</li>'; return; }
    var items = filtrarBib(pref);
    var cuenta = document.getElementById(pref + '-cuenta');
    if (cuenta) cuenta.textContent = items.length + (items.length === 1 ? ' ejercicio' : ' ejercicios');
    if (!items.length) { ul.innerHTML = '<li class="suave" style="padding:14px 4px">No hay ejercicios con ese filtro.</li>'; return; }
    ul.innerHTML = items.map(function (b) {
      if (pref === 'pk') {
        return '<li><button class="alumno-fila" type="button" data-pick="' + b.id + '">' + miniatura(b.imagen) +
          '<span class="ej-info"><span class="ej-nombre" style="font-size:15px">' + esc(b.nombre) + '</span><span class="ej-meta">' + metaBib(b) + '</span></span>' +
          '<span style="color:var(--acento);font-weight:700;font-size:24px;padding:0 6px" aria-hidden="true">+</span></button></li>';
      }
      if (BIB.edit === b.id) return '<li>' + formBib(b) + '</li>';
      return '<li><button class="alumno-fila" type="button" data-bib-editar="' + b.id + '">' + miniatura(b.imagen) +
        '<span class="ej-info"><span class="ej-nombre" style="font-size:15px">' + esc(b.nombre) + '</span><span class="ej-meta">' + metaBib(b) + '</span></span>' +
        '<span class="ej-flecha">' + ic('editar') + '</span></button></li>';
    }).join('');
  }

  function pickerHtml(diaId) {
    return '<div class="picker"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">' +
      '<strong>Agregar desde la biblioteca</strong><button class="boton boton-chico" type="button" data-accion="cerrar-picker">Listo</button></div>' +
      filtrosBibHtml('pk') + '<p class="peq suave" id="pk-cuenta" style="margin:0 0 4px"></p>' +
      '<ul class="lista" id="pk-lista"></ul>' +
      '<p class="peq suave" style="margin:10px 0 0">Toca un ejercicio para sumarlo a este día. Puedes agregar varios seguidos.</p></div>';
  }

  async function abrirBiblioteca() {
    S.profe.vista = 'biblioteca';
    botonMiRutina();
    renderBiblioteca();
    try { await cargarBib(true); } catch (e) { aviso(errorTxt(e)); }
    pintarBib('bib');
    pintarGrupos();
  }

  function renderBiblioteca() {
    mostrarCabecera(true);
    app.innerHTML = cabeceraPanel('biblioteca') +
      '<p class="suave" style="margin:0 0 14px">Tus ejercicios guardados una sola vez. Al armar una rutina los "llamas" desde aquí con su video e indicaciones.</p>' +
      (BIB.edit === 'nuevo' ? formBib(null) : '<button class="boton ancho" type="button" data-accion="bib-nuevo" style="margin-bottom:12px">+ Nuevo ejercicio</button>') +
      '<details class="sec-ed" id="grupos-ed"' + (BIB.gruposAbierto ? ' open' : '') + ' style="margin-bottom:16px"><summary style="font-size:18px">Editar grupos musculares' +
      '<span class="ej-flecha">' + ic('abajo') + '</span></summary><div class="sec-cuerpo" id="grupos-cuerpo"></div></details>' +
      filtrosBibHtml('bib') + '<p class="peq suave" id="bib-cuenta" style="margin:0 0 4px"></p>' +
      '<ul class="lista" id="bib-lista"></ul>';
    pintarBib('bib');
    pintarGrupos();
  }

  function pintarGrupos() {
    var cont = document.getElementById('grupos-cuerpo');
    if (!cont) return;
    var cuenta = function (n) { return (BIB.items || []).filter(function (b) { return b.grupo === n; }).length; };
    if (!BIB.grupos.length) { cont.innerHTML = '<p class="suave peq" style="margin:0">Cargando grupos…</p>'; return; }
    var gs = BIB.grupos;
    cont.innerHTML = '<p class="peq suave" style="margin:0 0 10px">Para juntar dos grupos (por ejemplo Glúteo dentro de Pierna), toca el lápiz del que sobra y elige "Unir con".</p>' +
      '<ul class="lista">' + gs.map(function (g, i) {
        var n = cuenta(g.nombre);
        if (BIB.editGrupo === g.id) {
          return '<li><form class="form-ej" data-form-grupo="' + g.id + '" style="padding:12px 0">' +
            '<div class="campo"><label for="g-nombre">Nombre del grupo</label><input id="g-nombre" required maxlength="40" value="' + esc(g.nombre) + '"></div>' +
            '<div class="campo"><label for="g-unir">O unirlo con otro grupo</label><select id="g-unir"><option value="">No unir</option>' +
            gs.filter(function (o) { return o.id !== g.id; }).map(function (o) { return '<option>' + esc(o.nombre) + '</option>'; }).join('') + '</select>' +
            '<span class="peq suave">Sus ' + n + ' ejercicios pasan a ese grupo y "' + esc(g.nombre) + '" desaparece.</span></div>' +
            '<div class="acciones"><button class="boton boton-chico" type="submit">Guardar</button><button class="boton boton-borde boton-chico" type="button" data-accion="grupo-cancelar">Cancelar</button>' +
            (n === 0 ? '<button class="boton-texto boton-peligro" type="button" data-grupo-borrar="' + g.id + '">Borrar</button>' : '') + '</div></form></li>';
        }
        return '<li style="display:flex;align-items:center;gap:4px;padding:6px 0">' +
          '<span class="ej-info"><span class="ej-nombre" style="font-size:15px">' + esc(g.nombre) + '</span><span class="ej-meta">' + n + (n === 1 ? ' ejercicio' : ' ejercicios') + '</span></span>' +
          '<button class="icono" type="button" data-grupo-mover="-1" data-id="' + g.id + '" aria-label="Subir"' + (i === 0 ? ' disabled' : '') + '>' + ic('arriba') + '</button>' +
          '<button class="icono" type="button" data-grupo-mover="1" data-id="' + g.id + '" aria-label="Bajar"' + (i === gs.length - 1 ? ' disabled' : '') + '>' + ic('abajo') + '</button>' +
          '<button class="icono" type="button" data-grupo-editar="' + g.id + '" aria-label="Editar ' + esc(g.nombre) + '">' + ic('editar') + '</button></li>';
      }).join('') + '</ul>' +
      '<form data-form-grupo-nuevo="1" style="display:flex;gap:8px;margin-top:12px"><label for="g-nuevo" class="oculto">Nuevo grupo</label>' +
      '<input id="g-nuevo" maxlength="40" placeholder="Nuevo grupo (ej: Antebrazo)" style="flex:1"><button class="boton boton-borde boton-chico" type="submit" style="min-height:48px">Agregar</button></form>';
  }

  async function recargarGrupos(txt) {
    BIB.editGrupo = null;
    await cargarBib(true);
    renderBiblioteca();
    if (txt) aviso(txt);
  }

  function formBib(b) {
    var x = b || { nombre: '', nivel: 'intermedio', grupo: 'Pierna', series: 3, reps: '10', descanso_seg: 60, video: '', video_formato: 'vertical', notas: '' };
    var grupos = GRUPOS.indexOf(x.grupo) < 0 ? GRUPOS.concat([x.grupo]) : GRUPOS;
    return '<form class="form-ej" data-form-bib="' + (b ? b.id : 'nuevo') + '" style="margin-bottom:12px;border:1px solid var(--borde)">' +
      '<p style="margin:0 0 12px;font-weight:700">' + (b ? 'Editar ejercicio' : 'Nuevo ejercicio') + '</p>' +
      '<div class="campo"><label for="b-nombre">Nombre</label><input id="b-nombre" required maxlength="80" placeholder="Sentadilla búlgara" value="' + esc(x.nombre) + '"></div>' +
      '<div class="fila"><div class="campo"><label for="b-nivel">Nivel</label><select id="b-nivel">' +
      Object.keys(NIVELES).map(function (k) { return '<option value="' + k + '"' + (x.nivel === k ? ' selected' : '') + '>' + NIVELES[k] + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><label for="b-grupo">Músculo</label><select id="b-grupo">' +
      grupos.map(function (g) { return '<option' + (x.grupo === g ? ' selected' : '') + '>' + esc(g) + '</option>'; }).join('') + '</select></div></div>' +
      '<p class="peq suave" style="margin:-4px 0 8px">Series, reps y descanso sugeridos (se pueden ajustar en cada rutina):</p>' +
      camposSeries('b', x) +
      campoImagen('b', x.imagen, 'Se ve en la biblioteca y al lado del ejercicio en la rutina. Un GIF se mueve solo.') +
      camposVideo('b', x) +
      '<div class="campo"><label for="b-notas">Indicaciones de técnica (opcional)</label><textarea id="b-notas" maxlength="500" placeholder="Espalda recta, baja en 3 segundos">' + esc(x.notas || '') + '</textarea></div>' +
      '<div class="acciones"><button class="boton" type="submit">Guardar</button><button class="boton boton-borde" type="button" data-accion="bib-cancelar">Cancelar</button>' +
      (b ? '<button class="boton-texto boton-peligro" type="button" data-bib-borrar="' + b.id + '">Borrar</button>' : '') + '</div></form>';
  }

  // Borrar pide un segundo toque (sin ventanas emergentes, funciona en todos los teléfonos)
  function confirmar(btn, texto) {
    if (btn.dataset.seguro) return true;
    btn.dataset.seguro = '1';
    btn.style.background = 'var(--error)'; btn.style.color = 'var(--fondo)';
    aviso(texto || 'Toca de nuevo para borrar');
    setTimeout(function () { if (btn.isConnected) { delete btn.dataset.seguro; btn.style.background = ''; btn.style.color = ''; } }, 3000);
    return false;
  }

  async function guardarYRecargar(promesa, txt) {
    try {
      await promesa;
      S.profe.editEj = null; S.profe.editDia = null; S.profe.nuevoDia = false;
      await cargarAlumnoProfe();
      if (txt) aviso(txt);
    } catch (e) { aviso(errorTxt(e)); }
  }

  async function mover(lista, id, dir, guardarFn) {
    var i = lista.findIndex(function (x) { return x.id === id; });
    var j = i + dir;
    if (i < 0 || j < 0 || j >= lista.length) return;
    var orden = lista.map(function (x) { return x.id; });
    orden.splice(j, 0, orden.splice(i, 1)[0]);
    var cambios = [];
    orden.forEach(function (oid, k) {
      var x = lista.find(function (y) { return y.id === oid; });
      if (x.orden !== k) cambios.push(guardarFn({ id: oid, orden: k }));
    });
    await guardarYRecargar(Promise.all(cambios));
  }

  async function copiarRutina(deId) {
    var P = S.profe;
    var origen = await api.rutina(deId);
    if (!origen.length) { aviso('Ese alumno no tiene rutina.'); return; }
    var base = P.rutina.length;
    for (var i = 0; i < origen.length; i++) {
      var d = origen[i];
      var nd = await api.guardarDia({ alumno_id: P.sel.id, nombre: d.nombre, dia_semana: d.dia_semana, orden: base + i });
      for (var k = 0; k < d.ejercicios.length; k++) {
        var x = d.ejercicios[k];
        await api.guardarEjercicio({ dia_id: nd.id, nombre: x.nombre, series: x.series, reps: x.reps, descanso_seg: x.descanso_seg, video: x.video, video_formato: x.video_formato || 'vertical', notas: x.notas, biblioteca_id: x.biblioteca_id || null, orden: k });
      }
    }
  }


  // =====================================================================
  //  Panel del profe: editar la página de inicio
  // =====================================================================
  var BASE = '../';   // las fotos antiguas están en la raíz del sitio
  function urlFoto(p) { return !p ? '' : /^(https?:|blob:|data:)/.test(p) ? p : BASE + String(p).replace(/^\//, ''); }

  var SECCIONES = [
    { id: 'portada', titulo: 'Portada', campos: [
      { r: 'portada.etiqueta', t: 'str', l: 'Texto pequeño sobre el título' },
      { r: 'portada.titulo', t: 'str', l: 'Título principal' },
      { r: 'portada.descripcion', t: 'txt', l: 'Descripción' },
      { r: 'portada.boton', t: 'str', l: 'Texto del botón' },
      { r: 'portada.fotos', t: 'lista', l: 'Fotos del carrusel (van cambiando solas)', item: 'Foto', nuevo: { foto: '', texto: '' }, campos: [
        { k: 'foto', t: 'img', l: 'Foto' }, { k: 'texto', t: 'str', l: 'Texto sobre la foto (opcional)' }] },
      { r: 'portada.foto_lateral', t: 'img', l: 'Foto pequeña al lado del carrusel' },
      { r: 'portada.texto_lateral', t: 'str', l: 'Texto de la foto pequeña' }] },
    { id: 'sobre', titulo: 'Sobre mí', campos: [
      { r: 'sobre_mi.etiqueta', t: 'str', l: 'Texto pequeño sobre el título' },
      { r: 'sobre_mi.titulo', t: 'str', l: 'Título' },
      { r: 'sobre_mi.texto', t: 'txt', l: 'Biografía', filas: 7 },
      { r: 'sobre_mi.frase', t: 'str', l: 'Frase destacada' },
      { r: 'sobre_mi.fotos', t: 'lista', l: 'Fotos (van cambiando solas)', item: 'Foto', nuevo: { foto: '', texto: '', credito: '' }, campos: [
        { k: 'foto', t: 'img', l: 'Foto' }, { k: 'texto', t: 'str', l: 'Texto sobre la foto (opcional)' }, { k: 'credito', t: 'str', l: 'Crédito del fotógrafo (opcional)' }] },
      { r: 'sobre_mi.logros', t: 'lista', l: 'Logros', item: 'Logro', nuevo: { titulo: '', detalle: '' }, campos: [
        { k: 'titulo', t: 'str', l: 'Logro', ph: 'Mister Arica 2024' }, { k: 'detalle', t: 'str', l: 'Detalle', ph: '1er lugar overall' }] }] },
    { id: 'planes', titulo: 'Planes y precios', campos: [
      { r: 'planes_titulo', t: 'str', l: 'Título de la sección' },
      { r: 'planes_subtitulo', t: 'str', l: 'Subtítulo' },
      { r: 'planes', t: 'lista', l: 'Planes', item: 'Plan', nuevo: { nombre: '', foto: '', descripcion: '', precios: [{ detalle: '', precio: '' }] }, campos: [
        { k: 'nombre', t: 'str', l: 'Nombre del plan' },
        { k: 'foto', t: 'img', l: 'Foto del plan' },
        { k: 'descripcion', t: 'txt', l: 'Descripción' },
        { k: 'precios', t: 'lista', l: 'Precios', item: 'Precio', nuevo: { detalle: '', precio: '' }, compacta: true, campos: [
          { k: 'detalle', t: 'str', l: 'Detalle', ph: 'Sesión única' }, { k: 'precio', t: 'str', l: 'Precio', ph: '$10.000' }] }] }] },
    { id: 'pasos', titulo: 'Cómo partir (pasos)', campos: [
      { r: 'pasos', t: 'lista', l: 'Pasos', item: 'Paso', nuevo: { titulo: '', texto: '' }, campos: [
        { k: 'titulo', t: 'str', l: 'Título del paso' }, { k: 'texto', t: 'str', l: 'Texto' }] }] },
    { id: 'contacto', titulo: 'Contacto', campos: [
      { r: 'contacto.titulo', t: 'str', l: 'Título' },
      { r: 'contacto.gimnasio', t: 'str', l: 'Nombre del gimnasio' },
      { r: 'contacto.direccion', t: 'str', l: 'Dirección' },
      { r: 'contacto.whatsapp', t: 'tel', l: 'WhatsApp (con 569 adelante, sin + ni espacios)', ph: '56912345678' },
      { r: 'contacto.instagram', t: 'str', l: 'Usuario de Instagram (sin @)' }] }
  ];
  // Registro de listas por patrón de ruta (planes.*.precios) para saber qué agregar
  var LISTAS = {};
  (function registrar(campos, base) {
    campos.forEach(function (c) {
      var r = c.r || (base + '.*.' + c.k);
      if (c.t === 'lista') { LISTAS[r] = c; registrar(c.campos, r); }
    });
  })([].concat.apply([], SECCIONES.map(function (x) { return x.campos; })), '');
  function patron(ruta) { return ruta.split('.').map(function (p) { return /^\d+$/.test(p) ? '*' : p; }).join('.'); }

  function leer(obj, ruta) { return ruta.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, obj); }
  function escribir(obj, ruta, v) {
    var ps = ruta.split('.'), o = obj;
    for (var i = 0; i < ps.length - 1; i++) {
      if (o[ps[i]] == null) o[ps[i]] = /^\d+$/.test(ps[i + 1]) ? [] : {};
      o = o[ps[i]];
    }
    o[ps[ps.length - 1]] = v;
  }

  var PG = { datos: null, original: '', abiertas: { portada: true }, subiendo: 0 };
  function hayCambios() { return PG.datos && JSON.stringify(PG.datos) !== PG.original; }
  window.addEventListener('beforeunload', function (e) { if (hayCambios()) { e.preventDefault(); e.returnValue = ''; } });

  async function abrirPagina() {
    S.profe.vista = 'pagina';
    if (!PG.datos) {
      app.innerHTML = cabeceraPanel('pagina') + '<p class="suave" style="margin-top:20px">Cargando tu página…</p>';
      try {
        var p = await api.pagina();
        var c = p && p.contenido;
        if (!c) c = await fetch('../contenido.json', { cache: 'no-cache' }).then(function (r) { return r.json(); });
        PG.datos = c; PG.original = JSON.stringify(c);
      } catch (e) {
        app.innerHTML = cabeceraPanel('pagina') + '<p class="msg error" style="margin-top:20px">' + esc(errorTxt(e)) + '</p>';
        return;
      }
    }
    renderPagina();
  }

  function campoHtml(c, ruta) {
    var v = leer(PG.datos, ruta);
    var id = 'pg-' + ruta.replace(/\./g, '-');
    if (c.t === 'lista') return listaHtml(c, ruta, v || []);
    if (c.t === 'img') {
      return '<div class="campo"><span class="lab">' + esc(c.l) + '</span><div class="foto-ed">' +
        (v ? '<img src="' + esc(urlFoto(v)) + '" alt="">' : '<div class="foto-vacia">Sin foto</div>') +
        '<div class="foto-acc"><label class="boton boton-borde boton-chico">' + (v ? 'Cambiar foto' : 'Subir foto') +
        '<input type="file" accept="image/*" class="oculto" data-foto="' + esc(ruta) + '"></label>' +
        (v ? '<button class="boton-texto boton-peligro" type="button" data-quitar-foto="' + esc(ruta) + '">Quitar</button>' : '') +
        '</div></div></div>';
    }
    var attrs = ' id="' + id + '" data-ruta="' + esc(ruta) + '"' + (c.ph ? ' placeholder="' + esc(c.ph) + '"' : '');
    var control = c.t === 'txt' ?
      '<textarea' + attrs + ' rows="' + (c.filas || 4) + '">' + esc(v || '') + '</textarea>' :
      '<input' + attrs + (c.t === 'tel' ? ' inputmode="numeric"' : '') + ' value="' + esc(v || '') + '">';
    return '<div class="campo"><label for="' + id + '">' + esc(c.l) + '</label>' + control + '</div>';
  }

  function listaHtml(c, ruta, items) {
    var h = '<div class="lista-ed' + (c.compacta ? ' compacta' : '') + '"><p class="lista-tit">' + esc(c.l) + '</p>';
    items.forEach(function (it, i) {
      var r = ruta + '.' + i;
      h += '<div class="item-ed"><div class="item-cab"><strong>' + esc(c.item) + ' ' + (i + 1) + '</strong>' +
        '<button class="icono" type="button" data-lista-mover="-1" data-ruta="' + esc(ruta) + '" data-i="' + i + '" aria-label="Subir"' + (i === 0 ? ' disabled' : '') + '>' + ic('arriba') + '</button>' +
        '<button class="icono" type="button" data-lista-mover="1" data-ruta="' + esc(ruta) + '" data-i="' + i + '" aria-label="Bajar"' + (i === items.length - 1 ? ' disabled' : '') + '>' + ic('abajo') + '</button>' +
        '<button class="icono boton-peligro" type="button" data-lista-borrar="' + esc(ruta) + '" data-i="' + i + '" aria-label="Borrar ' + esc(c.item.toLowerCase()) + ' ' + (i + 1) + '">' + ic('borrar') + '</button></div>' +
        '<div class="' + (c.compacta ? 'fila' : '') + '">' + c.campos.map(function (sub) { return campoHtml(sub, r + '.' + sub.k); }).join('') + '</div></div>';
    });
    return h + '<button class="boton-texto" type="button" data-lista-agregar="' + esc(ruta) + '" style="color:var(--acento);padding-left:0">+ Agregar ' + esc(c.item.toLowerCase()) + '</button></div>';
  }

  function renderPagina() {
    var y = window.scrollY;
    var h = cabeceraPanel('pagina') +
      '<p class="suave" style="margin:14px 0 4px">Cambia textos, precios y fotos de tu página. Se publican al tocar <strong>Guardar cambios</strong>.</p>' +
      '<p style="margin:0 0 16px"><a href="../" target="_blank" rel="noopener">Ver mi página</a></p>';
    SECCIONES.forEach(function (sec) {
      h += '<details class="sec-ed" data-sec="' + sec.id + '"' + (PG.abiertas[sec.id] ? ' open' : '') + '><summary>' + esc(sec.titulo) +
        '<span class="ej-flecha">' + ic('abajo') + '</span></summary><div class="sec-cuerpo">' +
        sec.campos.map(function (c) { return campoHtml(c, c.r); }).join('') + '</div></details>';
    });
    h += '<div id="barra-guardar" class="timer' + (hayCambios() ? '' : ' oculto') + '"><div class="timer-in">' +
      '<span style="flex:1;font-weight:700">' + (PG.subiendo ? 'Subiendo foto…' : 'Cambios sin guardar') + '</span>' +
      '<button class="boton boton-borde boton-chico" type="button" data-accion="descartar-pagina">Descartar</button>' +
      '<button class="boton boton-chico" type="button" data-accion="guardar-pagina"' + (PG.subiendo ? ' disabled' : '') + '>Guardar cambios</button></div></div>';
    app.innerHTML = h;
    window.scrollTo(0, y);
  }

  function marcarCambios() {
    var b = document.getElementById('barra-guardar');
    if (!b) return;
    b.classList.toggle('oculto', !hayCambios() && !PG.subiendo);
    b.querySelector('span').textContent = PG.subiendo ? 'Subiendo foto…' : 'Cambios sin guardar';
    b.querySelector('[data-accion="guardar-pagina"]').disabled = !!PG.subiendo;
  }

  // Achica la foto en el teléfono antes de subirla (máx. 1600 px, JPG)
  function achicarFoto(file, maxLado) {
    return new Promise(function (ok, mal) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var max = maxLado || 1600, w = img.naturalWidth, h = img.naturalHeight, f = Math.min(1, max / Math.max(w, h));
        var cv = document.createElement('canvas'); cv.width = Math.round(w * f); cv.height = Math.round(h * f);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        cv.toBlob(function (b) { b ? ok(b) : mal(new Error('No se pudo preparar la foto.')); }, 'image/jpeg', 0.85);
      };
      img.onerror = function () { URL.revokeObjectURL(url); mal(new Error('Ese archivo no parece una foto. Usa JPG o PNG.')); };
      img.src = url;
    });
  }

  // ---------- Campo "Foto o GIF" con buscador de dibujos (biblioteca: pref 'b'; ejercicio escrito a mano: pref 'e') ----------
  var DIB_BASE = '../ejercicios/', DIB_GUARDAR = '/ejercicios/', DIB_INDICE = null;
  function campoImagen(pref, img, ayuda) {
    return '<div class="campo"><span class="etiqueta">Foto o dibujo (opcional)</span><div class="foto-bib" data-img-pref="' + pref + '">' + miniatura(img, 'grande') +
      '<div class="foto-bib-botones"><button class="boton boton-chico" type="button" data-buscar-dibujo="' + pref + '">' + ic('buscar') + 'Buscar dibujo</button>' +
      '<label class="boton boton-borde boton-chico">' + ic('foto') + 'Subir foto o GIF<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-foto-bib data-pref="' + pref + '" hidden></label>' +
      '<button class="boton-texto boton-peligro' + (img ? '' : ' oculto') + '" type="button" data-quitar-img="' + pref + '">Quitar</button>' +
      '<input type="hidden" id="' + pref + '-imagen" value="' + esc(img || '') + '"></div></div>' +
      '<p class="peq suave" style="margin:6px 0 0">' + ayuda + '</p></div>';
  }
  function ponerImagen(pref, url) {
    document.getElementById(pref + '-imagen').value = url || '';
    var caja = document.querySelector('[data-img-pref="' + pref + '"]');
    caja.querySelector('.mini').outerHTML = miniatura(url, 'grande');
    caja.querySelector('[data-quitar-img]').classList.toggle('oculto', !url);
  }
  function dibujoNorm(t) { return (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function buscarDibujos(q) {
    var toks = dibujoNorm(q).split(/[^a-z0-9]+/).filter(function (w) { return w.length >= 2 && ['de', 'la', 'el', 'en', 'con', 'a', 'al', 'y', 'los', 'las', 'del'].indexOf(w) < 0; })
      .map(function (w) { return w.length > 4 ? w.replace(/(es|s)$/, '') : w; });
    if (!toks.length) return DIB_INDICE.slice(0, 24);
    return DIB_INDICE.map(function (it) {
      var pal = it.t.split(' '), sc = 0;
      toks.forEach(function (w) { if (pal.some(function (p) { return p.indexOf(w) === 0; })) sc += 1; });
      return { it: it, sc: sc };
    }).filter(function (x) { return x.sc > 0; }).sort(function (a, b) { return b.sc - a.sc || a.it.t.length - b.it.t.length; })
      .slice(0, 30).map(function (x) { return x.it; });
  }
  async function abrirBuscadorDibujos(pref) {
    try { if (!DIB_INDICE) DIB_INDICE = await fetch(DIB_BASE + 'indice.json').then(function (r) { if (!r.ok) throw new Error(); return r.json(); }); }
    catch (e) { return aviso('No se pudieron cargar los dibujos. Revisa tu conexión.'); }
    var nombreIn = document.getElementById(pref + '-nombre');
    var m = document.createElement('div'); m.className = 'modal'; m.id = 'dib-modal';
    m.innerHTML = '<div class="modal-caja" role="dialog" aria-modal="true" aria-labelledby="dib-tit"><div class="modal-cab"><h2 id="dib-tit">Buscar dibujo</h2>' +
      '<button class="icono" type="button" data-dib-cerrar aria-label="Cerrar">✕</button></div>' +
      '<input type="search" id="dib-q" placeholder="Ej: dominada, sentadilla, curl martillo" value="' + esc(nombreIn ? nombreIn.value : '') + '" autocomplete="off">' +
      '<p class="peq suave" id="dib-info" style="margin:8px 0 10px"></p><div class="dib-grid" id="dib-grid"></div></div>';
    document.body.appendChild(m); document.body.style.overflow = 'hidden';
    var pintar = function () {
      var res = buscarDibujos(document.getElementById('dib-q').value);
      document.getElementById('dib-info').textContent = res.length ? 'Toca el que más se parezca.' : 'No encontré parecidos. Prueba con otra palabra (por ejemplo "remo", "press", "dominada").';
      document.getElementById('dib-grid').innerHTML = res.map(function (it) {
        return '<button type="button" class="dib-op" data-dib="' + esc(it.f) + '" title="' + esc(it.t.split(' ').slice(0, 6).join(' ')) + '"><img src="' + DIB_BASE + esc(it.f) + '" alt="" loading="lazy"></button>';
      }).join('');
    };
    var cerrar = function () { m.remove(); document.body.style.overflow = ''; };
    var tmr;
    m.addEventListener('input', function () { clearTimeout(tmr); tmr = setTimeout(pintar, 150); });
    m.addEventListener('click', function (ev) {
      if (ev.target === m || ev.target.closest('[data-dib-cerrar]')) return cerrar();
      var b = ev.target.closest('[data-dib]');
      if (b) { ponerImagen(pref, DIB_GUARDAR + b.dataset.dib); cerrar(); aviso('Dibujo puesto. Toca Guardar para dejarlo.'); }
    });
    pintar();
  }

  // Foto o GIF propio: las fotos se achican; los GIF se suben tal cual para que sigan moviéndose
  async function subirFotoBib(input) {
    var file = input.files && input.files[0];
    if (!file) return;
    var pref = input.dataset.pref || 'b', form = input.closest('form'), caja = form.querySelector('.foto-bib');
    var animado = /gif|webp/.test(file.type);
    if (animado && file.size > 5 * 1024 * 1024) return aviso('Ese GIF pesa más de 5 MB. Prueba con uno más corto o más chico.');
    var btnG = form.querySelector('button[type=submit]'), txtG = btnG.textContent;
    caja.classList.add('subiendo'); btnG.disabled = true; btnG.textContent = 'Subiendo foto…';
    try {
      var blob = animado ? file : await achicarFoto(file, 900);
      var ext = file.type === 'image/gif' ? 'gif' : file.type === 'image/webp' ? 'webp' : 'jpg';
      var url = await api.subirFoto(blob, 'ejercicios/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext);
      ponerImagen(pref, url);
      aviso('Lista. Toca Guardar para dejarla en el ejercicio.');
    } catch (e) { aviso(errorTxt(e)); }
    caja.classList.remove('subiendo'); btnG.disabled = false; btnG.textContent = txtG;
  }


  // Foto de perfil: recorte cuadrado al centro, 400 px
  function fotoCuadrada(file) {
    return new Promise(function (ok2, mal) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var lado = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 400;
        c.getContext('2d').drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, 0, 0, 400, 400);
        URL.revokeObjectURL(url); c.toBlob(function (b) { b ? ok2(b) : mal(new Error('No se pudo leer la foto')); }, 'image/jpeg', 0.85);
      };
      img.onerror = function () { mal(new Error('No se pudo leer la foto')); };
      img.src = url;
    });
  }
  async function subirFotoPerfil(input) {
    var file = input.files && input.files[0];
    if (!file) return;
    var caja = input.closest('.perfil-foto'); caja.classList.add('subiendo');
    try {
      var url = await api.subirFotoPerfil(await fotoCuadrada(file));
      S.perfil = await api.actualizarMiPerfil({ foto: url }); pintarAvatar(); renderPerfil(); aviso('Foto de perfil lista');
    } catch (e) { aviso(errorTxt(e)); caja.classList.remove('subiendo'); }
  }

  async function subirFotoDia(input) {
    var file = input.files && input.files[0];
    if (!file) return;
    var caja = input.closest('.subir-foto'), publica = document.getElementById('foto-publica').checked;
    caja.classList.add('subiendo');
    try {
      var blob = await achicarFoto(file, 1080);
      var f = await api.subirFotoDia(S.alumno.id, hoy(), blob, publica);
      S.fotos = (S.fotos || []).filter(function (x) { return x.fecha !== hoy(); }); S.fotos.push(f);
      aviso(publica ? 'Foto guardada. El profe la revisa para la página.' : 'Foto guardada. Ya puedes verla en Mi progreso.');
      renderAlumno();
    } catch (e) { aviso(errorTxt(e)); caja.classList.remove('subiendo'); }
  }

  async function subirFotoCampo(input) {
    var file = input.files && input.files[0];
    if (!file) return;
    var ruta = input.dataset.foto;
    var caja = input.closest('.foto-ed');
    PG.subiendo++; marcarCambios();
    caja.classList.add('subiendo');
    try {
      var blob = await achicarFoto(file);
      var nombre = 'pagina/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
      var url = await api.subirFoto(blob, nombre);
      escribir(PG.datos, ruta, url);
      PG.subiendo--;
      renderPagina();
      aviso('Foto lista. Toca Guardar cambios para publicarla.');
    } catch (e) {
      PG.subiendo--;
      caja.classList.remove('subiendo');
      marcarCambios();
      aviso(errorTxt(e));
    }
  }

  // =====================================================================
  //  Eventos
  // =====================================================================
  app.addEventListener('click', async function (ev) {
    var t = ev.target.closest('button, [data-editar-ej]');
    if (!t) return;
    var P = S.profe, d = t.dataset;

    if (d.demo) { var u = await api.demoEntrar(d.demo); return iniciar(u); }
    if (d.modo) return renderLogin(d.modo);
    if (d.accion === 'recargar') { var us = await api.sesion(); return us ? iniciar(us) : renderLogin(); }

    // mi perfil
    if (d.accion === 'cerrar-perfil') return volverDePerfil();
    if (d.accion === 'historial-desde-perfil') {
      S.enPerfil = false; S.alumno = S.perfil;
      var eH = estadoDe(S.perfil);
      if (eH === 'pendiente' || eH === 'vencido') return volverDePerfil();
      S.historial = true; S.histMes = hoy().slice(0, 7); S.histSel = null; window.scrollTo(0, 0);
      return cargarRutina();
    }
    if (d.accion === 'cerrar-sesion') return document.getElementById('btn-salir').click();
    if (d.color) {
      aplicarColor(d.color);
      app.querySelectorAll('[data-color]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.color === d.color); });
      try { S.perfil = await api.actualizarMiPerfil({ color: d.color }); aviso('Color guardado'); } catch (e) { aviso(errorTxt(e)); }
      return;
    }
    if (d.accion === 'quitar-foto-perfil') {
      try { S.perfil = await api.actualizarMiPerfil({ foto: null }); pintarAvatar(); renderPerfil(); aviso('Foto quitada'); } catch (e) { aviso(errorTxt(e)); }
      return;
    }
    if (d.accion === 'med-historial') { P.medHist = !P.medHist; return renderAlumnoProfe(); }
    if (d.accion === 'med-nueva' || d.accion === 'med-cerrar') { P.medAbierta = d.accion === 'med-nueva'; renderAlumnoProfe(); if (P.medAbierta) document.getElementById('m-peso').focus(); return; }
    if (d.medBorrar) {
      if (!confirmar(t, 'Toca de nuevo para borrar')) return;
      try { await api.borrarMedicion(+d.medBorrar); P.meds = P.meds.filter(function (m) { return m.id !== +d.medBorrar; }); aviso('Medición borrada'); renderAlumnoProfe(); } catch (e) { aviso(errorTxt(e)); }
      return;
    }
    if (d.accion === 'clave-alumno') { P.claveAbierta = !P.claveAbierta; return renderAlumnoProfe(); }

    // sugerencias
    if (d.accion === 'ver-sug') return abrirSugerencias();
    if (d.accion === 'abrir-sug') { S.sugAbierta = true; renderAlumno(); var ta = document.getElementById('sug-texto'); ta.focus(); ta.scrollIntoView({ block: 'center' }); return; }
    if (d.accion === 'cerrar-sug') { S.sugAbierta = false; return renderAlumno(); }

    // historial y fotos del alumno
    if (d.accion === 'historial') { S.historial = true; S.histMes = hoy().slice(0, 7); S.histSel = null; renderAlumno(); return scrollTo(0, 0); }
    if (d.accion === 'cerrar-historial') { S.historial = false; return renderAlumno(); }
    if (d.mes) {
      var mm = new Date((S.histMes || hoy().slice(0, 7)) + '-15T12:00:00'); mm.setMonth(mm.getMonth() + +d.mes);
      S.histMes = fechaLocal(mm).slice(0, 7); S.histSel = null; return renderAlumno();
    }
    if (d.hdia) {
      S.histSel = S.histSel === d.hdia ? null : d.hdia; renderAlumno();
      var dd = app.querySelector('.detalle-dia'); if (dd) dd.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    if (d.borrarFoto) {
      if (!confirmar(t, 'Toca de nuevo para borrar la foto')) return;
      try { await api.borrarFotoDia(+d.borrarFoto); S.fotos = S.fotos.filter(function (f) { return f.id !== +d.borrarFoto; }); aviso('Foto borrada'); renderAlumno(); }
      catch (e) { aviso(errorTxt(e)); }
      return;
    }
    if (d.fotoPublica || d.fotoPrivada) {
      var idV = +(d.fotoPublica || d.fotoPrivada), pub = !!d.fotoPublica;
      try {
        var nf = await api.visibilidadFoto(idV, pub);
        S.fotos = S.fotos.map(function (f) { return f.id === idV ? nf : f; });
        aviso(pub ? 'Listo: el profe la revisa y, si la aprueba, sale en el inicio' : 'Listo, no saldrá en el inicio'); renderAlumno();
      } catch (e) { aviso(errorTxt(e)); }
      return;
    }
    if (d.fotoOk || d.fotoNo) {
      var idF = +(d.fotoOk || d.fotoNo);
      try {
        await api.revisarFoto(idF, d.fotoOk ? 'aprobada' : 'privada');
        P.fotos.forEach(function (f) { if (f.id === idF) f.estado = d.fotoOk ? 'aprobada' : 'privada'; });
        aviso(d.fotoOk ? 'Aprobada: ya sale en el inicio' : 'Listo, ya no sale en el inicio');
        if (P.vista === 'avances') renderAvances(); else pintarFotosPanel();
      } catch (e) { aviso(errorTxt(e)); }
      return;
    }
    if (d.av) { P.avSel = P.avSel === d.av ? null : d.av; P.avTodas = false; renderAvances(); var fa = app.querySelector('[data-av="' + d.av + '"]'); if (fa) fa.scrollIntoView({ block: 'nearest' }); return; }
    if (d.avTodas) { P.avTodas = d.avTodas === '1'; return renderAvances(); }
    if (d.tabFotos) { P.tabFotos = d.tabFotos; return pintarFotosPanel(); }

    // alumno
    if (d.dia) { S.diaSel = +d.dia; S.abierto = null; S.verVideo = null; return renderAlumno(); }
    if (d.video) { S.verVideo = S.verVideo === +d.video ? null : +d.video; return renderAlumno(); }
    if (d.abrir) {
      S.abierto = S.abierto === +d.abrir ? null : +d.abrir;
      S.verVideo = null;
      renderAlumno();
      var el = app.querySelector('[data-ej="' + d.abrir + '"]');
      if (S.abierto && el && el.getBoundingClientRect().top < 60) el.scrollIntoView({ block: 'start' });
      return;
    }
    if (d.check) { var art = t.closest('[data-ej]'); return guardarSerie(+art.dataset.ej, +d.check, false); }

    // profe: pestañas
    if (d.vista) {
      if (d.vista === P.vista && !P.sel) return;
      if (P.vista === 'pagina' && hayCambios() && !confirmar(t, 'Tienes cambios sin guardar. Toca de nuevo para salir igual')) return;
      if (P.vista === 'pagina' && hayCambios()) { PG.datos = JSON.parse(PG.original); }
      P.vista = d.vista; P.sel = null; P.picker = null; BIB.edit = null; window.scrollTo(0, 0);
      return d.vista === 'pagina' ? abrirPagina() : abrirPanel();
    }
    // profe: editor de la página
    if (d.listaAgregar) {
      var def = LISTAS[patron(d.listaAgregar)];
      var arr = leer(PG.datos, d.listaAgregar);
      if (!Array.isArray(arr)) { arr = []; escribir(PG.datos, d.listaAgregar, arr); }
      arr.push(JSON.parse(JSON.stringify(def.nuevo)));
      renderPagina(); marcarCambios();
      return;
    }
    if (d.listaMover) {
      var lm = leer(PG.datos, d.ruta), i = +d.i, j = i + (+d.listaMover);
      if (j < 0 || j >= lm.length) return;
      lm.splice(j, 0, lm.splice(i, 1)[0]);
      renderPagina(); marcarCambios();
      return;
    }
    if (d.listaBorrar) {
      if (!confirmar(t)) return;
      leer(PG.datos, d.listaBorrar).splice(+d.i, 1);
      renderPagina(); marcarCambios();
      return;
    }
    if (d.quitarFoto) { escribir(PG.datos, d.quitarFoto, ''); renderPagina(); marcarCambios(); return; }
    if (d.accion === 'descartar-pagina') {
      if (!confirmar(t, 'Toca de nuevo para descartar los cambios')) return;
      PG.datos = JSON.parse(PG.original); renderPagina(); return;
    }
    if (d.accion === 'guardar-pagina') {
      t.disabled = true; t.textContent = 'Guardando…';
      try {
        await api.guardarPagina(PG.datos);
        PG.original = JSON.stringify(PG.datos);
        planesCache = null;
        if (PG.datos.contacto && PG.datos.contacto.whatsapp) CFG.whatsapp = PG.datos.contacto.whatsapp;
        marcarCambios();
        aviso('¡Listo! Tu página ya está actualizada');
      } catch (e) {
        t.disabled = false; t.textContent = 'Guardar cambios';
        aviso(errorTxt(e));
      }
      return;
    }

    // profe: alumnos
    if (d.filtro) { P.filtro = d.filtro; return renderPanel(); }
    if (d.alumno) {
      P.sel = P.alumnos.find(function (a) { return a.id === d.alumno; });
      if (!P.sel) return aviso('Ese alumno ya no está en la lista');
      P.editEj = null; P.editDia = null; P.nuevoDia = false; P.picker = null;
      window.scrollTo(0, 0);
      return cargarAlumnoProfe();
    }
    if (d.accion === 'editar-mi-rutina') { cerrarTimer(); P.sel = S.perfil; P.editEj = null; P.desdeMiRutina = true; window.scrollTo(0, 0); return cargarAlumnoProfe(); }
    if (d.accion === 'volver-lista') {
      P.sel = null; window.scrollTo(0, 0);
      if (P.desdeMiRutina) { P.desdeMiRutina = false; return abrirMiRutina(); }
      return abrirPanel();
    }
    if (d.accion === 'sin-fecha') { document.getElementById('p-vence').value = ''; return; }
    if (d.accion === 'mas-mes') { var v = document.getElementById('p-vence'); v.value = sumarMes(v.value || P.sel.vence || ''); document.getElementById('p-activo').checked = true; return; }
    if (d.accion === 'previa') {
      S.alumno = P.sel; S.previa = true; S.diaSel = null;
      window.scrollTo(0, 0);
      return cargarRutina();
    }
    if (d.accion === 'hacer-coach' || d.accion === 'quitar-coach') {
      var hacer = d.accion === 'hacer-coach';
      var idc = hacer ? document.getElementById('nuevo-coach').value : d.id;
      if (!idc) return aviso('Elige a quién hacer coach.');
      var persona = P.alumnos.find(function (x) { return x.id === idc; });
      if (!confirmar(t, hacer ? 'Toca de nuevo para hacer coach a ' + persona.nombre : 'Toca de nuevo para quitarle los permisos a ' + persona.nombre)) return;
      t.disabled = true;
      try {
        var n = await api.actualizarPerfil(idc, hacer ? { rol: 'admin', activo: true, vence: null } : { rol: 'alumno', activo: false, vence: null });
        var k = P.alumnos.findIndex(function (x) { return x.id === n.id; });
        if (k >= 0) P.alumnos[k] = n;
        renderCoaches();
        aviso(hacer ? persona.nombre + ' ahora es coach' : persona.nombre + ' ya no es coach');
      } catch (e) { t.disabled = false; aviso(errorTxt(e)); }
      return;
    }
    if (d.accion === 'ir-plan') {
      var fp = document.getElementById('form-plan'); fp.scrollIntoView({ behavior: 'smooth', block: 'center' });
      var iv = document.getElementById('p-vence'); try { iv.focus({ preventScroll: true }); iv.showPicker && iv.showPicker(); } catch (e) {}
      return;
    }
    if (d.accion === 'nuevo-dia') { P.nuevoDia = true; P.editEj = null; P.editDia = null; renderAlumnoProfe(); return document.getElementById('d-nombre').focus(); }
    if (d.accion === 'cancelar') { P.editEj = null; P.editDia = null; P.nuevoDia = false; return renderAlumnoProfe(); }
    if (d.editarDia) { P.editDia = +d.editarDia; P.editEj = null; P.nuevoDia = false; renderAlumnoProfe(); return document.getElementById('d-nombre').focus(); }
    if (d.borrarDia) {
      var dd = P.rutina.find(function (x) { return x.id === +d.borrarDia; });
      if (!confirmar(t)) return;
      return guardarYRecargar(api.borrarDia(dd.id), 'Día borrado');
    }
    if (d.moverDia) return mover(P.rutina, +d.id, +d.moverDia, api.guardarDia);
    if (d.nuevoEj) { P.editEj = 'nuevo-' + d.nuevoEj; P.picker = null; P.editDia = null; P.nuevoDia = false; renderAlumnoProfe(); return document.getElementById('e-nombre').focus(); }
    // biblioteca dentro de la rutina
    if (d.picker) {
      P.picker = +d.picker; P.editEj = null; P.editDia = null; P.nuevoDia = false;
      renderAlumnoProfe();
      try { await cargarBib(); } catch (e) { aviso(errorTxt(e)); }
      pintarBib('pk');
      return;
    }
    if (d.accion === 'cerrar-picker') { P.picker = null; return renderAlumnoProfe(); }
    if (d.pick) {
      var bp = BIB.items.find(function (x) { return x.id === +d.pick; });
      var diaP = P.rutina.find(function (x) { return x.id === P.picker; });
      t.disabled = true;
      return guardarYRecargar(api.guardarEjercicio({
        dia_id: diaP.id, biblioteca_id: bp.id, nombre: bp.nombre, series: bp.series, reps: bp.reps, descanso_seg: bp.descanso_seg,
        video: bp.video || null, video_formato: bp.video_formato || 'vertical', notas: null, orden: diaP.ejercicios.length
      }), 'Agregado: ' + bp.nombre);
    }
    // filtros de la biblioteca (pestaña y buscador de rutina)
    if (d.fpref) {
      BIB.f[d.fpref].nivel = d.fnivel;
      t.parentNode.querySelectorAll('[data-fnivel]').forEach(function (c) { c.setAttribute('aria-pressed', c === t); });
      return pintarBib(d.fpref);
    }
    // pestaña biblioteca
    if (d.accion === 'bib-nuevo') { BIB.edit = 'nuevo'; renderBiblioteca(); window.scrollTo(0, 0); return document.getElementById('b-nombre').focus(); }
    if (d.buscarDibujo) return abrirBuscadorDibujos(d.buscarDibujo);
    if (d.quitarImg) { ponerImagen(d.quitarImg, null); return aviso('Imagen quitada. Toca Guardar para confirmar.'); }
    if (d.accion === 'bib-cancelar') { var era = BIB.edit; BIB.edit = null; return era === 'nuevo' ? renderBiblioteca() : pintarBib('bib'); }
    if (d.bibEditar) { BIB.edit = +d.bibEditar; if (document.querySelector('[data-form-bib="nuevo"]')) renderBiblioteca(); else pintarBib('bib'); var fb = document.getElementById('b-nombre'); if (fb) fb.focus(); return; }
    // grupos musculares
    if (d.grupoEditar) { BIB.editGrupo = +d.grupoEditar; pintarGrupos(); var gn = document.getElementById('g-nombre'); if (gn) gn.focus(); return; }
    if (d.accion === 'grupo-cancelar') { BIB.editGrupo = null; return pintarGrupos(); }
    if (d.grupoMover) {
      var lg = BIB.grupos.slice(), ig = lg.findIndex(function (g) { return String(g.id) === d.id; }), jg = ig + (+d.grupoMover);
      if (ig < 0 || jg < 0 || jg >= lg.length) return;
      lg.splice(jg, 0, lg.splice(ig, 1)[0]);
      try { await Promise.all(lg.map(function (g, k) { return g.orden !== k ? api.ordenGrupo(g.id, k) : null; })); await recargarGrupos(); }
      catch (e) { aviso(errorTxt(e)); }
      return;
    }
    if (d.grupoBorrar) {
      if (!confirmar(t, 'Toca de nuevo para borrar el grupo')) return;
      try { await api.borrarGrupo(+d.grupoBorrar); await recargarGrupos('Grupo borrado'); } catch (e) { aviso(errorTxt(e)); }
      return;
    }
    if (d.bibBorrar) {
      if (!confirmar(t, 'Toca de nuevo para borrarlo. Las rutinas que lo usan lo conservan')) return;
      try { await api.borrarBiblioteca(+d.bibBorrar); BIB.edit = null; await cargarBib(true); pintarBib('bib'); aviso('Ejercicio borrado de la biblioteca'); }
      catch (e) { aviso(errorTxt(e)); }
      return;
    }
    if (d.editarEj) { P.editEj = +d.editarEj; P.editDia = null; P.nuevoDia = false; renderAlumnoProfe(); return (document.getElementById('e-nombre') || document.getElementById('e-series')).focus(); }
    if (d.borrarEj) {
      if (!confirmar(t)) return;
      return guardarYRecargar(api.borrarEjercicio(+d.borrarEj), 'Ejercicio borrado');
    }
    if (d.moverEj) {
      var diaDe = P.rutina.find(function (x) { return x.ejercicios.some(function (y) { return y.id === +d.id; }); });
      return mover(diaDe.ejercicios, +d.id, +d.moverEj, api.guardarEjercicio);
    }
    if (d.accion === 'probar-video') {
      var pf = d.pref || 'e';
      var prev = document.getElementById(pf + '-video-prev');
      if (!validarVideo(pf)) { prev.innerHTML = ''; return; }
      var url = document.getElementById(pf + '-video').value.trim();
      prev.innerHTML = url ? iframeVideo(url, 'vista previa', document.getElementById(pf + '-formato').value) + '<p class="peq suave">Si sale "no tienes acceso", falta compartirlo como "Cualquier persona con el enlace".</p>' : '<p class="peq suave">Pega primero el link.</p>';
      return;
    }
    if (d.accion === 'copiar') {
      var de = document.getElementById('copiar-de').value;
      if (!de) return aviso('Elige de quién copiar.');
      t.disabled = true; t.textContent = 'Copiando…';
      return guardarYRecargar(copiarRutina(de), 'Rutina copiada');
    }
  });

  // Cambios en kg/reps de una serie ya marcada: se actualiza sola
  app.addEventListener('change', function (ev) {
    var inp = ev.target.closest('[data-campo]');
    if (!inp) return;
    var art = inp.closest('[data-ej]'), fila = inp.closest('[data-serie]');
    var btn = fila.querySelector('[data-check]');
    if (btn.getAttribute('aria-pressed') === 'true') guardarSerie(+art.dataset.ej, +fila.dataset.serie, true);
  });

  app.addEventListener('change', function (ev) {
    if (ev.target.dataset && ev.target.dataset.foto) { subirFotoCampo(ev.target); return; }
    if (ev.target.hasAttribute && ev.target.hasAttribute('data-foto-bib')) { subirFotoBib(ev.target); return; }
    if (ev.target.hasAttribute && ev.target.hasAttribute('data-foto-dia')) { subirFotoDia(ev.target); return; }
    if (ev.target.hasAttribute && ev.target.hasAttribute('data-foto-perfil')) { subirFotoPerfil(ev.target); return; }
    if (ev.target.id === 'pf-nac') { var ed = edadDe(ev.target.value); document.getElementById('pf-edad').textContent = ed != null ? ed + ' años' : ''; return; }
    if (ev.target.id === 'p-estatura') {
      var Pe = S.profe, ve = parseInt(ev.target.value, 10), nuevaE = ve >= 100 && ve <= 230 ? ve : null;
      if (ev.target.value && nuevaE == null) return aviso('Estatura entre 100 y 230 cm');
      api.actualizarPerfil(Pe.sel.id, { estatura: nuevaE }).then(function (n) {
        Object.assign(Pe.sel, n); var k = Pe.alumnos.findIndex(function (x) { return x.id === n.id; }); if (k >= 0) Pe.alumnos[k] = Pe.sel;
        aviso('Estatura guardada'); renderAlumnoProfe();
      }).catch(function (e) { aviso(errorTxt(e)); });
      return;
    }
    if (ev.target.id === 'p-sexo') {
      var Ps = S.profe, nuevoSx = ev.target.value || null;
      api.actualizarPerfil(Ps.sel.id, { sexo: nuevoSx }).then(function (n) {
        Object.assign(Ps.sel, n); var k = Ps.alumnos.findIndex(function (x) { return x.id === n.id; }); if (k >= 0) Ps.alumnos[k] = Ps.sel;
        aviso('Guardado');
      }).catch(function (e) { aviso(errorTxt(e)); });
      return;
    }
    if (ev.target.id === 'bib-grupo' || ev.target.id === 'pk-grupo') { var pg2 = ev.target.id.split('-')[0]; BIB.f[pg2].grupo = ev.target.value; pintarBib(pg2); return; }
    if (ev.target.id === 'b-formato') {
      var vb = app.querySelector('#b-video-prev .video');
      if (vb) vb.classList.toggle('h', ev.target.value === 'horizontal');
    }
    if (ev.target.id === 'e-formato') {
      var v = app.querySelector('#e-video-prev .video');
      if (v) v.classList.toggle('h', ev.target.value === 'horizontal');
    }
  });

  app.addEventListener('input', function (ev) {
    if (ev.target.dataset && ev.target.dataset.ruta) { escribir(PG.datos, ev.target.dataset.ruta, ev.target.value); marcarCambios(); return; }
    if (ev.target.id === 'buscar') { S.profe.busqueda = ev.target.value; pintarLista(); }
    if (ev.target.id === 'e-video' || ev.target.id === 'b-video') {
      var pv = ev.target.id[0];
      document.getElementById(pv + '-video-error').classList.add('oculto');
      if (videoEmbed(ev.target.value)) document.getElementById(pv + '-formato').value = formatoSugerido(ev.target.value);
    }
    if (ev.target.id === 'bib-q' || ev.target.id === 'pk-q') { var pq = ev.target.id.split('-')[0]; BIB.f[pq].q = ev.target.value; pintarBib(pq); }
  });

  app.addEventListener('submit', function (ev) {
    var f = ev.target, P = S.profe;
    if (f.id === 'form-med') {
      ev.preventDefault();
      var num = function (id) { var v = parseFloat(document.getElementById(id).value.replace(',', '.')); return isNaN(v) ? null : v; };
      var med = { alumno_id: P.sel.id, fecha: document.getElementById('m-fecha').value, peso: num('m-peso'), grasa: num('m-grasa'), cintura: num('m-cintura'), brazo: num('m-brazo') };
      if (med.peso == null && med.grasa == null && med.cintura == null && med.brazo == null) return aviso('Anota al menos una medida');
      return api.guardarMedicion(med).then(function (n) {
        P.meds = (P.meds || []).concat([n]).sort(function (x, y) { return x.fecha < y.fecha ? -1 : 1; }); P.medAbierta = false; aviso('Medición guardada'); renderAlumnoProfe();
      }).catch(function (e) { aviso(errorTxt(e)); });
    }
    if (f.id === 'form-perfil') {
      ev.preventDefault();
      var nom = document.getElementById('pf-nombre').value.trim(), mail = document.getElementById('pf-email').value.trim().toLowerCase();
      if (!nom) return aviso('Escribe tu nombre');
      if (!/^\S+@\S+\.\S+$/.test(mail)) return aviso('Ese correo no parece válido');
      var telIn = document.getElementById('pf-tel').value.trim(), telN = telIn ? normalizarTel(telIn) : null;
      if (telIn && !telN) return aviso('Revisa tu WhatsApp: por ejemplo 9 1234 5678');
      var sxp = document.querySelector('input[name="pf-sexo"]:checked');
      var cambios = { nombre: nom, nacimiento: document.getElementById('pf-nac').value || null, sexo: sxp ? sxp.value : null, telefono: telN,
        objetivo: document.getElementById('pf-obj').value || null };
      var bp = f.querySelector('button[type=submit]'); bp.disabled = true;
      return (async function () {
        try {
          if (mail !== (S.perfil.email || '').toLowerCase()) await api.cambiarMiCorreo(mail);
          S.perfil = await api.actualizarMiPerfil(cambios); S.perfil.email = mail;
          pintarAvatar(); aviso('Datos guardados');
        } catch (e) { aviso(errorTxt(e)); }
        bp.disabled = false;
      })();
    }
    if (f.id === 'form-clave' || f.id === 'form-clave-alumno') {
      ev.preventDefault();
      var pre = f.id === 'form-clave' ? 'pc' : 'pa', c1 = document.getElementById(pre + '-1').value, c2 = document.getElementById(pre + '-2').value;
      if (c1.length < 6) return aviso('La clave debe tener al menos 6 caracteres');
      if (c1 !== c2) return aviso('Las dos claves no coinciden');
      var bc = f.querySelector('button[type=submit]'); bc.disabled = true;
      var prom = f.id === 'form-clave' ? api.cambiarMiClave(c1) : api.cambiarClaveDe(S.profe.sel.id, c1);
      return prom.then(function () {
        f.reset(); aviso(f.id === 'form-clave' ? 'Clave cambiada. La próxima vez entra con la nueva.' : 'Clave cambiada. Avísale al alumno cuál es.');
        if (f.id === 'form-clave-alumno') { S.profe.claveAbierta = false; renderAlumnoProfe(); }
      }).catch(function (e) { aviso(errorTxt(e)); }).then(function () { bc.disabled = false; });
    }
    if (f.id === 'form-sug') {
      ev.preventDefault();
      var txt = document.getElementById('sug-texto').value.trim();
      if (txt.length < 3) return aviso('Escribe un poco más');
      var bs = f.querySelector('button[type=submit]'); bs.disabled = true;
      return api.enviarSugerencia(txt).then(function () {
        S.sugAbierta = false; renderAlumno(); aviso('¡Gracias! Tu sugerencia le llegó al profe');
      }).catch(function (e) { bs.disabled = false; aviso(errorTxt(e)); });
    }
    if (f.id === 'form-mi-tel') {
      ev.preventDefault();
      var mt = document.getElementById('mi-tel').value;
      if (!normalizarTel(mt)) return aviso('Ese número no parece válido. Ejemplo: 9 1234 5678');
      return api.actualizarMiTelefono(mt).then(function (d) {
        S.perfil.telefono = d; f.remove(); aviso('¡Listo! El profe ya tiene tu número');
      }).catch(function (e) { aviso(errorTxt(e)); });
    }
    if (f.id === 'form-plan') {
      ev.preventDefault();
      var c = { activo: document.getElementById('p-activo').checked, vence: document.getElementById('p-vence').value || null };
      // En iPhone, tocar el campo de fecha pone "hoy" solo: pedir confirmación si queda vencido o venciendo hoy
      if (c.activo && c.vence && c.vence <= hoy()) {
        var bt = f.querySelector('button[type=submit]');
        if (!confirmar(bt, c.vence === hoy() ? 'Ojo: la mensualidad vencería HOY. Toca Guardar de nuevo si es correcto' : 'Ojo: esa fecha ya pasó. Toca Guardar de nuevo si es correcto')) return;
      }
      return guardarYRecargar(api.actualizarPerfil(P.sel.id, c).then(function (n) {
        Object.assign(P.sel, n);
        var i = P.alumnos.findIndex(function (a) { return a.id === n.id; });
        if (i >= 0) P.alumnos[i] = P.sel;
      }), 'Plan guardado');
    }
    if (f.dataset.formDia) {
      ev.preventDefault();
      var nombre = document.getElementById('d-nombre').value.trim();
      if (!nombre) return aviso('Ponle nombre al día.');
      var sem = document.getElementById('d-semana').value;
      var dia = { nombre: nombre, dia_semana: sem ? +sem : null };
      if (f.dataset.formDia === 'nuevo') { dia.alumno_id = P.sel.id; dia.orden = P.rutina.length; }
      else dia.id = +f.dataset.formDia;
      return guardarYRecargar(api.guardarDia(dia), 'Día guardado');
    }
    if (f.dataset.formEj && f.dataset.vinculado) {
      ev.preventDefault();
      var sv = parseInt(document.getElementById('e-series').value, 10), rv = document.getElementById('e-reps').value.trim();
      if (!rv || !(sv >= 1 && sv <= 20)) return aviso('Revisa series (1 a 20) y reps.');
      return guardarYRecargar(api.guardarEjercicio({
        id: +f.dataset.formEj, series: sv, reps: rv, descanso_seg: +document.getElementById('e-desc').value,
        notas: document.getElementById('e-notas').value.trim() || null
      }), 'Ejercicio guardado');
    }
    if (f.dataset.formGrupo) {
      ev.preventDefault();
      var g = BIB.grupos.find(function (x) { return String(x.id) === f.dataset.formGrupo; });
      var unir = document.getElementById('g-unir').value, nuevoN = document.getElementById('g-nombre').value.trim();
      var destino = unir || nuevoN;
      if (!destino) return aviso('El nombre no puede quedar vacío.');
      if (destino === g.nombre) { BIB.editGrupo = null; return pintarGrupos(); }
      var seUne = unir || BIB.grupos.some(function (x) { return x.id !== g.id && x.nombre.toLowerCase() === destino.toLowerCase(); });
      var btg = f.querySelector('button[type=submit]');
      if (seUne && !confirmar(btg, 'Toca de nuevo para unir "' + g.nombre + '" con "' + destino + '"')) return;
      btg.disabled = true;
      return api.renombrarGrupo(g.nombre, destino)
        .then(function () { return recargarGrupos(seUne ? '"' + g.nombre + '" quedó dentro de "' + destino + '"' : 'Grupo renombrado'); })
        .catch(function (e) { btg.disabled = false; aviso(errorTxt(e)); });
    }
    if (f.dataset.formGrupoNuevo) {
      ev.preventDefault();
      var gnn = document.getElementById('g-nuevo').value.trim();
      if (!gnn) return;
      if (BIB.grupos.some(function (x) { return x.nombre.toLowerCase() === gnn.toLowerCase(); })) return aviso('Ese grupo ya existe.');
      var maxO = BIB.grupos.reduce(function (m, x) { return Math.max(m, x.orden); }, -1);
      return api.crearGrupo(gnn, maxO + 1).then(function () { return recargarGrupos('Grupo agregado'); }).catch(function (e) { aviso(errorTxt(e)); });
    }
    if (f.dataset.formBib) {
      ev.preventDefault();
      var bn = document.getElementById('b-nombre').value.trim(), bs = parseInt(document.getElementById('b-series').value, 10), br = document.getElementById('b-reps').value.trim();
      if (!bn || !br || !(bs >= 1 && bs <= 20)) return aviso('Revisa nombre, series (1 a 20) y reps.');
      if (!validarVideo('b')) return;
      var bb = {
        nombre: bn, nivel: document.getElementById('b-nivel').value, grupo: document.getElementById('b-grupo').value,
        series: bs, reps: br, descanso_seg: +document.getElementById('b-desc').value,
        video: document.getElementById('b-video').value.trim() || null, video_formato: document.getElementById('b-formato').value,
        notas: document.getElementById('b-notas').value.trim() || null,
        imagen: document.getElementById('b-imagen').value || null
      };
      if (f.dataset.formBib !== 'nuevo') bb.id = +f.dataset.formBib;
      var sb2 = f.querySelector('button[type=submit]'); sb2.disabled = true; sb2.textContent = 'Guardando…';
      return api.guardarBiblioteca(bb).then(function () { BIB.edit = null; return cargarBib(true); })
        .then(function () { renderBiblioteca(); aviso('Guardado en la biblioteca'); })
        .catch(function (e) { sb2.disabled = false; sb2.textContent = 'Guardar'; aviso(errorTxt(e)); });
    }
    if (f.dataset.formEj) {
      ev.preventDefault();
      var n = document.getElementById('e-nombre').value.trim();
      var series = parseInt(document.getElementById('e-series').value, 10);
      var reps = document.getElementById('e-reps').value.trim();
      if (!n || !reps || !(series >= 1 && series <= 20)) return aviso('Revisa nombre, series (1 a 20) y reps.');
      if (!validarVideo()) return;
      var ej = {
        nombre: n, series: series, reps: reps,
        descanso_seg: +document.getElementById('e-desc').value,
        video: document.getElementById('e-video').value.trim() || null,
        video_formato: document.getElementById('e-formato').value,
        notas: document.getElementById('e-notas').value.trim() || null,
        imagen: document.getElementById('e-imagen').value || null
      };
      if (f.dataset.formEj === 'nuevo') {
        var dEj = P.rutina.find(function (x) { return x.id === +f.dataset.dia; });
        ej.dia_id = dEj.id; ej.orden = dEj.ejercicios.length;
      } else ej.id = +f.dataset.formEj;
      return guardarYRecargar(api.guardarEjercicio(ej), 'Ejercicio guardado');
    }
  });

  app.addEventListener('toggle', function (ev) {
    if (ev.target.matches && ev.target.matches('details[data-sec]')) PG.abiertas[ev.target.dataset.sec] = ev.target.open;
    if (ev.target.id === 'grupos-ed') BIB.gruposAbierto = ev.target.open;
  }, true);

  document.getElementById('btn-perfil').addEventListener('click', function () { if (S.perfil) renderPerfil(); });

  document.getElementById('btn-salir').addEventListener('click', async function () {
    if (hayCambios() && !confirmar(this, 'Tienes cambios sin guardar. Toca de nuevo para salir igual')) return;
    PG.datos = null; S.profe.vista = 'alumnos';
    cerrarTimer(); dejarDeVigilar();
    await api.salir();
    S.perfil = null; S.alumno = null; S.previa = false; S.profe.sel = null; S.diaSel = null; S.enPerfil = false; S.miRutina = false;
    aplicarColor('azul'); pintarAvatar();
    renderLogin();
  });
  document.getElementById('btn-cambiar-vista').addEventListener('click', function () {
    if (!S.previa && !S.miRutina && S.perfil && S.perfil.rol === 'admin') return abrirMiRutina();
    cerrarTimer(); window.scrollTo(0, 0); abrirPanel();
  });

  // ---------- arranque ----------
  (async function () {
    if (!DEMO && !window.supabase) {
      app.innerHTML = '<div class="vacio"><p class="msg error">No se pudo cargar. Revisa tu conexión y recarga la página.</p></div>';
      return;
    }
    try {
      var u = await api.sesion();
      if (u) await iniciar(u); else renderLogin();
    } catch (e) { renderLogin('entrar', { tipo: 'error', texto: errorTxt(e) }); }
  })();
})();
