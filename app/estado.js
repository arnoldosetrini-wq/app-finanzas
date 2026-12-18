// Estado compartido de la app: datos, preferencias, borrador del formulario y lo que
// cada pantalla necesita recordar. Todos los archivos de app/ leen y cambian window.App.S.
(function () {
  'use strict';

  var A = window.App = window.App || {};
  var L = window.Logica;

  var CLAVE = 'finanzas-personal-v1';
  var PREFIJO_DANADO = CLAVE + '-danado-';
  // Preferencias de la pantalla (ocultar montos, última cuenta). No van en los respaldos.
  var CLAVE_PREFS = 'finanzas-personal-prefs';
  var PASO_LISTA = 100;

  var hoyInicial = L.hoyISO();
  var S = {
    estado: null,            // datos (cuentas, categorías, movimientos, notas, feriados)
    prefs: null,             // preferencias de pantalla
    borrador: null,          // lo escrito en el formulario de Cargar
    vista: 'inicio',
    filtroMov: 'todos',
    busqueda: '',
    mesFiltro: '',
    limiteMov: PASO_LISTA,
    areaResumen: 'todo',
    mesResumen: null, // 'AAAA-MM' elegido con las flechas en Inicio; null = el mes actual
    aviso: null,             // mensaje que se muestra una vez en la próxima pantalla
    deshacer: null,          // último borrado, para poder volver atrás (6 segundos)
    enfocarMonto: false,
    editandoId: null,
    vistaMovs: 'lista',
    ultimoHoy: hoyInicial,   // para notar si cambió el día con la app abierta
    calAnio: Number(hoyInicial.slice(0, 4)),
    calMes: Number(hoyInicial.slice(5, 7)),
    diaSel: hoyInicial,
    anioFeriados: Number(hoyInicial.slice(0, 4)),
    ultimoGuardado: null,    // texto del último estado que sí se grabó
    copiaDanadaFallo: false, // true si lo guardado está dañado y no se pudo copiar
    pagando: null,           // fila con el formulario de pago abierto: "mov|<id>" o "rec|<pago fijo>|<mes>"
    menuOcurrencia: null,    // "<pago fijo>|<mes>" con el menú "Este mes no se paga / otro monto" abierto
    renombrando: null,       // "cuentas|<id>" o "categorias|<id>" con el formulario de renombrar abierto
    editandoNota: null,      // id de la nota que se está editando
    recAccion: null,         // { id, que: 'editar' | 'importe' | 'finalizar' } en Pagos fijos
    importacionCifrada: null, // { nombre, texto } de un respaldo cifrado que espera la contraseña
    persistente: null,       // true/false según el navegador proteja los datos; null si no se sabe
    bloqueo: null            // texto si lo guardado es de una versión más nueva: no se muestra ni se guarda nada
  };

  A.S = S;
  A.PASO_LISTA = PASO_LISTA;
  A.CLAVE = CLAVE;
  A.PREFIJO_DANADO = PREFIJO_DANADO;

  // ---------- Preferencias ----------

  function cargarPrefs() {
    var p = null;
    try { p = JSON.parse(localStorage.getItem(CLAVE_PREFS)); } catch (e) { p = null; }
    if (!p || typeof p !== 'object') p = {};
    p.ultimaCuenta = p.ultimaCuenta && typeof p.ultimaCuenta === 'object' ? p.ultimaCuenta : {};
    p.ocultarMontos = p.ocultarMontos === true;
    // Recordatorio de respaldo: fecha del último respaldo descargado y del primer cambio posterior.
    var fecha = /^\d{4}-\d{2}-\d{2}$/;
    p.ultimoRespaldo = fecha.test(p.ultimoRespaldo) ? p.ultimoRespaldo : null;
    p.cambiosDesde = fecha.test(p.cambiosDesde) ? p.cambiosDesde : null;
    return p;
  }

  function guardarPrefs() {
    try { localStorage.setItem(CLAVE_PREFS, JSON.stringify(S.prefs)); } catch (e) { /* solo preferencias */ }
  }

  // ---------- Almacenamiento ----------

  function esEstadoLegible(datos) {
    return !!datos && Array.isArray(datos.cuentas) && Array.isArray(datos.categorias) && Array.isArray(datos.movimientos);
  }

  // Copia lo dañado tal cual en otra clave, con la fecha de hoy. No pisa copias anteriores.
  function guardarCopiaDanada(raw) {
    var fecha = L.hoyISO();
    for (var n = 1; n <= 99; n++) {
      var clave = PREFIJO_DANADO + fecha + (n > 1 ? '-' + n : '');
      try {
        var existente = localStorage.getItem(clave);
        if (existente === raw) return true;
        if (existente === null) {
          localStorage.setItem(clave, raw);
          return true;
        }
      } catch (e) {
        return false;
      }
    }
    return false;
  }

  // La copia dañada más reciente, o null si no hay ninguna.
  function ultimaCopiaDanada() {
    var claves = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(PREFIJO_DANADO) === 0) claves.push(k);
      }
    } catch (e) {
      return null;
    }
    if (!claves.length) return null;
    claves.sort();
    var clave = claves[claves.length - 1];
    return { clave: clave, texto: localStorage.getItem(clave) || '' };
  }

  function cargarEstado() {
    var raw = null;
    try {
      raw = localStorage.getItem(CLAVE);
    } catch (e) {
      console.error('No se pudo leer el almacenamiento:', e);
    }
    if (raw !== null) {
      var datos = null;
      try { datos = JSON.parse(raw); } catch (e) { datos = null; }
      // Datos de una versión más nueva de la app: no son dañados. Se dejan intactos y se bloquea
      // el guardado, para no pisarlos con datos vacíos.
      if (esEstadoLegible(datos) && Number(datos.version) > L.VERSION_DATOS) {
        S.bloqueo = 'Los datos guardados en este dispositivo son de una versión más nueva de la app.';
        return L.nuevoEstado();
      }
      var migrado = null;
      if (esEstadoLegible(datos)) {
        try { migrado = L.migrar(datos); } catch (e) { migrado = null; }
      }
      if (migrado) {
        S.ultimoGuardado = raw;
        return migrado;
      }
      // Lo guardado no se puede leer: se copia tal cual antes de tocar nada más.
      S.copiaDanadaFallo = !guardarCopiaDanada(raw);
      S.aviso = {
        tipo: 'error',
        texto: 'No se pudieron leer los datos guardados. ' + (S.copiaDanadaFallo
          ? 'Tampoco se pudo guardar una copia, así que no se guarda nada hasta liberar espacio del navegador.'
          : 'Se guardó una copia (en Ajustes, “Descargar copia dañada”). Conviene importar el último respaldo.')
      };
      return L.nuevoEstado();
    }
    var nuevo = L.nuevoEstado();
    try {
      var texto = JSON.stringify(nuevo);
      localStorage.setItem(CLAVE, texto);
      S.ultimoGuardado = texto;
    } catch (e) { /* sin almacenamiento: se trabaja en memoria */ }
    return nuevo;
  }

  // Primero arma el texto y recién después lo graba. Si la grabación falla, vuelve al último estado guardado.
  function guardar() {
    if (S.bloqueo) return false;
    if (S.copiaDanadaFallo) {
      S.aviso = { tipo: 'error', texto: 'No se guardó nada: primero hay que liberar espacio del navegador y recargar la app.' };
      return false;
    }
    var texto;
    try {
      texto = JSON.stringify(S.estado);
    } catch (e) {
      S.aviso = { tipo: 'error', texto: 'No se pudo preparar el guardado (' + e.message + ').' };
      return false;
    }
    try {
      localStorage.setItem(CLAVE, texto);
      S.ultimoGuardado = texto;
      // Hubo un cambio después del último respaldo: se anota el día del primero.
      if (S.prefs && !S.prefs.cambiosDesde) {
        S.prefs.cambiosDesde = L.hoyISO();
        guardarPrefs();
      }
      return true;
    } catch (e) {
      if (S.ultimoGuardado !== null) S.estado = JSON.parse(S.ultimoGuardado);
      S.aviso = { tipo: 'error', texto: 'No se pudo guardar en este dispositivo, así que se deshizo el cambio (' + e.message + ').' };
      return false;
    }
  }

  // ---------- Formulario y fechas de la pantalla ----------

  // Cuenta que se propone por defecto para un tipo, según la última usada.
  function cuentaPreferida(tipo) {
    var id = S.prefs.ultimaCuenta[tipo];
    return A.buscar(S.estado.cuentas, id) ? id : '';
  }

  function borradorNuevo() {
    return {
      tipo: 'gasto',
      estado: 'realizado',
      fecha: L.hoyISO(),
      fechaTocada: false,
      monto: '',
      cuentaId: cuentaPreferida('gasto'),
      cuentaDestinoId: '',
      categoriaId: '',
      nota: ''
    };
  }

  // Si cambió el día con la app abierta (por ejemplo, al volver al celular), se pone "hoy" al día.
  function sincronizarDia() {
    var hoy = L.hoyISO();
    if (hoy === S.ultimoHoy) return;
    if (!S.editandoId && !S.borrador.fechaTocada) S.borrador.fecha = hoy;
    if (A.mesISO(S.calAnio, S.calMes) === S.ultimoHoy.slice(0, 7)) {
      S.calAnio = Number(hoy.slice(0, 4));
      S.calMes = Number(hoy.slice(5, 7));
    }
    if (S.diaSel === S.ultimoHoy) S.diaSel = hoy;
    S.ultimoHoy = hoy;
  }

  A.cargarPrefs = cargarPrefs;
  A.guardarPrefs = guardarPrefs;
  A.cargarEstado = cargarEstado;
  A.guardar = guardar;
  A.ultimaCopiaDanada = ultimaCopiaDanada;
  A.cuentaPreferida = cuentaPreferida;
  A.borradorNuevo = borradorNuevo;
  A.sincronizarDia = sincronizarDia;
})();
