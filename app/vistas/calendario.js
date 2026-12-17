// Pantalla Calendario: cuadrícula mensual, detalle del día, feriados y notas.
(function () {
  'use strict';

  var A = window.App = window.App || {};
  var L = window.Logica;
  var S = A.S;
  var esc = A.esc;

  // El feriado del día (con nombre y si es móvil), o null.
  function feriadoDe(fecha) {
    var anio = Number(fecha.slice(0, 4));
    var f = L.feriadosNacionales(anio, S.estado.feriadosAjustes).find(function (x) { return x.fecha === fecha; });
    return f || null;
  }

  function celdaCalendario(c) {
    if (!c) return '<div class="cal-vacio"></div>';
    var clases = ['cal-dia'];
    if (c.esHoy) clases.push('hoy');
    if (c.fecha === S.diaSel) clases.push('sel');
    if (c.feriado) clases.push('feriado');
    var puntos = [];
    if (c.movimientos.some(function (m) { return m.tipo === 'gasto' && m.estado === 'realizado'; })) puntos.push('gasto');
    if (c.movimientos.some(function (m) { return m.tipo === 'ingreso' && m.estado === 'realizado'; })) puntos.push('ingreso');
    var porPagar = c.ocurrencias.some(function (o) { return ['pendiente', 'vencida', 'parcial'].indexOf(o.estado) !== -1; });
    if (porPagar || c.movimientos.some(function (m) { return m.estado === 'pendiente'; })) puntos.push('pend');
    if (c.feriado) puntos.push('feriado');
    if (c.notas.length) puntos.push('nota');
    return '<button class="' + clases.join(' ') + '" data-accion="cal-dia" data-fecha="' + c.fecha + '"' +
        ' aria-label="' + esc(c.dia + (c.feriado ? ', feriado: ' + c.feriado : '')) + '">' +
      '<span class="num">' + c.dia + '</span>' +
      '<span class="puntos">' + puntos.map(function (p) { return '<i class="pt ' + p + '"></i>'; }).join('') + '</span>' +
    '</button>';
  }

  function detalleDia(fecha) {
    var hoy = L.hoyISO();
    var feriado = feriadoDe(fecha);
    var movs = S.estado.movimientos.filter(function (m) { return m.fecha === fecha; });
    var notas = (S.estado.notas || []).filter(function (n) { return n.fecha === fecha; });
    var mes = fecha.slice(0, 7);
    var fijos = L.ocurrencias(S.estado, mes, mes, hoy).filter(function (o) { return o.fecha === fecha && o.estado !== 'anterior'; });
    var etiquetas = { pendiente: 'pendiente', vencida: 'vencida', parcial: 'pago parcial', pagada: 'pagada', omitida: 'este mes no se paga' };
    var listaFijos = fijos.length
      ? '<div class="sub-titulo">Pagos fijos</div><ul class="lista">' + fijos.map(function (o) {
          var clave = 'rec|' + o.recurrenciaId + '|' + o.mes;
          var porPagar = ['pendiente', 'vencida', 'parcial'].indexOf(o.estado) !== -1;
          return '<li class="' + (porPagar ? 'pend' : '') + '"><div class="fila-mov"><div class="izq">' +
              '<div class="titulo">' + esc(o.nombre) + ' <span class="chip">' + etiquetas[o.estado] + '</span></div>' +
              '<div class="sub">' + esc(A.nombreCuenta(o.cuentaId)) + (o.pagado ? ' · pagado ' + A.fmt(o.pagado) : '') + '</div>' +
            '</div><div class="derecha"><b class="gasto">−' + A.fmt(porPagar ? o.restante : o.monto) + '</b></div></div>' +
            (porPagar ? (S.pagando === clave ? A.formPago(clave, 'gasto', o.restante) : '<div class="acciones">' + A.botonPagar(clave, 'gasto') + '</div>') : '') +
          '</li>';
        }).join('') + '</ul>'
      : '';

    var listaMovs = movs.length
      ? '<ul class="lista">' + movs.map(A.filaMovimiento).join('') + '</ul>'
      : '<p class="ayuda">Sin movimientos este día.</p>';

    var listaNotas = notas.length
      ? '<ul class="lista">' + notas.map(function (n) {
          if (S.editandoNota === n.id) {
            return '<li><form class="formulario" data-form="editar-nota" data-id="' + n.id + '">' +
              '<label class="campo">Editar nota<input type="text" name="texto" maxlength="300" value="' + esc(n.texto) + '"></label>' +
              '<button class="principal" type="submit">Guardar nota</button>' +
              '<button class="secundario" type="button" data-accion="cancelar-nota">Cancelar</button>' +
            '</form></li>';
          }
          return '<li><div class="fila-mov"><div class="izq"><div class="texto-nota">' + esc(n.texto) + '</div></div></div>' +
            '<div class="acciones">' +
              '<button class="mini" data-accion="editar-nota" data-id="' + n.id + '">Editar</button>' +
              '<button class="mini peligro" data-accion="borrar-nota" data-id="' + n.id + '">Borrar</button>' +
            '</div></li>';
        }).join('') + '</ul>'
      : '<p class="ayuda">Sin notas este día.</p>';

    var avisoFeriado = feriado
      ? '<div class="aviso ok">Feriado: ' + esc(feriado.nombre) + '. ' +
        (feriado.movil
          ? 'Es móvil: el Poder Ejecutivo puede pasarlo a otro día por decreto.'
          : 'Es fijo por ley.') + '</div>'
      : '';

    return '<h2>' + esc(A.fechaLarga(fecha)) + (fecha === hoy ? ' · hoy' : '') + '</h2>' +
      avisoFeriado +
      listaFijos +
      '<div class="sub-titulo">Movimientos</div>' + listaMovs +
      '<div class="sub-titulo">Notas</div>' + listaNotas +
      '<form class="formulario" data-form="nota" data-fecha="' + fecha + '">' +
        '<label class="campo">Anotar en este día' +
          '<input type="text" name="texto" maxlength="300" placeholder="Ej.: pagar contadora, cumpleaños">' +
        '</label>' +
        '<button class="principal" type="submit">Agregar nota</button>' +
      '</form>';
  }

  function vistaCalendario() {
    var hoy = L.hoyISO();
    var cal = L.construirMes(S.estado, S.calAnio, S.calMes, hoy);
    var cabecera = '<div class="cal-cab">' +
        '<button class="mini" data-accion="cal-prev" aria-label="Mes anterior">‹</button>' +
        '<b>' + esc(A.nombreMes(S.calAnio, S.calMes)) + '</b>' +
        '<button class="mini" data-accion="cal-next" aria-label="Mes siguiente">›</button>' +
      '</div>' +
      '<div class="cal-acciones"><button class="mini" data-accion="cal-hoy">Ir a hoy</button></div>';
    var semana = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do']
      .map(function (s) { return '<div class="cal-sem">' + s + '</div>'; }).join('');
    var dias = cal.celdas.map(celdaCalendario).join('');
    var leyenda = '<div class="cal-leyenda">' +
      '<span><i class="pt gasto"></i>Gasto</span>' +
      '<span><i class="pt ingreso"></i>Ingreso</span>' +
      '<span><i class="pt pend"></i>Pendiente</span>' +
      '<span><i class="pt feriado"></i>Feriado</span>' +
      '<span><i class="pt nota"></i>Nota</span>' +
    '</div>';
    return cabecera + '<div class="cal-grid">' + semana + dias + '</div>' + leyenda + detalleDia(S.diaSel);
  }

  function moverMes(delta) {
    var nuevo = new Date(S.calAnio, S.calMes - 1 + delta, 1);
    S.calAnio = nuevo.getFullYear();
    S.calMes = nuevo.getMonth() + 1;
    var hoy = L.hoyISO();
    S.diaSel = A.mesISO(S.calAnio, S.calMes) === hoy.slice(0, 7) ? hoy : A.mesISO(S.calAnio, S.calMes) + '-01';
  }

  function irAHoy() {
    var hoy = L.hoyISO();
    S.calAnio = Number(hoy.slice(0, 4));
    S.calMes = Number(hoy.slice(5, 7));
    S.diaSel = hoy;
  }

  A.feriadoDe = feriadoDe;
  A.vistaCalendario = vistaCalendario;
  A.moverMes = moverMes;
  A.irAHoy = irAHoy;
})();
