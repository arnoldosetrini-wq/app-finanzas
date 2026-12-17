// Pantalla Movimientos: lista (con búsqueda, filtros y "Ver más") y el selector Lista | Calendario.
(function () {
  'use strict';

  var A = window.App = window.App || {};
  var L = window.Logica;
  var S = A.S;
  var esc = A.esc, fmt = A.fmt, signadoNeto = A.signadoNeto;

  // Una fila de movimiento, con sus botones. También la usa el calendario.
  function filaMovimiento(m) {
    var esTransferencia = m.tipo === 'transferencia';
    var titulo = esTransferencia ? 'Transferencia' : A.nombreCategoria(m.categoriaId);
    var cuentas = esTransferencia
      ? esc(A.nombreCuenta(m.cuentaId)) + ' → ' + esc(A.nombreCuenta(m.cuentaDestinoId))
      : esc(A.nombreCuenta(m.cuentaId));
    var signo = m.tipo === 'ingreso' ? '+' : (m.tipo === 'gasto' ? '−' : '');
    var clase = m.tipo === 'ingreso' ? 'ingreso' : (m.tipo === 'gasto' ? 'gasto' : '');
    var pendiente = m.estado === 'pendiente';
    var clavePago = 'mov|' + m.id;
    // "Pagado el 17/12, vencía el 10/12" cuando se pagó otro día que el del vencimiento.
    var pagoTexto = !pendiente && m.fechaVencimiento && m.fechaVencimiento !== m.fecha
      ? '<div class="sub">' + A.palabraPago(m.tipo) + ' el ' + A.fechaCorta(m.fecha) + ', vencía el ' + A.fechaCorta(m.fechaVencimiento) +
        (m.mesPrevisto ? ' (cuota de ' + esc(A.mesCorto(m.mesPrevisto)) + ')' : '') + '</div>'
      : (m.mesPrevisto ? '<div class="sub">Cuota de ' + esc(A.mesCorto(m.mesPrevisto)) + '</div>' : '');

    return '<li class="' + (pendiente ? 'pend' : '') + '">' +
      '<div class="fila-mov">' +
        '<div class="izq">' +
          '<div class="titulo">' + esc(titulo) + (pendiente ? ' <span class="chip">pendiente</span>' : '') +
            (m.recurrenciaId ? ' <span class="chip">pago fijo</span>' : '') + '</div>' +
          '<div class="sub">' + cuentas + (m.nota ? ' · ' + esc(m.nota) : '') + '</div>' +
          pagoTexto +
        '</div>' +
        '<div class="derecha">' +
          '<b class="' + clase + '">' + signo + fmt(m.monto) + '</b>' +
        '</div>' +
      '</div>' +
      (pendiente && S.pagando === clavePago
        ? A.formPago(clavePago, m.tipo)
        : '<div class="acciones">' +
            (pendiente ? A.botonPagar(clavePago, m.tipo) : '') +
            '<button class="mini" data-accion="editar" data-id="' + m.id + '">Editar</button>' +
            '<button class="mini peligro" data-accion="borrar-mov" data-id="' + m.id + '">Borrar</button>' +
          '</div>') +
    '</li>';
  }

  // Solo la lista (sin los filtros), para actualizarla sin perder el foco del buscador.
  function htmlListaMovimientos() {
    var filtrados = L.buscarMovimientos(S.estado, {
      texto: S.busqueda,
      mes: S.mesFiltro,
      soloPendientes: S.filtroMov === 'pendientes'
    });
    if (!filtrados.length) {
      var filtrando = S.busqueda || S.mesFiltro;
      return '<p class="vacio">' + (filtrando
        ? 'No hay movimientos que coincidan con la búsqueda.'
        : (S.filtroMov === 'pendientes'
          ? 'No hay pendientes. ✔'
          : 'Todavía no hay movimientos. Tocá “+ Cargar” para agregar el primero.')) + '</p>';
    }

    var visibles = filtrados.slice(0, S.limiteMov);
    var grupos = {};
    var orden = [];
    visibles.forEach(function (m) {
      if (!grupos[m.fecha]) {
        grupos[m.fecha] = [];
        orden.push(m.fecha);
      }
      grupos[m.fecha].push(m);
    });

    var html = '';
    orden.forEach(function (f) {
      html += '<h3 class="fecha"><span>' + esc(A.fechaLarga(f)) + '</span><b>' +
          signadoNeto(L.netoRealizado(grupos[f])) + '</b></h3>' +
        '<ul class="lista">' + grupos[f].map(filaMovimiento).join('') + '</ul>';
    });
    html += '<p class="ayuda">Mostrando ' + visibles.length + ' de ' + filtrados.length + '.</p>';
    if (filtrados.length > visibles.length) {
      var quedan = filtrados.length - visibles.length;
      html += '<button class="secundario" type="button" data-accion="mas-movimientos">Ver ' +
        Math.min(A.PASO_LISTA, quedan) + ' más</button>';
    }
    return html;
  }

  function actualizarListaMovimientos() {
    var el = document.getElementById('lista-movimientos');
    if (el) el.innerHTML = htmlListaMovimientos();
  }

  function vistaListaMovimientos() {
    var meses = L.mesesConMovimientos(S.estado);
    var opcionesMes = '<option value="">Todos los meses</option>' + meses.map(function (mm) {
      var p = A.partes(mm + '-01');
      return '<option value="' + mm + '"' + (mm === S.mesFiltro ? ' selected' : '') + '>' + esc(A.nombreMes(p[0], p[1])) + '</option>';
    }).join('');

    return '<div class="segmento">' +
        '<button data-filtro="todos" class="' + (S.filtroMov === 'todos' ? 'activo' : '') + '">Todos</button>' +
        '<button data-filtro="pendientes" class="' + (S.filtroMov === 'pendientes' ? 'activo' : '') + '">Pendientes</button>' +
      '</div>' +
      '<label class="campo">Buscar' +
        '<input type="search" name="buscar" value="' + esc(S.busqueda) + '" placeholder="Nota, categoría o cuenta" autocomplete="off">' +
      '</label>' +
      '<label class="campo">Mes<select name="mes">' + opcionesMes + '</select></label>' +
      '<div id="lista-movimientos">' + htmlListaMovimientos() + '</div>';
  }

  function vistaMovimientos() {
    var selector = '<div class="segmento">' +
      '<button data-vista="lista" class="' + (S.vistaMovs === 'lista' ? 'activo' : '') + '">Lista</button>' +
      '<button data-vista="calendario" class="' + (S.vistaMovs === 'calendario' ? 'activo' : '') + '">Calendario</button>' +
    '</div>';
    return selector + (S.vistaMovs === 'calendario' ? A.vistaCalendario() : vistaListaMovimientos());
  }

  A.filaMovimiento = filaMovimiento;
  A.htmlListaMovimientos = htmlListaMovimientos;
  A.actualizarListaMovimientos = actualizarListaMovimientos;
  A.vistaMovimientos = vistaMovimientos;
})();
