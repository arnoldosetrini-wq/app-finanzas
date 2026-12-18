// Dibuja la pantalla actual. Cada cambio vuelve a armar el contenido completo.
(function () {
  'use strict';

  var A = window.App = window.App || {};
  var S = A.S;

  function actualizarBotonOjo() {
    var b = document.getElementById('btn-ojo');
    if (!b) return;
    b.classList.toggle('activo', S.prefs.ocultarMontos);
    b.setAttribute('aria-pressed', String(S.prefs.ocultarMontos));
    b.setAttribute('aria-label', S.prefs.ocultarMontos ? 'Mostrar montos' : 'Ocultar montos');
  }

  var TITULOS = { movimientos: 'Movimientos', cargar: 'Cargar', cuentas: 'Cuentas', ajustes: 'Ajustes' };

  function actualizarTitulo() {
    var t = document.getElementById('titulo');
    var s = document.getElementById('subtitulo');
    if (!t || !s) return;
    if (S.vista === 'inicio') {
      var f = A.fechaLarga(window.Logica.hoyISO());
      t.textContent = f.charAt(0).toUpperCase() + f.slice(1);
      s.textContent = 'Montos en guaraníes';
    } else {
      t.textContent = TITULOS[S.vista] || 'Control financiero';
      s.textContent = 'Control financiero';
    }
  }

  function avisarError(texto) {
    S.aviso = { tipo: 'error', texto: texto };
    render();
  }

  function render() {
    A.sincronizarDia();
    document.querySelectorAll('nav.tabs [data-tab]').forEach(function (b) {
      var activo = b.getAttribute('data-tab') === S.vista;
      b.classList.toggle('activo', activo);
      if (activo) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    actualizarBotonOjo();
    actualizarTitulo();
    var caja = document.getElementById('contenido');

    // Datos de una versión más nueva: no se muestra nada que se pueda cambiar.
    if (S.bloqueo) {
      caja.innerHTML = '<div class="aviso error" role="alert">' + A.esc(S.bloqueo) + ' Para no pisarlos, la app no muestra ni guarda nada. ' +
        'Recargá la página con conexión a internet y volvé a abrirla.</div>';
      return;
    }

    var vistas = {
      inicio: A.vistaInicio,
      movimientos: A.vistaMovimientos,
      cargar: A.vistaCargar,
      cuentas: A.vistaCuentas,
      ajustes: A.vistaAjustes
    };
    var contenido;
    try {
      contenido = vistas[S.vista]();
    } catch (e) {
      // Si una pantalla falla, la app no queda en blanco: se avisa y se puede volver a Inicio.
      console.error('No se pudo dibujar la pantalla "' + S.vista + '":', e);
      contenido = '<div class="aviso error" role="alert">No se pudo mostrar esta pantalla.</div>' +
        '<button class="principal" type="button" data-tab="inicio">Volver a Inicio</button>';
    }
    var msg = '';
    if (S.aviso) {
      msg = '<div class="aviso ' + S.aviso.tipo + '" role="status">' + A.esc(S.aviso.texto) + '</div>';
      S.aviso = null;
    }
    if (S.deshacer) {
      msg += '<div class="aviso ok deshacer" role="status"><span>' + A.esc(S.deshacer.texto) + '</span>' +
        '<button class="mini" type="button" data-accion="deshacer">Deshacer</button></div>';
    }
    caja.innerHTML = msg + contenido;
    if (S.enfocarMonto) {
      S.enfocarMonto = false;
      var campo = document.querySelector('#form-mov [name="monto"]');
      if (campo) campo.focus();
    }
  }

  A.render = render;
  A.avisarError = avisarError;
  A.actualizarBotonOjo = actualizarBotonOjo;
})();
