// Pantalla Inicio: cuánto podés gastar, qué hay que pagar, cómo va el mes y dónde está la plata.
(function () {
  'use strict';

  var A = window.App = window.App || {};
  var L = window.Logica;
  var S = A.S;
  var esc = A.esc, fmt = A.fmt, signado = A.signado;

  var MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var DIAS_PROYECCION = 30;

  function dosCifras(n) { return (n < 10 ? '0' : '') + n; }

  // "17 de enero"
  function diaYMes(iso) {
    var p = A.partes(iso);
    return p[2] + ' de ' + A.nombreSoloMes(p[1]).toLowerCase();
  }

  function diasDesde(desde, hasta) {
    var a = A.partes(desde), b = A.partes(hasta);
    return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
  }

  // Columna de la fecha en "A pagar": el día grande y el mes abajo.
  function columnaFecha(iso, vencido) {
    var p = A.partes(iso);
    return '<div class="dia-col' + (vencido ? ' vencido' : '') + '" aria-hidden="true"><b>' + dosCifras(p[2]) + '</b><span>' + MESES_CORTOS[p[1] - 1] + '</span></div>';
  }

  // ---------- Tarjeta principal ----------

  // Gráfico escalonado del disponible: arranca hoy y baja con cada pago hasta 'hasta'.
  function graficoSaldo(proy, hoy) {
    if (!proy.pasos.length) return '';
    var ancho = 300, alto = 64, arriba = 6, abajo = 56;
    var max = proy.inicio, min = Math.min(proy.minimo, proy.fin);
    if (min > 0) min = Math.max(0, min - (max - min) * 0.35);
    var rango = max - min || 1;
    function y(v) { return (arriba + (max - v) / rango * (abajo - arriba)).toFixed(1); }
    function x(f) { return (Math.min(diasDesde(hoy, f), proy.dias) / proy.dias * ancho).toFixed(1); }
    var d = 'M0,' + y(proy.inicio);
    proy.pasos.forEach(function (p) { d += ' H' + x(p.fecha) + ' V' + y(p.saldo); });
    d += ' H' + ancho;
    var cero = min < 0 ? '<line x1="0" x2="' + ancho + '" y1="' + y(0) + '" y2="' + y(0) + '" class="cero"/>' : '';
    var mitad = L.sumarDias(hoy, Math.round(proy.dias / 2));
    return '<div class="saldo-graf">' +
      '<div class="saldo-graf-cab"><span>Tu saldo, día a día</span><span>' + fmt(proy.fin) + '</span></div>' +
      '<svg viewBox="0 0 ' + ancho + ' ' + alto + '" preserveAspectRatio="none" role="img" aria-label="El disponible baja de ' +
        esc(fmt(proy.inicio)) + ' a ' + esc(fmt(proy.fin)) + ' en los próximos ' + proy.dias + ' días">' +
        '<path class="area" d="' + d + ' V' + alto + ' H0 Z"/>' + cero +
        '<path class="linea" d="' + d + '"/>' +
      '</svg>' +
      '<div class="saldo-graf-pie"><span>hoy</span><span>' + esc(diaYMes(mitad)) + '</span><span>' + esc(diaYMes(proy.hasta)) + '</span></div>' +
    '</div>';
  }

  function tarjetaPrincipal(dis, proy, cu, hoy) {
    var negativo = dis.podesGastar < 0;
    return '<section class="hero' + (negativo ? ' negativo' : '') + '">' +
      '<div class="hero-etiqueta">Podés gastar</div>' +
      '<div class="hero-monto">' + fmt(dis.podesGastar) + '</div>' +
      '<div class="hero-sub">' + (negativo
        ? '<b>Te faltan ' + fmt(-dis.podesGastar) + ' para cubrir lo pendiente hasta el ' + esc(diaYMes(proy.hasta)) + '.</b>'
        : 'Después de pagar todo lo pendiente hasta el ' + esc(diaYMes(proy.hasta)) + '.') + '</div>' +
      graficoSaldo(proy, hoy) +
      '<div class="hero-pie">' +
        '<div><span>Disponible</span><b>' + fmt(dis.disponible) + '</b></div>' +
        '<div><span>Pendiente</span><b>' + signado(dis.pendiente, '−') + '</b></div>' +
        '<div><span>Ahorro aparte</span><b>' + fmt(cu.ahorro) + '</b></div>' +
      '</div>' +
    '</section>';
  }

  function cajitas(pe) {
    function caja(clase, etiqueta, monto, detalle) {
      return '<div class="cajita ' + clase + '"><div class="etiqueta">' + etiqueta + '</div>' +
        '<div class="mediano">' + monto + '</div><div class="sub">' + detalle + '</div></div>';
    }
    var n = function (k, uno, varios) { return k + ' ' + (k === 1 ? uno : varios); };
    return '<div class="cajitas">' +
      caja(pe.vencidos.length ? 'alerta' : '', 'Vencidos', signado(pe.totalVencidos, '−'), n(pe.vencidos.length, 'pago', 'pagos')) +
      caja('', 'Próx. 30 días', signado(pe.totalProximos, '−'), n(pe.proximos.length, 'pago', 'pagos')) +
      caja('cobro', 'Por cobrar', signado(pe.totalCobros, '+'), n(pe.cobros.length, 'cobro', 'cobros')) +
    '</div>';
  }

  // ---------- A pagar ----------

  // Un pago: un gasto pendiente cargado o un mes de un pago fijo (m.ocurrencia). 'queda' es el
  // disponible que te queda después de pagarlo (y todo lo anterior).
  function filaPago(m, hoy, queda) {
    var clave = m.ocurrencia ? 'rec|' + m.recurrenciaId + '|' + m.mesPrevisto : 'mov|' + m.id;
    var claveMenu = m.recurrenciaId + '|' + m.mesPrevisto;
    var vencido = m.fecha < hoy;
    var nombre = m.ocurrencia ? m.nombre : A.nombreCategoria(m.categoriaId);
    var titulo = '<span class="ico" aria-hidden="true">' + A.icono(nombre) + '</span>' + esc(nombre) +
      (m.ocurrencia ? ' <span class="chip">pago fijo</span>' : '') +
      (m.situacion === 'parcial' ? ' <span class="chip">falta</span>' : '');
    var acciones, botones = '';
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
    } else if (m.ocurrencia) {
      // Pago fijo: "Pagado" y "Más…" van en su propio renglón para no apretar el nombre.
      acciones = '<div class="acciones">' + A.botonPagar(clave, 'gasto') +
        '<button class="mini" type="button" data-accion="menu-ocurrencia" data-clave="' + esc(claveMenu) + '" aria-label="Más opciones de este mes">Más…</button>' +
      '</div>';
    } else {
      acciones = '';
      botones = '<div class="acciones">' + A.botonPagar(clave, 'gasto') + '</div>';
    }
    return '<li class="pend' + (vencido ? ' vencido' : '') + '">' +
      '<div class="fila-pago">' + columnaFecha(m.fecha, vencido) +
        '<div class="izq">' +
          '<div class="titulo">' + titulo + '</div>' +
          '<div class="sub">' + A.textoPlazo(m.fecha, hoy) + ' · ' + esc(A.nombreCuenta(m.cuentaId)) +
            (m.nota ? ' · ' + esc(m.nota) : '') + '</div>' +
        '</div>' +
        '<div class="derecha"><b class="gasto">' + signado(m.monto, '−') + '</b>' +
          '<div class="queda' + (queda < 0 ? ' rojo' : '') + '">queda ' + fmt(queda) + '</div>' + botones + '</div>' +
      '</div>' +
      acciones +
    '</li>';
  }

  // Un cobro pendiente: no cuenta en el saldo hasta que se cobra.
  function filaCobro(m, hoy) {
    var clave = 'mov|' + m.id;
    var nombre = A.nombreCategoria(m.categoriaId);
    return '<li class="cobro">' +
      '<div class="fila-pago">' + columnaFecha(m.fecha, false) +
        '<div class="izq">' +
          '<div class="titulo"><span class="ico" aria-hidden="true">' + A.icono(nombre) + '</span>' + esc(nombre) + '</div>' +
          '<div class="sub">por cobrar · ' + esc(A.nombreCuenta(m.cuentaId)) + (m.nota ? ' · ' + esc(m.nota) : '') + '</div>' +
        '</div>' +
        '<div class="derecha"><b class="ingreso">' + signado(m.monto, '+') + '</b><div class="queda">no cuenta en el saldo</div>' +
          (S.pagando === clave ? '' : '<div class="acciones">' + A.botonPagar(clave, 'ingreso') + '</div>') + '</div>' +
      '</div>' +
      (S.pagando === clave ? A.formPago(clave, 'ingreso') : '') +
    '</li>';
  }

  function vistaAPagar(pe, proy, hoy) {
    var limite = proy.hasta;
    var filas = proy.pasos.map(function (p) { return { fecha: p.fecha, orden: 0, html: function () { return filaPago(p.mov, hoy, p.saldo); } }; })
      .concat(pe.cobros.filter(function (m) { return m.fecha <= limite; }).map(function (m) {
        return { fecha: m.fecha < hoy ? hoy : m.fecha, orden: 1, html: function () { return filaCobro(m, hoy); } };
      }));
    // Mismo orden que la proyección; los cobros van después de los pagos del mismo día.
    filas.sort(function (a, b) { return a.fecha < b.fecha ? -1 : (a.fecha > b.fecha ? 1 : a.orden - b.orden); });
    var visibles = filas.slice(0, 8);
    var cab = '<div class="cab-seccion"><h2>A pagar</h2>' +
      (proy.pasos.length ? '<span class="sub">' + proy.pasos.length + (proy.pasos.length === 1 ? ' pago · ' : ' pagos · ') + signado(proy.inicio - proy.fin, '−') + '</span>' : '') +
    '</div>';
    if (!filas.length) return cab + '<p class="vacio">No tenés pagos pendientes. ✔</p>';
    var resto = filas.length - visibles.length;
    return cab + '<ul class="lista">' + visibles.map(function (f) { return f.html(); }).join('') + '</ul>' +
      (resto > 0 ? '<p class="ayuda">Hay ' + resto + ' más. Los ves en Movimientos, con el filtro Pendientes.</p>' : '') +
      (pe.pagos.some(function (m) { return m.fecha >= hoy; })
        ? '<button class="secundario" type="button" data-accion="exportar-ics">📅 Agregar vencimientos al calendario</button>'
        : '');
  }

  // ---------- Otros avisos ----------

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

  // ---------- El mes ----------

  function variacionTexto(actual, anterior, nombreAnterior, buenoSiSube) {
    var v = L.variacionPorcentual(actual, anterior);
    if (v === null) return '';
    var flecha = v > 0 ? '↑' : (v < 0 ? '↓' : '=');
    var clase = v === 0 ? '' : ((v > 0) === buenoSiSube ? ' bien' : ' mal');
    return '<div class="variacion' + clase + '">' + flecha + ' ' + Math.abs(v) + ' % vs. ' + esc(nombreAnterior) + '</div>';
  }

  // "En qué se fue": las 5 categorías con más gasto y el resto junto.
  function barrasCategorias(mes) {
    if (!mes.gastosCategorias.length) return '<p class="ayuda">No hay gastos realizados este mes.</p>';
    var lista = mes.gastosCategorias.slice(0, 5);
    var otras = mes.gastosCategorias.slice(5);
    if (otras.length) {
      lista = lista.concat([{
        nombre: 'Otras ' + otras.length + (otras.length === 1 ? ' categoría' : ' categorías'),
        monto: otras.reduce(function (s, c) { return s + c.monto; }, 0),
        otras: true
      }]);
    }
    var mayor = lista.reduce(function (m, c) { return Math.max(m, c.monto); }, 0) || 1;
    return lista.map(function (c) {
      var pct = mes.gastos ? Math.round((c.monto / mes.gastos) * 100) : 0;
      return '<div class="cat-fila">' +
        '<div class="cat-cab"><span><span class="ico" aria-hidden="true">' + (c.otras ? '➕' : A.icono(c.nombre)) + '</span>' + esc(c.nombre) + '</span>' +
          '<b>' + fmt(c.monto) + ' <small>' + pct + ' %</small></b></div>' +
        '<div class="cat-barra' + (c.otras ? ' gris' : '') + '" aria-hidden="true"><div style="width:' + Math.round(c.monto / mayor * 100) + '%"></div></div>' +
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
    var nombres = { excedido: 'Excedido', alerta: 'Atención', ok: 'Bien' };
    return '<section class="tarjeta">' + items.map(function (p) {
      var ancho = Math.min(p.proporcion, 1) * 100;
      var pct = Math.round(p.proporcion * 100);
      var detalle = fmt(p.gastado) + ' de ' + fmt(p.presupuesto) + ' · ' + (p.situacion === 'excedido'
        ? 'te pasaste ' + fmt(-p.restante)
        : 'quedan ' + fmt(p.restante));
      return '<div class="presupuesto ' + p.situacion + '">' +
        '<div class="fila-pres"><span><span class="ico" aria-hidden="true">' + A.icono(p.nombre) + '</span>' + esc(p.nombre) + '</span>' +
          '<b class="estado-pres">' + (nombres[p.situacion] || '') + ' ' + pct + ' %</b></div>' +
        '<div class="barra"><div style="width:' + ancho.toFixed(0) + '%"></div></div>' +
        '<div class="sub">' + detalle + '</div>' +
      '</div>';
    }).join('') + '</section>';
  }

  function vistaMes(mesActual) {
    var mesVer = S.mesResumen && S.mesResumen < mesActual ? S.mesResumen : mesActual;
    var area = S.areaResumen === 'todo' ? null : S.areaResumen;
    var mes = L.resumenMes(S.estado, mesVer, area);
    var anterior = L.mesAnterior(mesVer);
    var mesPrev = L.resumenMes(S.estado, anterior, area);
    var nombreAnterior = A.nombreSoloMes(Number(anterior.slice(5, 7))).toLowerCase();
    var pm = mesVer.split('-').map(Number);
    var siguiente = A.mesISO(pm[1] === 12 ? pm[0] + 1 : pm[0], pm[1] === 12 ? 1 : pm[1] + 1);
    var esActual = mesVer === mesActual;
    var titulo = A.nombreMes(Number(mesVer.slice(0, 4)), Number(mesVer.slice(5, 7)));

    return '<div class="cab-seccion"><h2>' + esc(titulo) + (esActual ? '' : ' <span class="chip gris">otro mes</span>') + '</h2>' +
        '<div class="flechas">' +
          '<button class="mini" type="button" data-accion="mes-resumen" data-mes="' + anterior + '" aria-label="Mes anterior">‹</button>' +
          '<button class="mini" type="button" data-accion="mes-resumen" data-mes="' + siguiente + '" aria-label="Mes siguiente"' + (esActual ? ' disabled' : '') + '>›</button>' +
        '</div>' +
      '</div>' +
      '<div class="segmento" role="group" aria-label="Ver el resumen de">' +
        botonArea('personal', 'Personal') + botonArea('proyecta', 'PROYECTA') + botonArea('todo', 'Todo') +
      '</div>' +
      '<section class="tarjeta">' +
        '<div class="dos-col">' +
          '<div><div class="etiqueta">Entró</div><div class="mediano ingreso">' + signado(mes.ingresos, '+') + '</div>' +
            variacionTexto(mes.ingresos, mesPrev.ingresos, nombreAnterior, true) + '</div>' +
          '<div><div class="etiqueta">Salió</div><div class="mediano gasto">' + signado(mes.gastos, '−') + '</div>' +
            variacionTexto(mes.gastos, mesPrev.gastos, nombreAnterior, false) + '</div>' +
        '</div>' +
        '<div class="resultado ' + (mes.neto < 0 ? 'mal' : 'bien') + '">' +
          '<span>' + (mes.neto < 0 ? 'Te faltó' : 'Te sobró') + '</span><b>' + fmt(Math.abs(mes.neto)) + '</b>' +
        '</div>' +
        '<div class="sub-titulo">En qué se fue</div>' +
        barrasCategorias(mes) +
      '</section>' +
      '<h2>Presupuesto ' + (esActual ? 'del mes' : 'de ' + esc(titulo.toLowerCase())) + '</h2>' +
      vistaPresupuestos(mesVer);
  }

  // ---------- Dónde está la plata ----------

  function vistaCuentas(cu) {
    if (!cu.cuentas.length) return '<h2>Dónde está la plata</h2><p class="vacio">Todavía no hay cuentas.</p>';
    function fila(c) {
      return '<div class="fila"><span><span class="ico" aria-hidden="true">' + A.icono(c.nombre) + '</span>' + esc(c.nombre) +
        (c.ahorro ? ' <span class="chip">ahorro</span>' : '') + '</span><b class="' + (c.saldo < 0 ? 'gasto' : '') + '">' + fmt(c.saldo) + '</b></div>';
    }
    var libres = cu.cuentas.filter(function (c) { return !c.ahorro; });
    var ahorros = cu.cuentas.filter(function (c) { return c.ahorro; });
    return '<h2>Dónde está la plata</h2>' +
      '<section class="tarjeta">' +
        libres.map(fila).join('') +
        '<div class="fila total"><span>Para gastar</span><b>' + fmt(cu.disponible) + '</b></div>' +
        (ahorros.length ? ahorros.map(fila).join('') + '<div class="fila total suave"><span>Total, con ahorro</span><b>' + fmt(cu.total) + '</b></div>' : '') +
      '</section>';
  }

  // ---------- Pantalla ----------

  function vistaInicio() {
    var hoy = L.hoyISO();
    var mesActual = hoy.slice(0, 7);
    var dis = L.resumenDisponible(S.estado, hoy);
    var pe = L.resumenPendientes(S.estado, hoy, DIAS_PROYECCION);
    var proy = L.proyeccionSaldo(S.estado, hoy, DIAS_PROYECCION);
    var cu = L.resumenCuentas(S.estado);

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

    return primerPaso + recordatorio +
      tarjetaPrincipal(dis, proy, cu, hoy) +
      cajitas(pe) +
      vistaAPagar(pe, proy, hoy) +
      vistaTransferenciasPendientes(hoy) +
      vistaNotasProximas(hoy) +
      vistaMes(mesActual) +
      vistaCuentas(cu);
  }

  A.vistaInicio = vistaInicio;
  A.vistaPresupuestos = vistaPresupuestos;
})();
