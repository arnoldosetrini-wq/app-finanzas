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

  function avisarError(texto) {
    S.aviso = { tipo: 'error', texto: texto };
    render();
  }

  function render() {
    A.sincronizarDia();
    document.querySelectorAll('nav.tabs [data-tab]').forEach(function (b) {
      b.classList.toggle('activo', b.getAttribute('data-tab') === S.vista);
    });
    actualizarBotonOjo();
    var vistas = {
      inicio: A.vistaInicio,
      movimientos: A.vistaMovimientos,
      cargar: A.vistaCargar,
      cuentas: A.vistaCuentas,
      ajustes: A.vistaAjustes
    };
    var contenido = vistas[S.vista]();
    var msg = '';
    if (S.aviso) {
      msg = '<div class="aviso ' + S.aviso.tipo + '" role="status">' + A.esc(S.aviso.texto) + '</div>';
      S.aviso = null;
    }
    if (S.deshacer) {
      msg += '<div class="aviso ok deshacer" role="status"><span>' + A.esc(S.deshacer.texto) + '</span>' +
        '<button class="mini" type="button" data-accion="deshacer">Deshacer</button></div>';
    }
    document.getElementById('contenido').innerHTML = msg + contenido;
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
