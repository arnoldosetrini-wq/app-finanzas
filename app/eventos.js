// Listeners de la página. Usa delegación: un solo listener por tipo de evento,
// y cada botón se identifica por sus atributos data-*.
(function () {
  'use strict';

  var A = window.App = window.App || {};
  var S = A.S;

  // Cada data-accion tiene su función. Se llama con el elemento que se tocó.
  var ACCIONES = {
    // Pagos: abrir el formulario de pago (con fecha) de un pendiente o de un mes de un pago fijo.
    'pagar': function (el) { S.pagando = el.getAttribute('data-clave'); S.menuOcurrencia = null; A.render(); },
    'cancelar-pago': function () { S.pagando = null; A.render(); },
    // Flechas del resumen del mes en Inicio.
    'mes-resumen': function (el) { S.mesResumen = el.getAttribute('data-mes'); A.render(); },
    'menu-ocurrencia': function (el) {
      var clave = el.getAttribute('data-clave');
      S.menuOcurrencia = S.menuOcurrencia === clave ? null : clave;
      S.pagando = null;
      A.render();
    },
    'omitir-mes': function (el) { A.omitirMes(el.getAttribute('data-id'), el.getAttribute('data-mes')); },
    'quitar-excepcion': function (el) {
      A.quitarExcepcionUI(el.getAttribute('data-id'), el.getAttribute('data-mes'), el.getAttribute('data-que'));
    },
    // Pagos fijos en Ajustes: abre el formulario de editar, cambiar importe o finalizar.
    'rec-accion': function (el) {
      var id = el.getAttribute('data-id');
      var que = el.getAttribute('data-que');
      S.recAccion = S.recAccion && S.recAccion.id === id && S.recAccion.que === que ? null : { id: id, que: que };
      A.render();
    },
    'rec-borrar': function (el) { A.borrarRecurrenteUI(el.getAttribute('data-id')); },
    'renombrar': function (el) { S.renombrando = el.getAttribute('data-clave'); A.render(); },
    'cancelar-renombrar': function () { S.renombrando = null; A.render(); },
    'editar-nota': function (el) { S.editandoNota = el.getAttribute('data-id'); A.render(); },
    'cancelar-nota': function () { S.editandoNota = null; A.render(); },
    'borrar-mov': function (el) { A.borrarMovimiento(el.getAttribute('data-id')); },
    'borrar-cuenta': function (el) { A.borrarCuenta(el.getAttribute('data-id')); },
    'borrar-categoria': function (el) { A.borrarCategoria(el.getAttribute('data-id')); },
    'borrar-nota': function (el) { A.borrarNota(el.getAttribute('data-id')); },
    'editar': function (el) { A.abrirEdicion(el.getAttribute('data-id')); },
    'cancelar-edicion': function () { A.cancelarEdicion(); },
    'exportar-json': function () { A.exportar('json'); },
    'exportar-csv': function () { A.exportar('csv'); },
    'exportar-ics': function () { A.exportarICS(); },
    'cancelar-importacion': function () { A.cancelarImportacion(); },
    'reiniciar': function () { A.reiniciar(); },
    'descargar-danada': function () { A.descargarCopiaDanada(); },
    'cal-prev': function () { A.moverMes(-1); A.render(); },
    'cal-next': function () { A.moverMes(1); A.render(); },
    'cal-hoy': function () { A.irAHoy(); A.render(); },
    'cal-dia': function (el) { S.diaSel = el.getAttribute('data-fecha'); A.render(); },
    'feriados-prev': function () { S.anioFeriados -= 1; A.render(); },
    'feriados-next': function () { S.anioFeriados += 1; A.render(); },
    'feriado-restaurar': function (el) { A.restaurarFeriadoUI(el.getAttribute('data-nombre')); },
    'feriado-quitar': function (el) { A.quitarFeriadoUI(el.getAttribute('data-fecha'), el.getAttribute('data-nombre')); },
    'ocultar-montos': function () {
      S.prefs.ocultarMontos = !S.prefs.ocultarMontos;
      A.guardarPrefs();
      A.render();
    },
    'mas-movimientos': function () {
      S.limiteMov += A.PASO_LISTA;
      A.actualizarListaMovimientos();
    },
    'deshacer': function () { A.deshacerBorrado(); }
  };

  var SELECTOR = '[data-tab],[data-tipo],[data-estado],[data-filtro],[data-vista],[data-area],[data-chip],[data-accion]';

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest(SELECTOR);
    if (!el) return;

    if (el.hasAttribute('data-tab')) {
      if (S.editandoId && el.getAttribute('data-tab') !== 'cargar') {
        // Salir de la edición sin guardar: se descartan los cambios del formulario.
        S.editandoId = null;
        S.borrador = A.borradorNuevo();
      } else {
        A.leerFormulario();
      }
      S.vista = el.getAttribute('data-tab');
      window.scrollTo(0, 0);
      A.render();
    } else if (el.hasAttribute('data-tipo')) {
      A.leerFormulario();
      S.borrador.tipo = el.getAttribute('data-tipo');
      S.borrador.categoriaId = '';
      if (!S.editandoId) S.borrador.cuentaId = A.cuentaPreferida(S.borrador.tipo);
      A.render();
    } else if (el.hasAttribute('data-estado')) {
      A.leerFormulario();
      S.borrador.estado = el.getAttribute('data-estado');
      A.render();
    } else if (el.hasAttribute('data-chip')) {
      A.leerFormulario();
      S.borrador.categoriaId = el.getAttribute('data-chip');
      A.render();
    } else if (el.hasAttribute('data-vista')) {
      S.vistaMovs = el.getAttribute('data-vista');
      A.render();
    } else if (el.hasAttribute('data-area')) {
      S.areaResumen = el.getAttribute('data-area');
      A.render();
    } else if (el.hasAttribute('data-filtro')) {
      S.filtroMov = el.getAttribute('data-filtro');
      S.limiteMov = A.PASO_LISTA;
      A.render();
    } else {
      var accion = el.getAttribute('data-accion');
      if (Object.prototype.hasOwnProperty.call(ACCIONES, accion)) ACCIONES[accion](el);
    }
  });

  document.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var f = ev.target;
    var tipo = f.getAttribute('data-form');
    if (tipo === 'movimiento') A.guardarMovimiento();
    else if (tipo === 'cuenta') A.guardarCuenta(f);
    else if (tipo === 'saldo') A.guardarSaldo(f);
    else if (tipo === 'categoria') A.guardarCategoria(f);
    else if (tipo === 'presupuesto') A.guardarPresupuesto(f);
    else if (tipo === 'nota') A.guardarNota(f);
    else if (tipo === 'feriado-mover') A.moverFeriadoForm(f);
    else if (tipo === 'feriado-agregar') A.agregarFeriadoForm(f);
    else if (tipo === 'pagar') A.confirmarPago(f);
    else if (tipo === 'monto-mes') A.montoMesForm(f);
    else if (tipo === 'rec-nuevo') A.nuevoRecurrente(f);
    else if (tipo === 'rec-editar') A.editarRecurrenteForm(f);
    else if (tipo === 'rec-importe') A.importeRecurrenteForm(f);
    else if (tipo === 'rec-finalizar') A.finalizarRecurrenteForm(f);
    else if (tipo === 'renombrar') A.renombrarForm(f);
    else if (tipo === 'editar-nota') A.editarNotaForm(f);
    else if (tipo === 'abrir-cifrado') A.abrirCifrado(f);
  });

  // Buscador de movimientos: solo cambia la lista, así el campo no pierde el foco.
  // Los montos se formatean mientras se escriben.
  document.addEventListener('input', function (ev) {
    var t = ev.target;
    if (t.name === 'buscar') {
      S.busqueda = t.value;
      S.limiteMov = A.PASO_LISTA;
      A.actualizarListaMovimientos();
      return;
    }
    if (t.classList && t.classList.contains('dinero')) A.formatearCampoMonto(t);
  });

  document.addEventListener('change', function (ev) {
    var input = ev.target;
    if (input.name === 'mes' && input.tagName === 'SELECT') {
      S.mesFiltro = input.value;
      S.limiteMov = A.PASO_LISTA;
      A.actualizarListaMovimientos();
      return;
    }
    if (input.id !== 'archivo' || !input.files || !input.files[0]) return;
    A.importarArchivo(input);
  });

  // Al volver a la app (por ejemplo, desde otra aplicación del celular) se redibuja solo si cambió el día,
  // para que "hoy" sea correcto. Si no cambió, no se redibuja: así no se pierde lo que se estaba escribiendo.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    if (window.Logica.hoyISO() === S.ultimoHoy) return;
    A.leerFormulario();
    A.render();
  });
})();
