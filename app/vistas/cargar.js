// Pantalla + Cargar: formulario de movimientos (alta y edición).
(function () {
  'use strict';

  var A = window.App = window.App || {};
  var L = window.Logica;
  var S = A.S;
  var esc = A.esc;

  // Si todavía no se eligió nada (o lo elegido ya no existe), la primera opción es un "Elegí…"
  // deshabilitado. Así la app no guarda una cuenta o categoría que el usuario no miró.
  function opcionesCuentas(seleccionada) {
    var hay = S.estado.cuentas.some(function (c) { return c.id === seleccionada; });
    return '<option value="" disabled' + (hay ? '' : ' selected') + '>Elegí una cuenta</option>' +
      S.estado.cuentas.map(function (c) {
        return '<option value="' + c.id + '"' + (c.id === seleccionada ? ' selected' : '') + '>' + esc(c.nombre) + '</option>';
      }).join('');
  }

  function opcionesCategorias(tipo, seleccionada) {
    var lista = S.estado.categorias.filter(function (c) { return c.tipo === tipo; });
    var hay = lista.some(function (c) { return c.id === seleccionada; });
    return '<option value="" disabled' + (hay ? '' : ' selected') + '>Elegí una categoría</option>' +
      lista.map(function (c) {
        return '<option value="' + c.id + '"' + (c.id === seleccionada ? ' selected' : '') + '>' + esc(c.nombre) + '</option>';
      }).join('');
  }

  function vistaCargar() {
    var b = S.borrador;
    var esTransferencia = b.tipo === 'transferencia';

    if (!S.estado.cuentas.length) {
      return '<p class="vacio">Primero agregá al menos una cuenta en <b>Cuentas</b>.</p>';
    }

    var destinoSeleccionado = b.cuentaDestinoId;
    if (!destinoSeleccionado) {
      var origen = b.cuentaId || S.estado.cuentas[0].id;
      var otra = S.estado.cuentas.find(function (c) { return c.id !== origen; });
      destinoSeleccionado = otra ? otra.id : '';
    }

    var tipos = ['gasto', 'ingreso', 'transferencia'].map(function (t) {
      return '<button type="button" data-tipo="' + t + '" class="' + (b.tipo === t ? 'activo' : '') + '">' + A.etiquetaTipo(t) + '</button>';
    }).join('');

    var banner = S.editandoId
      ? '<div class="aviso ok">Editando un movimiento. <button class="mini" type="button" data-accion="cancelar-edicion">Cancelar edición</button></div>'
      : '';

    // Categorías más usadas en los últimos 60 días, para tocar en vez de buscar en la lista.
    var frecuentes = esTransferencia ? [] : L.categoriasFrecuentes(S.estado, b.tipo, L.hoyISO(), 60, 6);
    var chips = frecuentes.length
      ? '<div class="chips" role="group" aria-label="Categorías usadas recientemente">' + frecuentes.map(function (c) {
          return '<button type="button" data-chip="' + c.id + '" class="' + (c.id === b.categoriaId ? 'activo' : '') + '">' + esc(c.nombre) + '</button>';
        }).join('') + '</div>'
      : '';

    var palabras = S.prefs.ocultarMontos ? '' : L.montoEnPalabras(L.parseMonto(b.monto));

    return banner + '<form id="form-mov" data-form="movimiento" class="formulario" autocomplete="off">' +
      '<div class="segmento">' + tipos + '</div>' +

      '<label class="campo grande-campo">Monto (₲)' +
        '<input id="monto" name="monto" class="dinero grande-input" inputmode="numeric" value="' + esc(b.monto) + '">' +
      '</label>' +
      '<div class="monto-palabras" id="monto-palabras" aria-live="polite">' + esc(palabras) + '</div>' +

      (esTransferencia ? '' :
        chips +
        '<label class="campo">Categoría' +
          '<select name="categoriaId">' + opcionesCategorias(b.tipo, b.categoriaId) + '</select>' +
        '</label>') +

      '<label class="campo">' + (esTransferencia ? 'Desde la cuenta' : 'Cuenta') +
        '<select name="cuentaId">' + opcionesCuentas(b.cuentaId) + '</select>' +
      '</label>' +

      (esTransferencia ?
        '<label class="campo">Hacia la cuenta' +
          '<select name="cuentaDestinoId">' + opcionesCuentas(destinoSeleccionado) + '</select>' +
        '</label>' : '') +

      '<label class="campo">Fecha' +
        '<input type="date" name="fecha" value="' + esc(b.fecha) + '">' +
      '</label>' +

      '<div class="segmento">' +
        '<button type="button" data-estado="realizado" class="' + (b.estado === 'realizado' ? 'activo' : '') + '">Realizado</button>' +
        '<button type="button" data-estado="pendiente" class="' + (b.estado === 'pendiente' ? 'activo' : '') + '">Pendiente</button>' +
      '</div>' +

      '<label class="campo">Nota (opcional)' +
        '<input type="text" name="nota" maxlength="200" value="' + esc(b.nota) + '">' +
      '</label>' +
    '</form>' +
    '<div class="barra-guardar">' +
      '<button class="principal" type="submit" form="form-mov">' + (S.editandoId ? 'Guardar cambios' : 'Guardar') + '</button>' +
    '</div>';
  }

  // Lee lo que hay escrito en el formulario de cargar, para no perderlo al cambiar de botón.
  function leerFormulario() {
    var f = document.getElementById('form-mov');
    if (!f) return;
    var e = f.elements;
    var b = S.borrador;
    b.monto = e.monto.value;
    var fechaNueva = e.fecha.value;
    if (fechaNueva && fechaNueva !== b.fecha) {
      b.fecha = fechaNueva;
      b.fechaTocada = true;
    }
    b.nota = e.nota.value;
    if (e.cuentaId) b.cuentaId = e.cuentaId.value;
    if (e.cuentaDestinoId) b.cuentaDestinoId = e.cuentaDestinoId.value;
    if (e.categoriaId) b.categoriaId = e.categoriaId.value;
  }

  // Separa los miles mientras se escribe un monto y deja el cursor en el mismo lugar.
  function formatearCampoMonto(t) {
    var antes = t.selectionStart || 0;
    var digitosAntes = (String(t.value).slice(0, antes).match(/\d/g) || []).length;
    var n = L.parseMonto(t.value);
    var nuevo = n ? L.formatearNumero(n) : '';
    t.value = nuevo;
    var pos = 0;
    var vistos = 0;
    while (pos < nuevo.length && vistos < digitosAntes) {
      if (/\d/.test(nuevo.charAt(pos))) vistos++;
      pos++;
    }
    if (document.activeElement === t) t.setSelectionRange(pos, pos);
    if (t.id === 'monto') {
      var palabras = document.getElementById('monto-palabras');
      if (palabras) palabras.textContent = S.prefs.ocultarMontos ? '' : L.montoEnPalabras(n);
    }
  }

  A.vistaCargar = vistaCargar;
  A.leerFormulario = leerFormulario;
  A.formatearCampoMonto = formatearCampoMonto;
})();
