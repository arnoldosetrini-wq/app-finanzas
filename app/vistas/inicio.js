// Pantalla Inicio: lo que se puede gastar, pagos pendientes, resumen del mes y saldos.
(function () {
  'use strict';

  var A = window.App = window.App || {};
  var L = window.Logica;
  var S = A.S;
  var esc = A.esc, fmt = A.fmt, signado = A.signado, signadoNeto = A.signadoNeto;

  // Una fila de "Próximos pagos": un gasto pendiente cargado o un mes de un pago fijo (m.ocurrencia).
  function filaPago(m, hoy) {
    var clave = m.ocurrencia ? 'rec|' + m.recurrenciaId + '|' + m.mesPrevisto : 'mov|' + m.id;
    var claveMenu = m.recurrenciaId + '|' + m.mesPrevisto;
    var titulo = m.ocurrencia
      ? esc(m.nombre) + ' <span class="chip">pago fijo</span>' + (m.situacion === 'parcial' ? ' <span class="chip">falta</span>' : '')
      : esc(A.nombreCategoria(m.categoriaId));
    var acciones;
    if (S.pagando === clave) {
      acciones = A.formPago(clave, 'gasto', m.ocurrencia ? m.monto : null);
    } else if (m.ocurrencia && S.menuOcurrencia === claveMenu) {
      acciones = '<div class="acciones">' +
          '<button class="mini" type="button" data-accion="omitir-mes" data-id="' + esc(m.recurrenciaId) + '" data-mes="' + esc(m.mesPrevisto) + '">Este mes no se paga</button>' +
          '<button class="mini" type="button" data-accion="menu-ocurrencia" data-clave="' + esc(claveMenu) + '">Cerrar</button>' +
        '</div>' +
        '<form class="inline" data-form="monto-mes" data-id="' + esc(m.recurrenciaId) + '" data-mes="' + esc(m.mesPrevisto) + '">' +
          '<label class="sub">Este mes es otro monto <input class="dinero chico" name="monto" inputmode="numeric" value="' + L.formatearNumero(m.monto) + '"></label>' +
          '<button class="mini" type="submit">OK</button>' +
        '</form>';
    } else {
      acciones = '<div class="acciones">' + A.botonPagar(clave, 'gasto') +
        (m.ocurrencia ? '<button class="mini" type="button" data-accion="menu-ocurrencia" data-clave="' + esc(claveMenu) + '" aria-label="Más opciones de este mes">Más…</button>' : '') +
      '</div>';
    }
    return '<li class="pend">' +
      '<div class="fila-mov">' +
        '<div class="izq">' +
          '<div class="titulo">' + titulo + '</div>' +
          '<div class="sub">' + A.fechaCorta(m.fecha) + ' · ' + esc(A.nombreCuenta(m.cuentaId)) + ' · ' + A.textoPlazo(m.fecha, hoy) + '</div>' +
        '</div>' +
        '<div class="derecha"><b class="gasto">' + signado(m.monto, '−') + '</b></div>' +
      '</div>' +
      acciones +
    '</li>';
  }

  // Notas de los próximos 7 días (si hay).
  function vistaNotasProximas(hoy) {
    var notas = L.notasProximas(S.estado, hoy, 7);
    if (!notas.length) return '';
    return '<h2>Notas de los próximos días</h2><ul class="lista">' + notas.map(function (n) {
      return '<li><div class="fila-mov"><div class="izq">' +
        '<div class="sub">' + esc(A.fechaLarga(n.fecha)) + (n.fecha === hoy ? ' · hoy' : '') + '</div>' +
        '<div class="texto-nota">' + esc(n.texto) + '</div>' +
      '</div></div></li>';
    }).join('') + '</ul>';
  }

  // Transferencias pendientes (si hay), en su propia lista, con el botón "Hecha".
  function vistaTransferenciasPendientes(hoy) {
    var lista = L.transferenciasPendientes(S.estado);
    if (!lista.length) return '';
    return '<h2>Transferencias pendientes</h2><ul class="lista">' + lista.map(function (m) {
      var clave = 'mov|' + m.id;
      return '<li class="pend"><div class="fila-mov"><div class="izq">' +
          '<div class="titulo">' + esc(A.nombreCuenta(m.cuentaId)) + ' → ' + esc(A.nombreCuenta(m.cuentaDestinoId)) + '</div>' +
          '<div class="sub">' + A.fechaCorta(m.fecha) + (m.nota ? ' · ' + esc(m.nota) : '') + ' · ' + A.textoPlazo(m.fecha, hoy) + '</div>' +
        '</div><div class="derecha"><b>' + fmt(m.monto) + '</b></div></div>' +
        (S.pagando === clave ? A.formPago(clave, 'transferencia') : '<div class="acciones">' + A.botonPagar(clave, 'transferencia') + '</div>') +
      '</li>';
    }).join('') + '</ul>';
  }

  // Texto "↑ 12 % vs. noviembre" con la variación del mes frente al anterior.
  function variacionTexto(actual, anterior, nombreAnterior) {
    var v = L.variacionPorcentual(actual, anterior);
    if (v === null) return '';
    var flecha = v > 0 ? '↑' : (v < 0 ? '↓' : '=');
    return '<span class="variacion">' + flecha + ' ' + Math.abs(v) + ' % vs. ' + esc(nombreAnterior) + '</span>';
  }

  function barrasCategorias(mes) {
    if (!mes.gastosCategorias.length) {
      return '<p class="ayuda">No hay gastos este mes en esta área.</p>';
    }
    return mes.gastosCategorias.map(function (c) {
      var pct = mes.gastos ? Math.round((c.monto / mes.gastos) * 100) : 0;
      return '<div class="cat-fila">' +
        '<div class="cat-cab"><span>' + esc(c.nombre) + '</span><b>' + fmt(c.monto) + ' · ' + pct + ' %</b></div>' +
        '<div class="cat-barra" aria-hidden="true"><div style="width:' + pct + '%"></div></div>' +
      '</div>';
    }).join('');
  }

  function botonArea(valor, texto) {
    return '<button type="button" data-area="' + valor + '" class="' + (S.areaResumen === valor ? 'activo' : '') + '">' + texto + '</button>';
  }

  function vistaPresupuestos(mes) {
    var items = L.estadoPresupuestos(S.estado, mes);
    if (!items.length) {
      return '<p class="ayuda">Todavía no tenés presupuestos. Ponelos en <b>Ajustes</b>, en cada categoría de gasto.</p>';
    }
    return '<section class="tarjeta">' + items.map(function (p) {
      var ancho = Math.min(p.proporcion, 1) * 100;
      var detalle = p.situacion === 'excedido'
        ? '<span class="rojo">Excedido en ' + fmt(-p.restante) + '</span>'
        : fmt(p.restante) + ' disponibles';
      return '<div class="presupuesto ' + p.situacion + '">' +
        '<div class="fila-pres"><span>' + esc(p.nombre) + '</span>' +
          '<b>' + fmt(p.gastado) + ' de ' + fmt(p.presupuesto) + '</b></div>' +
        '<div class="barra"><div style="width:' + ancho.toFixed(0) + '%"></div></div>' +
        '<div class="sub">' + detalle + '</div>' +
      '</div>';
    }).join('') + '</section>';
  }

  function vistaInicio() {
    var hoy = L.hoyISO();
    var mesActual = hoy.slice(0, 7);
    var dis = L.resumenDisponible(S.estado, hoy);
    var pe = L.resumenPendientes(S.estado, hoy, 30);
    var cu = L.resumenCuentas(S.estado);
    var area = S.areaResumen === 'todo' ? null : S.areaResumen;
    var mes = L.resumenMes(S.estado, mesActual, area);
    var mesPrev = L.resumenMes(S.estado, L.mesAnterior(mesActual), area);
    var nombreAnterior = A.nombreSoloMes(Number(mesPrev.mes.slice(5, 7)));
    var proximos = pe.vencidos.concat(pe.proximos).slice(0, 6);
    var negativo = dis.podesGastar < 0;

    var primerPaso = '';
    var sinMovimientos = S.estado.movimientos.length === 0;
    var saldosEnCero = S.estado.cuentas.every(function (c) { return !c.saldoInicial; });
    if (sinMovimientos && saldosEnCero) {
      primerPaso = '<div class="tarjeta"><b>Primer paso:</b> en <b>Cuentas</b> poné el saldo actual de cada banco. ' +
        'Después cargá tus gastos e ingresos con <b>+ Cargar</b>.</div>';
    }

    // Recordatorio: más de 7 días sin respaldo y con cambios desde entonces.
    var rec = L.recordatorioRespaldo(S.prefs.ultimoRespaldo, S.prefs.cambiosDesde, hoy, 7);
    var recordatorio = rec
      ? '<section class="tarjeta alerta recordatorio" role="status">' +
          '<b>' + (rec.nunca
            ? 'Hace ' + rec.dias + ' días que cargás datos sin ningún respaldo'
            : 'Hace ' + rec.dias + ' días que no hacés un respaldo') + '</b>' +
          '<div class="sub">Si perdés o cambiás el celular, el respaldo es la única copia de tus datos.</div>' +
          '<button class="secundario" type="button" data-accion="exportar-json">Descargar respaldo</button>' +
        '</section>'
      : '';

    var top = mes.gastosCategorias.length ? barrasCategorias(mes) : '';

    var cuentas = cu.cuentas.map(function (c) {
      return '<div class="fila"><span>' + esc(c.nombre) + (c.ahorro ? ' <span class="chip">ahorro</span>' : '') + '</span><b>' + fmt(c.saldo) + '</b></div>';
    }).join('');

    return primerPaso + recordatorio +
      '<section class="tarjeta destacada' + (negativo ? ' negativo' : '') + '">' +
        '<div class="etiqueta">Podés gastar</div>' +
        '<div class="grande">' + fmt(dis.podesGastar) + '</div>' +
        '<div class="sub">Disponible ' + fmt(dis.disponible) + ' − pagos pendientes ' + fmt(dis.pendiente) + '</div>' +
        (negativo ? '<div class="sub"><b>Te faltan ' + fmt(-dis.podesGastar) + ' para cubrir lo pendiente.</b></div>' : '') +
      '</section>' +
      '<div class="cuadricula3">' +
        '<div class="tarjeta' + (pe.vencidos.length ? ' alerta' : '') + '">' +
          '<div class="etiqueta">Vencidos</div>' +
          '<div class="mediano gasto">' + signado(pe.totalVencidos, '−') + '</div>' +
          '<div class="sub">' + pe.vencidos.length + ' pago(s)</div>' +
        '</div>' +
        '<div class="tarjeta">' +
          '<div class="etiqueta">Próx. 30 días</div>' +
          '<div class="mediano">' + signado(pe.totalProximos, '−') + '</div>' +
          '<div class="sub">' + pe.proximos.length + ' pago(s)</div>' +
        '</div>' +
        '<div class="tarjeta">' +
          '<div class="etiqueta">Por cobrar</div>' +
          '<div class="mediano ingreso">' + signado(pe.totalCobros, '+') + '</div>' +
          '<div class="sub">' + pe.cobros.length + ' cobro(s), aparte</div>' +
        '</div>' +
      '</div>' +

      '<h2>Próximos pagos</h2>' +
      (proximos.length
        ? '<ul class="lista">' + proximos.map(function (m) { return filaPago(m, hoy); }).join('') + '</ul>' +
          (pe.vencidos.length + pe.proximos.length > proximos.length
            ? '<p class="ayuda">Hay ' + (pe.vencidos.length + pe.proximos.length - proximos.length) +
              ' más. Los ves en Movimientos, con el filtro Pendientes.</p>'
            : '')
        : '<p class="vacio">No tenés pagos pendientes. ✔</p>') +
      (pe.pagos.some(function (m) { return m.fecha >= hoy; })
        ? '<button class="secundario" type="button" data-accion="exportar-ics">Agregar vencimientos al calendario</button>'
        : '') +
      vistaTransferenciasPendientes(hoy) +
      vistaNotasProximas(hoy) +

      '<h2>Este mes · ' + esc(A.nombreMes(Number(mesActual.slice(0, 4)), Number(mesActual.slice(5, 7)))) + '</h2>' +
      '<div class="segmento" role="group" aria-label="Ver el resumen de">' +
        botonArea('personal', 'Personal') + botonArea('proyecta', 'PROYECTA') + botonArea('todo', 'Todo') +
      '</div>' +
      '<section class="tarjeta">' +
        '<div class="fila"><span>Ingresos</span><span class="derecha"><b class="ingreso">' + signado(mes.ingresos, '+') + '</b>' +
          variacionTexto(mes.ingresos, mesPrev.ingresos, nombreAnterior) + '</span></div>' +
        '<div class="fila"><span>Gastos</span><span class="derecha"><b class="gasto">' + signado(mes.gastos, '−') + '</b>' +
          variacionTexto(mes.gastos, mesPrev.gastos, nombreAnterior) + '</span></div>' +
        '<div class="fila"><span>Resultado</span><span class="derecha"><b>' + signadoNeto(mes.neto) + '</b>' +
          variacionTexto(mes.neto, mesPrev.neto, nombreAnterior) + '</span></div>' +
        (top ? '<div class="sub" style="margin-top:14px">Gastos por categoría</div>' + top : '') +
      '</section>' +

      '<h2>Presupuesto del mes</h2>' +
      vistaPresupuestos(mesActual) +

      '<h2>Cuentas</h2>' +
      '<section class="tarjeta">' +
        '<div class="fila"><span>Total en cuentas</span><b>' + fmt(cu.total) + '</b></div>' +
        '<div class="fila"><span>Ahorro (no cuenta como disponible)</span><b>' + fmt(cu.ahorro) + '</b></div>' +
        (cuentas || '<p class="vacio">Todavía no hay cuentas.</p>') +
      '</section>';
  }

  A.vistaInicio = vistaInicio;
  A.vistaPresupuestos = vistaPresupuestos;
})();
