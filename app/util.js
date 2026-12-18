// Funciones de formato, fechas y búsqueda compartidas por las pantallas.
(function () {
  'use strict';

  var A = window.App = window.App || {};
  var L = window.Logica;
  var S = A.S;

  // Todo texto que escribe el usuario pasa por esc() antes de mostrarse.
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Con "ocultar montos" activo, los montos se muestran como ₲ •••••.
  function fmt(n) {
    return S.prefs.ocultarMontos ? '₲ •••••' : L.formatearMonto(n);
  }

  // Monto con signo (+ o −). Un cero no lleva signo.
  function signado(n, signo) {
    return (n ? signo : '') + fmt(n);
  }

  function signadoNeto(n) {
    return n > 0 ? '+' + fmt(n) : (n < 0 ? '−' + fmt(-n) : fmt(0));
  }

  function buscar(lista, id) {
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].id === id) return lista[i];
    }
    return null;
  }

  function indiceDe(lista, id) {
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].id === id) return i;
    }
    return -1;
  }

  function nombreCuenta(id) {
    var c = buscar(S.estado.cuentas, id);
    return c ? c.nombre : '—';
  }

  function nombreCategoria(id) {
    var c = buscar(S.estado.categorias, id);
    return c ? c.nombre : 'Sin categoría';
  }

  function partes(iso) { return iso.split('-').map(Number); }

  // Días de diferencia entre dos fechas AAAA-MM-DD (desde − hasta).
  function diasEntre(desde, hasta) {
    var a = partes(desde);
    var b = partes(hasta);
    return Math.round((new Date(a[0], a[1] - 1, a[2]) - new Date(b[0], b[1] - 1, b[2])) / 86400000);
  }

  function fechaLarga(iso) {
    var p = partes(iso);
    return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString('es-PY', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  // "05/01" para el 5 de enero: día/mes con dos cifras, para que las columnas queden parejas.
  function fechaCorta(iso) {
    var p = partes(iso);
    return (p[2] < 10 ? '0' : '') + p[2] + '/' + (p[1] < 10 ? '0' : '') + p[1];
  }

  function textoPlazo(fecha, hoy) {
    var d = diasEntre(fecha, hoy);
    if (d < 0) return '<span class="rojo">vencido hace ' + (-d) + (d === -1 ? ' día' : ' días') + '</span>';
    if (d === 0) return 'vence hoy';
    return 'vence en ' + d + (d === 1 ? ' día' : ' días');
  }

  function etiquetaTipo(t) {
    if (t === 'gasto') return 'Gasto';
    if (t === 'ingreso') return 'Ingreso';
    return 'Transferencia';
  }

  function descargar(nombre, texto, tipo) {
    var blob = new Blob([texto], { type: tipo });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1000);
  }

  function mesISO(anio, mes) {
    return anio + '-' + (mes < 10 ? '0' : '') + mes;
  }

  function nombreMes(anio, mes) {
    var s = new Date(anio, mes - 1, 1).toLocaleDateString('es-PY', { month: 'long', year: 'numeric' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  // Solo el nombre del mes, en minúscula (para "vs. noviembre").
  function nombreSoloMes(mes) {
    return new Date(2000, mes - 1, 1).toLocaleDateString('es-PY', { month: 'long' });
  }

  // "ene. 2027" para un mes AAAA-MM.
  function mesCorto(mes) {
    return new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1, 1)
      .toLocaleDateString('es-PY', { month: 'short', year: 'numeric' });
  }

  // Palabra del botón para cerrar un pendiente, según el tipo de movimiento.
  function palabraPago(tipo) {
    return tipo === 'ingreso' ? 'Cobrado' : (tipo === 'transferencia' ? 'Hecha' : 'Pagado');
  }

  // Botón que abre el formulario de pago (con fecha) de un pendiente o de un pago fijo.
  function botonPagar(clave, tipo) {
    return '<button class="mini" type="button" data-accion="pagar" data-clave="' + esc(clave) + '">' + palabraPago(tipo) + '</button>';
  }

  // Formulario de pago: fecha (hoy por defecto) y, en los pagos fijos, el monto (para pagos parciales).
  function formPago(clave, tipo, monto) {
    var conMonto = monto != null;
    return '<form class="inline pago" data-form="pagar" data-clave="' + esc(clave) + '">' +
      '<label class="sub">' + palabraPago(tipo) + ' el <input type="date" name="fecha" value="' + window.Logica.hoyISO() + '"></label>' +
      (conMonto ? '<label class="sub">Monto <input class="dinero chico" name="monto" inputmode="numeric" value="' + window.Logica.formatearNumero(monto) + '"></label>' : '') +
      '<button class="mini" type="submit">Confirmar</button>' +
      '<button class="mini" type="button" data-accion="cancelar-pago">Cancelar</button>' +
    '</form>';
  }

  // Ícono según el nombre de la categoría o cuenta (solo decorativo).
  var ICONOS = [
    [/super|almac|despensa|mercad|compras/, '🛒'], [/combust|nafta|gasoil|diesel|surtidor/, '⛽'],
    [/internet|wifi|cable|tigo|claro/, '📶'], [/alquiler|casa|vivienda|expensa/, '🏠'],
    [/luz|ande|electric/, '💡'], [/agua|essap/, '💧'], [/tel[eé]fono|celular/, '📱'],
    [/contador|impuesto|ips|factura/, '🧾'], [/pr[eé]stamo|cuota|cr[eé]dito|tarjeta/, '💳'],
    [/salud|m[eé]dic|farmac|seguro/, '🩺'], [/comida|restaur|delivery|almuerzo|cena/, '🍽️'],
    [/ocio|salida|cine|diversi/, '🎉'], [/gimnas|deporte/, '🏋️'], [/educa|curso|colegio|facultad|universidad/, '🎓'],
    [/ropa|vestim/, '👕'], [/transporte|uber|bolt|taxi|pasaje/, '🚌'], [/auto|veh[ií]culo|taller|mec[aá]nic|repuesto/, '🚗'],
    [/sueldo|salario|cobro|venta|honorario|ingreso/, '💰'], [/ahorro|cooperativa|plazo fijo/, '🏦'],
    [/efectivo|billetera/, '💵'], [/banco|ita[uú]|continental|basa|ueno|vision|familiar|gnb|atlas|sudameris/, '🏛️'],
    [/regalo/, '🎁'], [/mascota|veterin/, '🐾'], [/hogar|limpieza|mueble/, '🧹'], [/proyecta|obra|empresa/, '🏗️']
  ];
  function icono(nombre) {
    var n = String(nombre || '').toLowerCase();
    for (var i = 0; i < ICONOS.length; i++) if (ICONOS[i][0].test(n)) return ICONOS[i][1];
    return '🏷️';
  }

  A.icono = icono;
  A.esc = esc;
  A.mesCorto = mesCorto;
  A.palabraPago = palabraPago;
  A.botonPagar = botonPagar;
  A.formPago = formPago;
  A.fmt = fmt;
  A.signado = signado;
  A.signadoNeto = signadoNeto;
  A.buscar = buscar;
  A.indiceDe = indiceDe;
  A.nombreCuenta = nombreCuenta;
  A.nombreCategoria = nombreCategoria;
  A.partes = partes;
  A.fechaLarga = fechaLarga;
  A.fechaCorta = fechaCorta;
  A.textoPlazo = textoPlazo;
  A.etiquetaTipo = etiquetaTipo;
  A.descargar = descargar;
  A.mesISO = mesISO;
  A.nombreMes = nombreMes;
  A.nombreSoloMes = nombreSoloMes;
})();
