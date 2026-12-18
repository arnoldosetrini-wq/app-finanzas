// @ts-check
/*
 * Lógica de la app de finanzas personales. No toca la pantalla.
 * Sirve en el navegador (window.Logica) y en Node (para las pruebas).
 * Todos los montos son enteros en guaraníes. Los tipos de datos están en tipos.js.
 */
/** @typedef {import('./tipos.js').Estado} Estado */
/** @typedef {import('./tipos.js').Movimiento} Movimiento */
/** @typedef {import('./tipos.js').Cuenta} Cuenta */
/** @typedef {import('./tipos.js').Categoria} Categoria */
/** @typedef {import('./tipos.js').Nota} Nota */
(function (raiz) {
  'use strict';

  // 1: formato inicial. 2: pagos fijos (recurrentes) y presupuesto por vigencia (presupuestos).
  var VERSION_DATOS = 2;
  var TIPOS = ['gasto', 'ingreso', 'transferencia'];
  var ESTADOS = ['realizado', 'pendiente'];
  var AREAS = ['personal', 'proyecta'];
  var ID_VALIDO = /^[a-z0-9]+$/;
  var MES_VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/;

  // Nombres tomados de tu Excel (hojas Cuentas y Listas). Los saldos los cargás vos en la app.
  var CUENTAS_INICIALES = [
    'Banco Continental',
    'Cooperativa Universitaria',
    'Itaú',
    'Zeta Banco',
    'Efectivo'
  ];

  var CATEGORIAS_INICIALES = [
    { nombre: 'Salario', tipo: 'ingreso', area: 'personal' },
    { nombre: 'Otros ingresos', tipo: 'ingreso', area: 'personal' },
    { nombre: 'Cobro de PROYECTA', tipo: 'ingreso', area: 'proyecta' },
    { nombre: 'Alquiler', tipo: 'gasto', area: 'personal' },
    { nombre: 'Internet', tipo: 'gasto', area: 'personal' },
    { nombre: 'Teléfono', tipo: 'gasto', area: 'personal' },
    { nombre: 'Contadora', tipo: 'gasto', area: 'personal' },
    { nombre: 'Cuota de préstamo', tipo: 'gasto', area: 'personal' },
    { nombre: 'Posgrado', tipo: 'gasto', area: 'personal' },
    { nombre: 'Didáctica Universitaria', tipo: 'gasto', area: 'personal' },
    { nombre: 'Estudios - pagos únicos', tipo: 'gasto', area: 'personal' },
    { nombre: 'Gimnasio', tipo: 'gasto', area: 'personal' },
    { nombre: 'Alimentación', tipo: 'gasto', area: 'personal' },
    { nombre: 'Supermercado', tipo: 'gasto', area: 'personal' },
    { nombre: 'Transporte y Bolt', tipo: 'gasto', area: 'personal' },
    { nombre: 'Combustible', tipo: 'gasto', area: 'personal' },
    { nombre: 'Viajes', tipo: 'gasto', area: 'personal' },
    { nombre: 'Familia', tipo: 'gasto', area: 'personal' },
    { nombre: 'Pareja', tipo: 'gasto', area: 'personal' },
    { nombre: 'Ropa y compras', tipo: 'gasto', area: 'personal' },
    { nombre: 'Ocio y salidas', tipo: 'gasto', area: 'personal' },
    { nombre: 'Salud', tipo: 'gasto', area: 'personal' },
    { nombre: 'Otros gastos', tipo: 'gasto', area: 'personal' },
    { nombre: 'Materiales PROYECTA', tipo: 'gasto', area: 'proyecta' },
    { nombre: 'Combustible PROYECTA', tipo: 'gasto', area: 'proyecta' },
    { nombre: 'Otros gastos PROYECTA', tipo: 'gasto', area: 'proyecta' }
  ];

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  // Fecha local en formato AAAA-MM-DD (sin pasar por UTC, para no correr el día).
  function hoyISO(fecha) {
    var d = fecha || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function esFechaISO(s) {
    return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  }

  function sumarDias(iso, dias) {
    var p = iso.split('-').map(Number);
    return hoyISO(new Date(p[0], p[1] - 1, p[2] + dias));
  }

  // "1.250.000" → 1250000. Acepta también números y texto vacío (devuelve 0).
  // En guaraníes no hay decimales: si hay coma ("1.500,50"), lo que sigue a la coma se ignora.
  function parseMonto(texto) {
    var sinDecimales = String(texto == null ? '' : texto).split(',')[0];
    var limpio = sinDecimales.replace(/\D/g, '');
    return limpio === '' ? 0 : parseInt(limpio, 10);
  }

  function formatearNumero(n) {
    return new Intl.NumberFormat('es-PY').format(Math.round(n));
  }

  function formatearMonto(n) {
    var signo = n < 0 ? '-' : '';
    return signo + '₲ ' + formatearNumero(Math.abs(n));
  }

  function indexar(lista) {
    var o = {};
    lista.forEach(function (x) { o[x.id] = x; });
    return o;
  }

  function sumaMontos(lista) {
    return lista.reduce(function (s, m) { return s + m.monto; }, 0);
  }

  function porFecha(a, b) {
    return a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0;
  }

  function nuevoEstado() {
    return {
      version: VERSION_DATOS,
      cuentas: CUENTAS_INICIALES.map(function (nombre) {
        return { id: uid(), nombre: nombre, saldoInicial: 0, ahorro: false };
      }),
      categorias: CATEGORIAS_INICIALES.map(function (c) {
        return { id: uid(), nombre: c.nombre, tipo: c.tipo, area: c.area, presupuestos: [] };
      }),
      movimientos: [],
      notas: [],
      feriadosAjustes: [],
      recurrentes: []
    };
  }

  // Arma un movimiento limpio a partir de los datos del formulario.
  function crearMovimiento(d) {
    var esTransferencia = d.tipo === 'transferencia';
    return {
      id: uid(),
      fecha: String(d.fecha || ''),
      tipo: String(d.tipo || ''),
      monto: parseMonto(d.monto),
      estado: d.estado || 'realizado',
      cuentaId: d.cuentaId || null,
      cuentaDestinoId: esTransferencia ? (d.cuentaDestinoId || null) : null,
      categoriaId: esTransferencia ? null : (d.categoriaId || null),
      nota: String(d.nota || '').trim().slice(0, 200)
    };
  }

  // Devuelve la lista de errores (vacía si el movimiento está bien).
  function validarMovimiento(m, estado) {
    var errores = [];
    var cuentas = indexar(estado.cuentas);
    var categorias = indexar(estado.categorias);

    if (TIPOS.indexOf(m.tipo) === -1) {
      errores.push('Elegí si es gasto, ingreso o transferencia.');
    }
    if (!(Number.isInteger(m.monto) && m.monto > 0)) {
      errores.push('Ingresá un monto mayor que cero.');
    }
    if (!esFechaISO(m.fecha)) {
      errores.push('La fecha no es válida.');
    }
    if (ESTADOS.indexOf(m.estado) === -1) {
      errores.push('Elegí si está realizado o pendiente.');
    }
    if (!cuentas[m.cuentaId]) {
      errores.push('Elegí una cuenta.');
    }
    if (m.tipo === 'transferencia') {
      if (!cuentas[m.cuentaDestinoId]) {
        errores.push('Elegí la cuenta destino.');
      } else if (m.cuentaDestinoId === m.cuentaId) {
        errores.push('La cuenta origen y la destino tienen que ser distintas.');
      }
    } else if (m.tipo === 'gasto' || m.tipo === 'ingreso') {
      var cat = categorias[m.categoriaId];
      if (!cat || cat.tipo !== m.tipo) {
        errores.push('Elegí una categoría de ' + m.tipo + '.');
      }
    }
    // Campos opcionales: pago de un pago fijo y fecha de vencimiento original.
    if (m.recurrenciaId != null && !(typeof m.recurrenciaId === 'string' && MES_VALIDO.test(String(m.mesPrevisto)))) {
      errores.push('El pago fijo de este movimiento no es válido.');
    }
    if (m.fechaVencimiento != null && !esFechaISO(m.fechaVencimiento)) {
      errores.push('La fecha de vencimiento no es válida.');
    }
    return errores;
  }

  // Saldo de cada cuenta. Solo cuenta lo REALIZADO; lo pendiente no mueve saldos.
  function calcularSaldos(estado) {
    var saldos = {};
    estado.cuentas.forEach(function (c) {
      saldos[c.id] = Number(c.saldoInicial) || 0;
    });
    estado.movimientos.forEach(function (m) {
      if (m.estado !== 'realizado') return;
      if (m.tipo === 'ingreso') {
        saldos[m.cuentaId] = (saldos[m.cuentaId] || 0) + m.monto;
      } else if (m.tipo === 'gasto') {
        saldos[m.cuentaId] = (saldos[m.cuentaId] || 0) - m.monto;
      } else if (m.tipo === 'transferencia') {
        saldos[m.cuentaId] = (saldos[m.cuentaId] || 0) - m.monto;
        saldos[m.cuentaDestinoId] = (saldos[m.cuentaDestinoId] || 0) + m.monto;
      }
    });
    return saldos;
  }

  // Total en cuentas, ahorro y disponible (= total − ahorro), como en el Excel.
  function resumenCuentas(estado) {
    var saldos = calcularSaldos(estado);
    var cuentas = estado.cuentas.map(function (c) {
      return { id: c.id, nombre: c.nombre, ahorro: !!c.ahorro, saldo: saldos[c.id] || 0 };
    });
    var total = 0;
    var ahorro = 0;
    cuentas.forEach(function (c) {
      total += c.saldo;
      if (c.ahorro) ahorro += c.saldo;
    });
    return { cuentas: cuentas, total: total, ahorro: ahorro, disponible: total - ahorro };
  }

  // Pagos y cobros pendientes. Vencidos: antes de hoy. Próximos: de hoy a 'dias' días.
  // Los pagos incluyen lo que falta de los pagos fijos hasta esa fecha (marcados con 'ocurrencia').
  function resumenPendientes(estado, hoy, dias) {
    var limite = sumarDias(hoy, dias || 30);
    var pendientes = estado.movimientos
      .filter(function (m) { return m.estado === 'pendiente'; })
      .sort(porFecha);
    var pagos = pendientes.filter(function (m) { return m.tipo === 'gasto'; })
      .concat(ocurrenciasPorPagar(estado, hoy, limite))
      .sort(porFecha);
    var cobros = pendientes.filter(function (m) { return m.tipo === 'ingreso'; });
    var vencidos = pagos.filter(function (m) { return m.fecha < hoy; });
    var proximos = pagos.filter(function (m) { return m.fecha >= hoy && m.fecha <= limite; });
    return {
      pagos: pagos,
      cobros: cobros,
      vencidos: vencidos,
      proximos: proximos,
      totalVencidos: sumaMontos(vencidos),
      totalProximos: sumaMontos(proximos),
      totalCobros: sumaMontos(cobros)
    };
  }

  // Resumen de un mes ("AAAA-MM") con lo realizado. 'area' ('personal' o 'proyecta') filtra
  // ingresos y gastos por el área de su categoría; sin área, suma todo.
  function resumenMes(estado, mes, area) {
    var categorias = indexar(estado.categorias);
    var res = {
      mes: mes,
      area: area || 'todo',
      ingresos: 0,
      gastos: 0,
      neto: 0,
      gastosPorArea: { personal: 0, proyecta: 0 },
      gastosPorCategoria: {}
    };
    estado.movimientos.forEach(function (m) {
      if (m.estado !== 'realizado' || m.fecha.slice(0, 7) !== mes) return;
      if (m.tipo !== 'ingreso' && m.tipo !== 'gasto') return;
      var cat = categorias[m.categoriaId];
      var areaCat = cat ? cat.area : 'personal';
      if (area && areaCat !== area) return;
      if (m.tipo === 'ingreso') {
        res.ingresos += m.monto;
        return;
      }
      var nombre = cat ? cat.nombre : 'Sin categoría';
      res.gastos += m.monto;
      res.gastosPorArea[areaCat] = (res.gastosPorArea[areaCat] || 0) + m.monto;
      res.gastosPorCategoria[nombre] = (res.gastosPorCategoria[nombre] || 0) + m.monto;
    });
    res.neto = res.ingresos - res.gastos;
    res.gastosCategorias = Object.keys(res.gastosPorCategoria)
      .map(function (k) { return { nombre: k, monto: res.gastosPorCategoria[k] }; })
      .sort(function (a, b) { return b.monto - a.monto; });
    res.topCategorias = res.gastosCategorias.slice(0, 5);
    return res;
  }

  // Mes anterior a "AAAA-MM".
  function mesAnterior(mes) {
    var d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 2, 1);
    return hoyISO(d).slice(0, 7);
  }

  // Variación en porcentaje de 'actual' frente a 'anterior'. null si el anterior es cero.
  // Se divide por el valor absoluto para que el signo siga la dirección del cambio
  // (si el mes anterior fue negativo, pasar de −500 a +8.000 es una mejora, no una caída).
  function variacionPorcentual(actual, anterior) {
    if (!anterior) return null;
    return Math.round(((actual - anterior) / Math.abs(anterior)) * 100);
  }

  // Meses ("AAAA-MM") con movimientos, del más nuevo al más viejo.
  function mesesConMovimientos(estado) {
    var meses = {};
    estado.movimientos.forEach(function (m) { meses[m.fecha.slice(0, 7)] = true; });
    return Object.keys(meses).sort().reverse();
  }

  // Ingresos menos gastos realizados de una lista de movimientos (total de un día).
  function netoRealizado(movs) {
    return movs.reduce(function (s, m) {
      if (m.estado !== 'realizado') return s;
      if (m.tipo === 'ingreso') return s + m.monto;
      if (m.tipo === 'gasto') return s - m.monto;
      return s;
    }, 0);
  }

  // Filtra movimientos por texto (nota, categoría o cuenta), por mes ("AAAA-MM") y por pendientes.
  // Devuelve los más nuevos primero.
  function buscarMovimientos(estado, filtros) {
    var f = filtros || {};
    var texto = String(f.texto || '').trim().toLowerCase();
    var cuentas = indexar(estado.cuentas);
    var categorias = indexar(estado.categorias);
    return estado.movimientos.filter(function (m) {
      if (f.mes && m.fecha.slice(0, 7) !== f.mes) return false;
      if (f.soloPendientes && m.estado !== 'pendiente') return false;
      if (texto) {
        var campos = [
          m.nota || '',
          categorias[m.categoriaId] ? categorias[m.categoriaId].nombre : '',
          cuentas[m.cuentaId] ? cuentas[m.cuentaId].nombre : '',
          cuentas[m.cuentaDestinoId] ? cuentas[m.cuentaDestinoId].nombre : ''
        ];
        var coincide = campos.some(function (c) { return c.toLowerCase().indexOf(texto) !== -1; });
        if (!coincide) return false;
      }
      return true;
    }).sort(function (a, b) { return a.fecha < b.fecha ? 1 : (a.fecha > b.fecha ? -1 : 0); });
  }

  // Categorías más usadas para un tipo ('gasto' o 'ingreso') en los últimos 'dias' días.
  function categoriasFrecuentes(estado, tipo, hoy, dias, limite) {
    var desde = sumarDias(hoy, -(dias || 60));
    var categorias = indexar(estado.categorias);
    var conteo = {};
    estado.movimientos.forEach(function (m) {
      if (m.tipo !== tipo || !m.categoriaId || m.fecha < desde || m.fecha > hoy) return;
      conteo[m.categoriaId] = (conteo[m.categoriaId] || 0) + 1;
    });
    return Object.keys(conteo)
      .filter(function (id) { return !!categorias[id]; })
      .map(function (id) { return { id: id, nombre: categorias[id].nombre, veces: conteo[id] }; })
      .sort(function (a, b) { return (b.veces - a.veces) || (a.nombre < b.nombre ? -1 : 1); })
      .slice(0, limite || 6);
  }

  // Lo que se puede gastar: disponible − vencidos − pagos de los próximos 30 días.
  // Los cobros pendientes no se suman: se muestran aparte.
  function resumenDisponible(estado, hoy) {
    var cu = resumenCuentas(estado);
    var pe = resumenPendientes(estado, hoy, 30);
    var pendiente = pe.totalVencidos + pe.totalProximos;
    return {
      disponible: cu.disponible,
      vencidos: pe.totalVencidos,
      proximos: pe.totalProximos,
      pendiente: pendiente,
      podesGastar: cu.disponible - pendiente,
      cobrar: pe.totalCobros
    };
  }

  // Cómo baja el disponible si se paga todo lo pendiente de los próximos 'dias' días, en orden.
  // Los vencidos se cuentan hoy. Los cobros no suman: todavía no son plata segura.
  // 'fin' es igual a resumenDisponible().podesGastar.
  function proyeccionSaldo(estado, hoy, dias) {
    var d = dias || 30;
    var pe = resumenPendientes(estado, hoy, d);
    var inicio = resumenCuentas(estado).disponible;
    var saldo = inicio;
    var minimo = inicio;
    var pasos = pe.vencidos.concat(pe.proximos).map(function (m) {
      saldo -= m.monto;
      if (saldo < minimo) minimo = saldo;
      return { fecha: m.fecha < hoy ? hoy : m.fecha, monto: m.monto, saldo: saldo, mov: m };
    });
    return { inicio: inicio, fin: saldo, minimo: minimo, hasta: sumarDias(hoy, d), dias: d, pasos: pasos };
  }

  // Monto en palabras cortas, para leerlo de un vistazo: "1,2 millones", "350 mil", "1 millón".
  function montoEnPalabras(n) {
    var valor = Math.round(Number(n) || 0);
    var signo = valor < 0 ? '-' : '';
    var v = Math.abs(valor);
    if (v < 1000) return v ? signo + String(v) : '';
    var escalas = [
      { base: 1e9, uno: 'mil millones', varios: 'mil millones' },
      { base: 1e6, uno: 'millón', varios: 'millones' },
      { base: 1e3, uno: 'mil', varios: 'mil' }
    ];
    for (var i = 0; i < escalas.length; i++) {
      if (v < escalas[i].base) continue;
      var cifra = Math.round((v / escalas[i].base) * 10) / 10;
      // Si el redondeo llega a 1000 de esta escala, se usa la escala siguiente.
      if (cifra >= 1000 && i > 0) return signo + montoEnPalabras(escalas[i - 1].base);
      var unidad = cifra === 1 ? escalas[i].uno : escalas[i].varios;
      return signo + String(cifra).replace('.', ',') + ' ' + unidad;
    }
    return signo + String(v);
  }

  // Una cuenta o categoría está en uso si la usa un movimiento o un pago fijo: no se puede borrar.
  function cuentaEnUso(estado, id) {
    return estado.movimientos.some(function (m) {
      return m.cuentaId === id || m.cuentaDestinoId === id;
    }) || (estado.recurrentes || []).some(function (r) { return r.cuentaId === id; });
  }

  function categoriaEnUso(estado, id) {
    return estado.movimientos.some(function (m) { return m.categoriaId === id; }) ||
      (estado.recurrentes || []).some(function (r) { return r.categoriaId === id; });
  }

  // Si una celda empieza con = + - o @, Excel la tomaría como fórmula: se le antepone una comilla.
  function csvCelda(v) {
    var s = v == null ? '' : String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  // CSV con ';' y BOM, para que Excel en español lo abra bien.
  function exportarCSV(estado) {
    var cuentas = indexar(estado.cuentas);
    var categorias = indexar(estado.categorias);
    var cabecera = ['fecha', 'tipo', 'estado', 'monto', 'categoria', 'area', 'cuenta', 'cuenta_destino', 'nota'];
    var filas = estado.movimientos.slice().sort(porFecha).map(function (m) {
      var cat = categorias[m.categoriaId];
      var origen = cuentas[m.cuentaId];
      var destino = cuentas[m.cuentaDestinoId];
      return [
        m.fecha,
        m.tipo,
        m.estado,
        m.monto,
        cat ? cat.nombre : '',
        cat ? cat.area : '',
        origen ? origen.nombre : '',
        destino ? destino.nombre : '',
        m.nota || ''
      ];
    });
    var lineas = [cabecera].concat(filas).map(function (f) {
      return f.map(csvCelda).join(';');
    });
    return '﻿' + lineas.join('\r\n') + '\r\n';
  }

  function exportarJSON(estado) {
    return JSON.stringify(estado, null, 2);
  }

  // Días entre dos fechas AAAA-MM-DD (hasta − desde), sin que influya el cambio de horario.
  function diasEntre(desde, hasta) {
    var a = desde.split('-').map(Number);
    var b = hasta.split('-').map(Number);
    return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
  }

  // ---------- Recordatorio de respaldo ----------

  // Decide si Inicio muestra "Hace X días que no hacés un respaldo".
  // 'ultimoRespaldo': fecha del último respaldo descargado (o null si nunca).
  // 'cambiosDesde': fecha del primer cambio de datos después de ese respaldo (o null si no hubo cambios).
  // Aparece si hubo cambios y pasaron más de 'dias' (7) días desde el respaldo; si nunca hubo
  // respaldo, se cuenta desde el primer cambio. Devuelve null o { dias, nunca }.
  function recordatorioRespaldo(ultimoRespaldo, cambiosDesde, hoy, dias) {
    var limite = dias || 7;
    if (!esFechaISO(cambiosDesde)) return null;
    var nunca = !esFechaISO(ultimoRespaldo);
    var transcurridos = diasEntre(nunca ? cambiosDesde : ultimoRespaldo, hoy);
    return transcurridos > limite ? { dias: transcurridos, nunca: nunca } : null;
  }

  // ---------- Calendario del celular (.ics) ----------

  // Texto de un campo iCalendar: se escapan \ ; , y los saltos de línea.
  function icsTexto(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }

  // Las líneas de un .ics no pueden pasar de 75 bytes: se cortan y siguen con un espacio adelante.
  function icsDoblar(linea) {
    var partes = [];
    var actual = '';
    var bytes = 0;
    Array.from(linea).forEach(function (ch) {
      var cp = ch.codePointAt(0) || 0;
      var n = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4; // bytes del carácter en UTF-8
      var max = partes.length ? 74 : 75; // las líneas de continuación ya llevan un espacio
      if (bytes + n > max) {
        partes.push(actual);
        actual = '';
        bytes = 0;
      }
      actual += ch;
      bytes += n;
    });
    partes.push(actual);
    return partes.join('\r\n ');
  }

  // Archivo .ics con cada gasto pendiente de hoy a 'dias' días (60 por defecto): un evento de día
  // completo "Pagar: <categoría> ₲ <monto>" con aviso el día anterior a las 9:00.
  // El UID es el id del movimiento, así al importar de nuevo el calendario lo actualiza.
  function exportarICS(estado, hoy, dias) {
    var limite = sumarDias(hoy, dias || 60);
    var cuentas = indexar(estado.cuentas);
    var categorias = indexar(estado.categorias);
    var compacta = function (iso) { return iso.replace(/-/g, ''); };
    var lineas = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Control financiero//Vencimientos//ES',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Vencimientos'
    ];
    // Gastos pendientes cargados y lo que falta de los pagos fijos (UID: rec-<id>-<mes>@finanzas).
    estado.movimientos
      .filter(function (m) { return m.estado === 'pendiente' && m.tipo === 'gasto'; })
      .concat(ocurrenciasPorPagar(estado, hoy, limite))
      .filter(function (m) { return m.fecha >= hoy && m.fecha <= limite; })
      .sort(porFecha)
      .forEach(function (m) {
        var cat = categorias[m.categoriaId];
        var cuenta = cuentas[m.cuentaId];
        var nombre = m.ocurrencia ? m.nombre : (cat ? cat.nombre : 'Sin categoría');
        var titulo = 'Pagar: ' + nombre + ' ' + formatearMonto(m.monto);
        var detalle = (cuenta ? 'Cuenta: ' + cuenta.nombre : '') + (m.nota ? (cuenta ? '. ' : '') + m.nota : '');
        lineas.push(
          'BEGIN:VEVENT',
          'UID:' + m.id + '@finanzas',
          'DTSTAMP:' + compacta(hoy) + 'T000000Z',
          'DTSTART;VALUE=DATE:' + compacta(m.fecha),
          'DTEND;VALUE=DATE:' + compacta(sumarDias(m.fecha, 1)),
          'SUMMARY:' + icsTexto(titulo)
        );
        if (detalle) lineas.push('DESCRIPTION:' + icsTexto(detalle));
        lineas.push(
          'TRANSP:TRANSPARENT',
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          'DESCRIPTION:' + icsTexto(titulo),
          // El evento empieza a las 0:00 del día del pago: 15 horas antes es el día anterior a las 9:00.
          'TRIGGER:-PT15H',
          'END:VALARM',
          'END:VEVENT'
        );
      });
    lineas.push('END:VCALENDAR');
    return lineas.map(icsDoblar).join('\r\n') + '\r\n';
  }

  // ---------- Presupuesto por vigencia ----------

  // El presupuesto de una categoría es una lista de tramos { desde: "AAAA-MM", monto }.
  // Vale el último tramo que empezó en o antes del mes; un monto 0 quiere decir "sin límite".
  // Así, cambiar el presupuesto no altera los meses pasados.
  function presupuestoVigente(categoria, mes) {
    var vigente = 0;
    (categoria && Array.isArray(categoria.presupuestos) ? categoria.presupuestos : [])
      .slice()
      .sort(function (a, b) { return a.desde < b.desde ? -1 : (a.desde > b.desde ? 1 : 0); })
      .forEach(function (p) { if (p.desde <= mes) vigente = p.monto; });
    return vigente;
  }

  // Fija el presupuesto de una categoría de gasto desde un mes en adelante.
  // Devuelve la lista de errores (vacía si quedó guardado).
  function fijarPresupuesto(estado, categoriaId, mes, monto) {
    var c = indexar(estado.categorias)[categoriaId];
    if (!c || c.tipo !== 'gasto') return ['El presupuesto es solo para categorías de gasto.'];
    if (!MES_VALIDO.test(String(mes))) return ['El mes no es válido.'];
    var n = parseMonto(monto);
    if (presupuestoVigente(c, mes) === n) return [];
    var lista = (Array.isArray(c.presupuestos) ? c.presupuestos : []).filter(function (p) { return p.desde !== mes; });
    lista.push({ desde: mes, monto: n });
    c.presupuestos = lista.sort(function (a, b) { return a.desde < b.desde ? -1 : 1; });
    return [];
  }

  // Presupuesto mensual por categoría de gasto (solo las que tienen presupuesto vigente ese mes).
  // 'alerta' desde el 80 % (como en el Excel), 'excedido' desde el 100 %.
  function estadoPresupuestos(estado, mes, umbralAlerta) {
    var umbral = umbralAlerta || 0.8;
    var gastado = {};
    estado.movimientos.forEach(function (m) {
      if (m.estado !== 'realizado' || m.tipo !== 'gasto' || m.fecha.slice(0, 7) !== mes) return;
      gastado[m.categoriaId] = (gastado[m.categoriaId] || 0) + m.monto;
    });
    return estado.categorias
      .filter(function (c) { return c.tipo === 'gasto' && presupuestoVigente(c, mes) > 0; })
      .map(function (c) {
        var presupuesto = presupuestoVigente(c, mes);
        var usado = gastado[c.id] || 0;
        var proporcion = usado / presupuesto;
        var situacion = proporcion >= 1 ? 'excedido' : (proporcion >= umbral ? 'alerta' : 'ok');
        return {
          id: c.id,
          nombre: c.nombre,
          presupuesto: presupuesto,
          gastado: usado,
          restante: presupuesto - usado,
          proporcion: proporcion,
          situacion: situacion
        };
      })
      .sort(function (a, b) { return b.proporcion - a.proporcion; });
  }

  // Reemplaza un movimiento existente. Devuelve la lista de errores (vacía si quedó guardado).
  function actualizarMovimiento(estado, id, datos) {
    var idx = -1;
    estado.movimientos.forEach(function (m, i) { if (m.id === id) idx = i; });
    if (idx === -1) return ['No encontré ese movimiento.'];
    var m = crearMovimiento(datos);
    m.id = id;
    // Se conservan el vínculo con un pago fijo y la fecha de vencimiento original.
    var anterior = estado.movimientos[idx];
    ['recurrenciaId', 'mesPrevisto', 'fechaVencimiento'].forEach(function (k) {
      if (anterior[k] != null) m[k] = anterior[k];
    });
    var errores = validarMovimiento(m, estado);
    if (errores.length) return errores;
    estado.movimientos[idx] = m;
    return [];
  }

  // ---------- "Pagado" sin perder el vencimiento ----------

  // Marca un pendiente como realizado. Guarda la fecha original en fechaVencimiento y pone como
  // fecha la del pago (hoy, si no se indica otra). Devuelve la lista de errores.
  function marcarPagado(estado, id, fechaPago) {
    var m = indexar(estado.movimientos)[id];
    if (!m) return ['No encontré ese movimiento.'];
    if (m.estado !== 'pendiente') return ['Ese movimiento ya está realizado.'];
    var f = fechaPago || hoyISO();
    if (!esFechaISO(f)) return ['La fecha de pago no es válida.'];
    if (!m.fechaVencimiento) m.fechaVencimiento = m.fecha;
    m.fecha = f;
    m.estado = 'realizado';
    return [];
  }

  // ---------- Pagos fijos (recurrentes) ----------
  //
  // Un pago fijo: { id, nombre, categoriaId, cuentaId, diaVencimiento (1-31), cadaMeses (1 = todos
  // los meses), desde: "AAAA-MM", hasta: "AAAA-MM" o null, creado: "AAAA-MM",
  // importes: [{ desde, monto }], excepciones: [{ mes, tipo: 'omitir' | 'monto' | 'fecha', valor }] }.
  // Las ocurrencias de cada mes se calculan, no se guardan. Un pago es un movimiento realizado con
  // recurrenciaId, mesPrevisto y fechaVencimiento: cuenta para su mesPrevisto, no para el mes de su fecha.

  var TIPOS_EXCEPCION = ['omitir', 'monto', 'fecha'];

  function porDesde(a, b) {
    return a.desde < b.desde ? -1 : (a.desde > b.desde ? 1 : 0);
  }

  function sumarMeses(mes, n) {
    var total = Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1 + n;
    return Math.floor(total / 12) + '-' + pad2((total % 12) + 1);
  }

  function mesesEntre(desde, hasta) {
    return (Number(hasta.slice(0, 4)) - Number(desde.slice(0, 4))) * 12 +
      Number(hasta.slice(5, 7)) - Number(desde.slice(5, 7));
  }

  // Día de vencimiento en un mes. Si el mes es más corto (29, 30 o 31), el último día del mes.
  function fechaDelMes(mes, dia) {
    var ultimo = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
    return mes + '-' + pad2(Math.min(dia, ultimo));
  }

  // Importe del mes: el último tramo que empezó en o antes de ese mes.
  function importeDelMes(r, mes) {
    var tramos = (r.importes || []).slice().sort(porDesde);
    var monto = tramos.length ? tramos[0].monto : 0;
    tramos.forEach(function (t) { if (t.desde <= mes) monto = t.monto; });
    return monto;
  }

  function excepcionDe(r, mes, tipo) {
    return (r.excepciones || []).find(function (e) { return e.mes === mes && e.tipo === tipo; }) || null;
  }

  function buscarRecurrente(estado, id) {
    return (estado.recurrentes || []).find(function (r) { return r.id === id; }) || null;
  }

  // Estado de un mes de un pago fijo:
  // omitida (excepción "omitir"), pagada (los pagos alcanzan el importe), parcial (pagó menos),
  // anterior (mes previo a la creación, sin pago: no cuenta como deuda), vencida (pasó la fecha)
  // o pendiente.
  function ocurrenciaDe(estado, r, mes, hoy) {
    var exMonto = excepcionDe(r, mes, 'monto');
    var exFecha = excepcionDe(r, mes, 'fecha');
    var monto = exMonto ? exMonto.valor : importeDelMes(r, mes);
    var fecha = exFecha ? exFecha.valor : fechaDelMes(mes, r.diaVencimiento);
    var pagos = estado.movimientos.filter(function (m) {
      return m.recurrenciaId === r.id && m.mesPrevisto === mes && m.estado === 'realizado';
    });
    var pagado = sumaMontos(pagos);
    var situacion;
    if (excepcionDe(r, mes, 'omitir')) situacion = 'omitida';
    else if (pagado >= monto) situacion = 'pagada';
    else if (pagado > 0) situacion = 'parcial';
    else if (mes < (r.creado || r.desde)) situacion = 'anterior';
    else if (fecha < hoy) situacion = 'vencida';
    else situacion = 'pendiente';
    return {
      recurrenciaId: r.id,
      nombre: r.nombre,
      categoriaId: r.categoriaId,
      cuentaId: r.cuentaId,
      mes: mes,
      fecha: fecha,
      monto: monto,
      pagado: pagado,
      restante: Math.max(monto - pagado, 0),
      estado: situacion,
      pagos: pagos
    };
  }

  // Ocurrencias de todos los pagos fijos entre dos meses ("AAAA-MM", inclusive), por fecha.
  function ocurrencias(estado, desdeMes, hastaMes, hoy) {
    var h = hoy || hoyISO();
    var lista = [];
    (estado.recurrentes || []).forEach(function (r) {
      var inicio = r.desde > desdeMes ? r.desde : desdeMes;
      var fin = r.hasta && r.hasta < hastaMes ? r.hasta : hastaMes;
      var cada = r.cadaMeses || 1;
      for (var mes = inicio; mes <= fin; mes = sumarMeses(mes, 1)) {
        if (mesesEntre(r.desde, mes) % cada === 0) lista.push(ocurrenciaDe(estado, r, mes, h));
      }
    });
    return lista.sort(porFecha);
  }

  // Lo que falta pagar de los pagos fijos (pendiente, vencida o parcial, por lo que resta) hasta
  // 'hastaFecha', con la forma de un gasto pendiente para sumarlo a los pagos.
  // Si ya hay un movimiento pendiente cargado para ese pago fijo y mes, no se cuenta dos veces.
  function ocurrenciasPorPagar(estado, hoy, hastaFecha) {
    var recs = estado.recurrentes || [];
    if (!recs.length) return [];
    var desde = recs.map(function (r) { return r.desde; }).sort()[0];
    var cargadas = {};
    estado.movimientos.forEach(function (m) {
      if (m.estado === 'pendiente' && m.recurrenciaId) cargadas[m.recurrenciaId + '|' + m.mesPrevisto] = true;
    });
    return ocurrencias(estado, desde, hastaFecha.slice(0, 7), hoy)
      .filter(function (o) {
        return ['pendiente', 'vencida', 'parcial'].indexOf(o.estado) !== -1 &&
          o.fecha <= hastaFecha && !cargadas[o.recurrenciaId + '|' + o.mes];
      })
      .map(function (o) {
        return {
          id: 'rec-' + o.recurrenciaId + '-' + o.mes,
          ocurrencia: true,
          recurrenciaId: o.recurrenciaId,
          mesPrevisto: o.mes,
          nombre: o.nombre,
          situacion: o.estado,
          tipo: 'gasto',
          estado: 'pendiente',
          fecha: o.fecha,
          monto: o.restante,
          cuentaId: o.cuentaId,
          cuentaDestinoId: null,
          categoriaId: o.categoriaId,
          nota: ''
        };
      });
  }

  // Errores de un pago fijo (vacía si está bien).
  function validarRecurrente(r, estado) {
    var errores = [];
    var cat = indexar(estado.categorias)[r.categoriaId];
    if (!nombreValido(r.nombre)) errores.push('Poné un nombre de 1 a 40 caracteres.');
    if (!cat || cat.tipo !== 'gasto') errores.push('Elegí una categoría de gasto.');
    if (!indexar(estado.cuentas)[r.cuentaId]) errores.push('Elegí una cuenta.');
    if (!(Number.isInteger(r.diaVencimiento) && r.diaVencimiento >= 1 && r.diaVencimiento <= 31)) {
      errores.push('El día de vencimiento tiene que ser de 1 a 31.');
    }
    if (!(Number.isInteger(r.cadaMeses) && r.cadaMeses >= 1 && r.cadaMeses <= 12)) {
      errores.push('Cada cuántos meses: de 1 a 12.');
    }
    if (!MES_VALIDO.test(String(r.desde))) errores.push('Elegí desde qué mes.');
    if (r.hasta != null && !(MES_VALIDO.test(String(r.hasta)) && r.hasta >= r.desde)) {
      errores.push('El mes de fin tiene que ser igual o posterior al de inicio.');
    }
    if (!Array.isArray(r.importes) || !r.importes.length || !r.importes.every(function (t) {
      return t && MES_VALIDO.test(String(t.desde)) && Number.isInteger(t.monto) && t.monto > 0;
    })) {
      errores.push('Ingresá un monto mayor que cero.');
    }
    if (!Array.isArray(r.excepciones) || !r.excepciones.every(function (e) {
      if (!e || !MES_VALIDO.test(String(e.mes)) || TIPOS_EXCEPCION.indexOf(e.tipo) === -1) return false;
      if (e.tipo === 'monto') return Number.isInteger(e.valor) && e.valor > 0;
      if (e.tipo === 'fecha') return esFechaISO(e.valor);
      return true;
    })) {
      errores.push('Hay una excepción de mes con datos no válidos.');
    }
    return errores;
  }

  // Alta de un pago fijo desde un formulario: { nombre, categoriaId, cuentaId, monto, diaVencimiento,
  // cadaMeses, desde, hasta }. 'hoy' fija el mes de creación. Devuelve la lista de errores.
  function crearRecurrente(estado, d, hoy) {
    var desde = String(d.desde || '');
    var r = {
      id: uid(),
      nombre: String(d.nombre == null ? '' : d.nombre).trim(),
      categoriaId: d.categoriaId || null,
      cuentaId: d.cuentaId || null,
      diaVencimiento: Number(d.diaVencimiento),
      cadaMeses: d.cadaMeses ? Number(d.cadaMeses) : 1,
      desde: desde,
      hasta: d.hasta ? String(d.hasta) : null,
      creado: (hoy || hoyISO()).slice(0, 7),
      importes: [{ desde: desde, monto: parseMonto(d.monto) }],
      excepciones: []
    };
    var errores = validarRecurrente(r, estado);
    if (errores.length) return errores;
    if (!Array.isArray(estado.recurrentes)) estado.recurrentes = [];
    estado.recurrentes.push(r);
    return [];
  }

  // Cambia nombre, categoría, cuenta, día o frecuencia. El importe se cambia con cambiarImporte().
  function editarRecurrente(estado, id, d) {
    var r = buscarRecurrente(estado, id);
    if (!r) return ['No encontré ese pago fijo.'];
    var copia = Object.assign({}, r, {
      nombre: String(d.nombre == null ? '' : d.nombre).trim(),
      categoriaId: d.categoriaId || null,
      cuentaId: d.cuentaId || null,
      diaVencimiento: Number(d.diaVencimiento),
      cadaMeses: d.cadaMeses ? Number(d.cadaMeses) : 1
    });
    var errores = validarRecurrente(copia, estado);
    if (errores.length) return errores;
    Object.assign(r, copia);
    return [];
  }

  // Nuevo importe desde un mes en adelante (los meses anteriores no cambian).
  function cambiarImporte(estado, id, desdeMes, monto) {
    var r = buscarRecurrente(estado, id);
    if (!r) return ['No encontré ese pago fijo.'];
    var n = parseMonto(monto);
    if (!MES_VALIDO.test(String(desdeMes))) return ['Elegí desde qué mes cambia el importe.'];
    if (desdeMes < r.desde) return ['El cambio no puede ser antes del inicio del pago fijo.'];
    if (!(n > 0)) return ['Ingresá un monto mayor que cero.'];
    r.importes = r.importes.filter(function (t) { return t.desde !== desdeMes; })
      .concat([{ desde: desdeMes, monto: n }])
      .sort(porDesde);
    return [];
  }

  // Termina un pago fijo en un mes (el último que se paga). No borra nada.
  function finalizarRecurrente(estado, id, hastaMes) {
    var r = buscarRecurrente(estado, id);
    if (!r) return ['No encontré ese pago fijo.'];
    if (!MES_VALIDO.test(String(hastaMes))) return ['Elegí el último mes que se paga.'];
    if (hastaMes < r.desde) return ['El último mes no puede ser antes del inicio.'];
    r.hasta = hastaMes;
    return [];
  }

  // Borra un pago fijo, solo si nunca tuvo pagos. Si tiene, hay que finalizarlo.
  function borrarRecurrente(estado, id) {
    if (!buscarRecurrente(estado, id)) return ['No encontré ese pago fijo.'];
    if (estado.movimientos.some(function (m) { return m.recurrenciaId === id; })) {
      return ['Tiene pagos registrados: finalizalo en vez de borrarlo.'];
    }
    estado.recurrentes = estado.recurrentes.filter(function (r) { return r.id !== id; });
    return [];
  }

  // Excepción de un mes: 'omitir' (ese mes no se paga), 'monto' (otro monto) o 'fecha' (otro día).
  // Reemplaza una excepción anterior del mismo mes y tipo.
  function ponerExcepcion(estado, id, mes, tipo, valor) {
    var r = buscarRecurrente(estado, id);
    if (!r) return ['No encontré ese pago fijo.'];
    if (!MES_VALIDO.test(String(mes))) return ['El mes no es válido.'];
    if (TIPOS_EXCEPCION.indexOf(tipo) === -1) return ['Ese cambio no existe.'];
    var e = { mes: mes, tipo: tipo, valor: null };
    if (tipo === 'monto') {
      e.valor = parseMonto(valor);
      if (!(e.valor > 0)) return ['Ingresá un monto mayor que cero.'];
    } else if (tipo === 'fecha') {
      if (!esFechaISO(valor)) return ['La fecha no es válida.'];
      e.valor = valor;
    }
    r.excepciones = (r.excepciones || []).filter(function (x) { return !(x.mes === mes && x.tipo === tipo); });
    r.excepciones.push(e);
    return [];
  }

  function quitarExcepcion(estado, id, mes, tipo) {
    var r = buscarRecurrente(estado, id);
    if (!r) return ['No encontré ese pago fijo.'];
    var antes = (r.excepciones || []).length;
    r.excepciones = (r.excepciones || []).filter(function (x) { return !(x.mes === mes && x.tipo === tipo); });
    return r.excepciones.length < antes ? [] : ['No había ese cambio en ese mes.'];
  }

  // Registra el pago de un mes de un pago fijo: un gasto realizado con recurrenciaId, mesPrevisto y
  // fechaVencimiento. El monto, si no se indica, es lo que falta pagar de ese mes.
  function pagarOcurrencia(estado, id, mes, fechaPago, monto) {
    var r = buscarRecurrente(estado, id);
    if (!r) return ['No encontré ese pago fijo.'];
    if (!MES_VALIDO.test(String(mes))) return ['El mes no es válido.'];
    var o = ocurrenciaDe(estado, r, mes, hoyISO());
    if (o.estado === 'pagada') return ['Ese mes ya está pagado.'];
    var m = crearMovimiento({
      tipo: 'gasto',
      fecha: fechaPago || hoyISO(),
      monto: monto != null && monto !== '' ? monto : o.restante,
      estado: 'realizado',
      cuentaId: r.cuentaId,
      categoriaId: r.categoriaId,
      nota: r.nombre
    });
    m.recurrenciaId = r.id;
    m.mesPrevisto = mes;
    m.fechaVencimiento = o.fecha;
    var errores = validarMovimiento(m, estado);
    if (errores.length) return errores;
    estado.movimientos.push(m);
    return [];
  }

  // ---------- Mejoras chicas ----------

  // Renombra una cuenta o una categoría. Los movimientos guardan el id, así que no se tocan.
  function renombrar(estado, coleccion, id, nombre) {
    if (coleccion !== 'cuentas' && coleccion !== 'categorias') return ['No se puede renombrar eso.'];
    var lista = estado[coleccion];
    var item = indexar(lista)[id];
    if (!item) return ['No encontré lo que querés renombrar.'];
    var t = String(nombre == null ? '' : nombre).trim();
    if (!nombreValido(t)) return ['Poné un nombre de 1 a 40 caracteres.'];
    var repetido = lista.some(function (x) {
      return x.id !== id && x.nombre.toLowerCase() === t.toLowerCase() &&
        (coleccion === 'cuentas' || x.tipo === item.tipo);
    });
    if (repetido) return ['Ya existe ' + (coleccion === 'cuentas' ? 'una cuenta' : 'una categoría') + ' con ese nombre.'];
    item.nombre = t;
    return [];
  }

  // Cambia el texto de una nota. Mismas reglas que al crearla.
  function editarNota(estado, id, texto) {
    var n = indexar(estado.notas || [])[id];
    if (!n) return ['No encontré esa nota.'];
    var t = String(texto == null ? '' : texto).trim();
    if (!t) return ['Escribí algo para anotar.'];
    if (t.length > 300) return ['La nota es demasiado larga (máximo 300 caracteres).'];
    n.texto = t;
    return [];
  }

  // Notas de hoy a 'dias' días (7 por defecto), por fecha.
  function notasProximas(estado, hoy, dias) {
    var limite = sumarDias(hoy, dias || 7);
    return (estado.notas || [])
      .filter(function (n) { return n.fecha >= hoy && n.fecha <= limite; })
      .sort(porFecha);
  }

  // Transferencias pendientes, por fecha.
  function transferenciasPendientes(estado) {
    return estado.movimientos
      .filter(function (m) { return m.tipo === 'transferencia' && m.estado === 'pendiente'; })
      .sort(porFecha);
  }

  // ---------- Calendario ----------

  // Fecha de Pascua (calendario gregoriano, algoritmo de Meeus/Jones/Butcher).
  function pascua(anio) {
    var a = anio % 19;
    var b = Math.floor(anio / 100);
    var c = anio % 100;
    var d = Math.floor(b / 4);
    var e = b % 4;
    var f = Math.floor((b + 8) / 25);
    var g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4);
    var k = c % 4;
    var l = (32 + 2 * e + 2 * i - h - k) % 7;
    var m = Math.floor((a + 11 * h + 22 * l) / 451);
    var mes = Math.floor((h + l - 7 * m + 114) / 31);
    var dia = ((h + l - 7 * m + 114) % 31) + 1;
    return anio + '-' + pad2(mes) + '-' + pad2(dia);
  }

  // Feriados nacionales según la Ley Nº 7544/2025 (Art. 1 y 2).
  // "movil": el Poder Ejecutivo puede pasarlo a un lunes cercano por decreto (Art. 3).
  // Los nombres se guardan también en los ajustes, así que no conviene cambiarlos sin revisar.
  var FERIADOS_LEY = [
    { fecha: '01-01', nombre: 'Año Nuevo', movil: false },
    { fecha: '03-01', nombre: 'Día de los Héroes de la Patria', movil: true },
    { semanaSanta: -3, nombre: 'Jueves Santo', movil: false },
    { semanaSanta: -2, nombre: 'Viernes Santo', movil: false },
    { fecha: '05-01', nombre: 'Día de los Trabajadores', movil: false },
    { fecha: '05-14', nombre: 'Día de la Independencia Nacional', movil: false },
    { fecha: '05-15', nombre: 'Día de la Independencia Nacional', movil: false },
    { fecha: '06-12', nombre: 'Día de la Paz del Chaco', movil: true },
    { fecha: '06-20', nombre: 'Día de la Jura de la Constitución', movil: true },
    { fecha: '08-15', nombre: 'Día de la Fundación de Asunción', movil: false },
    { fecha: '09-29', nombre: 'Día de la Batalla de Boquerón', movil: true },
    { fecha: '12-08', nombre: 'Día de la Virgen de Caacupé', movil: false },
    { fecha: '12-25', nombre: 'Navidad', movil: false }
  ];

  // Lista de feriados de un año. "ajustes" son los cambios hechos en Ajustes:
  // { fecha, nombre, accion: 'quitar' | 'agregar' }, se aplican en orden.
  // Cada feriado trae: fecha, nombre, movil y origen ('ley' o 'ajuste').
  function feriadosNacionales(anio, ajustes) {
    var santo = pascua(anio);
    var moviles = Object.create(null);
    var lista = FERIADOS_LEY.map(function (f) {
      if (f.movil) moviles[f.nombre] = true;
      return {
        fecha: f.fecha ? anio + '-' + f.fecha : sumarDias(santo, f.semanaSanta),
        nombre: f.nombre,
        movil: f.movil,
        origen: 'ley'
      };
    });
    (Array.isArray(ajustes) ? ajustes : []).forEach(function (a) {
      if (!a || !esFechaISO(a.fecha) || Number(a.fecha.slice(0, 4)) !== anio) return;
      if (a.accion === 'quitar') {
        lista = lista.filter(function (f) { return !(f.fecha === a.fecha && f.nombre === a.nombre); });
      } else if (a.accion === 'agregar') {
        lista.push({ fecha: a.fecha, nombre: a.nombre, movil: moviles[a.nombre] === true, origen: 'ajuste' });
      }
    });
    return lista.sort(function (x, y) { return x.fecha < y.fecha ? -1 : (x.fecha > y.fecha ? 1 : 0); });
  }

  // El feriado móvil tal como lo fija la ley para ese año (sin ajustes), o null.
  function feriadoMovilDeLey(anio, nombre) {
    return feriadosNacionales(anio).find(function (f) {
      return f.origen === 'ley' && f.movil && f.nombre === nombre;
    }) || null;
  }

  // Mueve un feriado móvil a otra fecha del mismo año. Si la nueva fecha es la de la ley,
  // no queda ajuste. Devuelve { ajustes, errores } sin modificar la lista que recibe.
  function moverFeriado(ajustes, anio, nombre, nuevaFecha) {
    var lista = Array.isArray(ajustes) ? ajustes : [];
    var base = feriadoMovilDeLey(anio, nombre);
    if (!base) return { ajustes: lista, errores: ['Ese feriado no se puede mover.'] };
    if (!esFechaISO(nuevaFecha) || Number(nuevaFecha.slice(0, 4)) !== anio) {
      return { ajustes: lista, errores: ['La nueva fecha tiene que ser un día del año ' + anio + '.'] };
    }
    var resto = lista.filter(function (a) {
      return !(a && a.nombre === nombre && Number(String(a.fecha).slice(0, 4)) === anio);
    });
    if (nuevaFecha !== base.fecha) {
      resto.push({ fecha: base.fecha, nombre: nombre, accion: 'quitar' });
      resto.push({ fecha: nuevaFecha, nombre: nombre, accion: 'agregar' });
    }
    return { ajustes: resto, errores: [] };
  }

  // Vuelve un feriado móvil a la fecha que fija la ley.
  function restaurarFeriado(ajustes, anio, nombre) {
    var base = feriadoMovilDeLey(anio, nombre);
    if (!base) return { ajustes: ajustes, errores: ['Ese feriado no tiene fecha de ley para volver.'] };
    return moverFeriado(ajustes, anio, nombre, base.fecha);
  }

  // Agrega un feriado extra (por ejemplo, uno decretado). Devuelve { ajustes, errores }.
  function agregarFeriado(ajustes, fecha, nombre) {
    var lista = Array.isArray(ajustes) ? ajustes : [];
    var t = String(nombre == null ? '' : nombre).trim();
    var errores = [];
    if (!esFechaISO(fecha)) errores.push('La fecha no es válida.');
    if (!t) errores.push('Poné un nombre para el feriado.');
    if (t.length > 40) errores.push('El nombre no puede tener más de 40 caracteres.');
    if (!errores.length && lista.some(function (a) {
      return a && a.accion === 'agregar' && a.fecha === fecha && a.nombre === t;
    })) {
      errores.push('Ese feriado ya está agregado.');
    }
    if (errores.length) return { ajustes: lista, errores: errores };
    return { ajustes: lista.concat([{ fecha: fecha, nombre: t, accion: 'agregar' }]), errores: [] };
  }

  // Quita un feriado agregado a mano. No sirve para los de la ley. Devuelve { ajustes, errores }.
  function quitarFeriadoAgregado(ajustes, fecha, nombre) {
    var lista = Array.isArray(ajustes) ? ajustes : [];
    var nuevos = lista.filter(function (a) {
      return !(a && a.accion === 'agregar' && a.fecha === fecha && a.nombre === nombre);
    });
    if (nuevos.length === lista.length) {
      return { ajustes: lista, errores: ['No encontré ese feriado agregado.'] };
    }
    return { ajustes: nuevos, errores: [] };
  }

  // Un mes del calendario: celdas en semanas que empiezan en lunes (null = día vacío).
  function construirMes(estado, anio, mes, hoy) {
    var diasMes = new Date(anio, mes, 0).getDate();
    var sangria = (new Date(anio, mes - 1, 1).getDay() + 6) % 7;
    var feriados = {};
    feriadosNacionales(anio, estado.feriadosAjustes).forEach(function (f) { feriados[f.fecha] = f.nombre; });
    var movs = {};
    estado.movimientos.forEach(function (m) {
      (movs[m.fecha] = movs[m.fecha] || []).push(m);
    });
    var notas = {};
    (estado.notas || []).forEach(function (n) {
      (notas[n.fecha] = notas[n.fecha] || []).push(n);
    });
    var mesTexto = anio + '-' + pad2(mes);
    var ocur = {};
    ocurrencias(estado, mesTexto, mesTexto, hoy).forEach(function (o) {
      if (o.estado !== 'anterior') (ocur[o.fecha] = ocur[o.fecha] || []).push(o);
    });

    var celdas = [];
    for (var i = 0; i < sangria; i++) celdas.push(null);
    for (var d = 1; d <= diasMes; d++) {
      var fecha = anio + '-' + pad2(mes) + '-' + pad2(d);
      celdas.push({
        fecha: fecha,
        dia: d,
        esHoy: fecha === hoy,
        feriado: feriados[fecha] || null,
        movimientos: movs[fecha] || [],
        notas: notas[fecha] || [],
        ocurrencias: ocur[fecha] || []
      });
    }
    while (celdas.length % 7 !== 0) celdas.push(null);
    return { anio: anio, mes: mes, celdas: celdas };
  }

  // Anota algo en un día. Devuelve la lista de errores (vacía si quedó anotado).
  function crearNota(estado, fecha, texto) {
    var t = String(texto == null ? '' : texto).trim();
    if (!esFechaISO(fecha)) return ['La fecha no es válida.'];
    if (!t) return ['Escribí algo para anotar.'];
    if (t.length > 300) return ['La nota es demasiado larga (máximo 300 caracteres).'];
    if (!Array.isArray(estado.notas)) estado.notas = [];
    estado.notas.push({ id: uid(), fecha: fecha, texto: t });
    return [];
  }

  function borrarNota(estado, id) {
    var antes = (estado.notas || []).length;
    estado.notas = (estado.notas || []).filter(function (n) { return n.id !== id; });
    return estado.notas.length < antes;
  }

  // ---------- Respaldos ----------

  // Completa un estado con los campos que faltan en datos anteriores. No valida: eso lo hace importarJSON().
  function completarEstado(datos) {
    datos.categorias = datos.categorias.map(function (c) {
      var base = c && typeof c === 'object' ? c : {};
      var tramos = Array.isArray(base.presupuestos)
        ? base.presupuestos.filter(function (p) {
            return p && MES_VALIDO.test(String(p.desde)) && Number.isInteger(p.monto) && p.monto >= 0;
          }).sort(porDesde)
        : [];
      return Object.assign({}, base, { presupuestos: tramos });
    });
    datos.recurrentes = Array.isArray(datos.recurrentes)
      ? datos.recurrentes.map(function (r) {
          if (!r || typeof r !== 'object') return r;
          return Object.assign({}, r, {
            cadaMeses: r.cadaMeses == null ? 1 : r.cadaMeses,
            hasta: r.hasta || null,
            creado: MES_VALIDO.test(String(r.creado)) ? r.creado : r.desde,
            importes: Array.isArray(r.importes) ? r.importes.slice().sort(porDesde) : [],
            excepciones: Array.isArray(r.excepciones) ? r.excepciones : []
          });
        })
      : [];
    datos.notas = Array.isArray(datos.notas)
      ? datos.notas.filter(function (n) {
          return n && esFechaISO(n.fecha) && typeof n.texto === 'string' && n.texto.trim() !== '';
        })
      : [];
    datos.feriadosAjustes = Array.isArray(datos.feriadosAjustes) ? datos.feriadosAjustes : [];
    return datos;
  }

  // Lleva un estado o respaldo a la versión actual de los datos, paso a paso.
  // Cada cambio de formato agrega un paso aquí y sube VERSION_DATOS. Lanza error si el dato
  // viene de una versión más nueva que esta app, para no tocar datos que no entiende.
  // 'hoy' (opcional) fija el mes desde el que vale el presupuesto migrado.
  function migrar(datos, hoy) {
    var v = Number(datos.version) || 0; // los respaldos viejos no tenían versión
    if (v > VERSION_DATOS) {
      throw new Error('Este respaldo es de una versión más nueva de la app. Actualizá la app para abrirlo.');
    }
    // v 0 → 1: sin cambios de formato (solo faltan campos que completarEstado agrega).
    // v 1 → 2: el presupuesto único pasa a ser un tramo que vale desde el mes de la migración,
    // y se agrega la lista de pagos fijos.
    if (v < 2) {
      var mesActual = (hoy || hoyISO()).slice(0, 7);
      datos.categorias = datos.categorias.map(function (c) {
        if (!c || typeof c !== 'object') return c;
        var n = Object.assign({}, c);
        var monto = Math.round(Number(n.presupuesto) || 0);
        delete n.presupuesto;
        n.presupuestos = monto > 0 ? [{ desde: mesActual, monto: monto }] : [];
        return n;
      });
      if (!Array.isArray(datos.recurrentes)) datos.recurrentes = [];
      // eslint-disable-next-line no-useless-assignment -- deja v al día para la próxima migración
      v = 2;
    }
    datos.version = VERSION_DATOS;
    return completarEstado(datos);
  }

  function revisarIds(lista, etiqueta) {
    var vistos = new Set();
    lista.forEach(function (x) {
      if (!x || typeof x.id !== 'string' || !ID_VALIDO.test(x.id)) {
        throw new Error('Hay ' + etiqueta + ' con un identificador no válido. No se importó nada.');
      }
      if (vistos.has(x.id)) {
        throw new Error('Hay ' + etiqueta + ' con un identificador repetido. No se importó nada.');
      }
      vistos.add(x.id);
    });
  }

  function nombreValido(s) {
    var t = typeof s === 'string' ? s.trim() : '';
    return t.length >= 1 && t.length <= 40;
  }

  // Lee un respaldo. Lanza error si el archivo no sirve; no toca nada si falla.
  function importarJSON(texto) {
    var datos = JSON.parse(texto);
    if (!datos || !Array.isArray(datos.cuentas) || !Array.isArray(datos.categorias) || !Array.isArray(datos.movimientos)) {
      throw new Error('El archivo no es un respaldo de esta app.');
    }
    migrar(datos);
    revisarIds(datos.cuentas, 'cuentas');
    revisarIds(datos.categorias, 'categorías');
    revisarIds(datos.movimientos, 'movimientos');
    revisarIds(datos.notas, 'notas');
    revisarIds(datos.recurrentes, 'pagos fijos');
    datos.recurrentes.forEach(function (r) {
      if (validarRecurrente(r, datos).length) {
        throw new Error('Hay un pago fijo con datos no válidos. No se importó nada.');
      }
    });
    var idsRecurrentes = indexar(datos.recurrentes);
    if (datos.movimientos.some(function (m) { return m && m.recurrenciaId != null && !idsRecurrentes[m.recurrenciaId]; })) {
      throw new Error('Hay pagos de un pago fijo que no existe. No se importó nada.');
    }
    datos.cuentas.concat(datos.categorias).forEach(function (x) {
      if (!nombreValido(x.nombre)) {
        throw new Error('Hay un nombre de cuenta o categoría vacío o de más de 40 caracteres. No se importó nada.');
      }
    });
    datos.notas.forEach(function (n) {
      if (n.texto.trim().length > 300) {
        throw new Error('Hay una nota de más de 300 caracteres. No se importó nada.');
      }
    });
    datos.feriadosAjustes.forEach(function (a) {
      if (!a || ['agregar', 'quitar'].indexOf(a.accion) === -1 || !esFechaISO(a.fecha) || !nombreValido(a.nombre)) {
        throw new Error('Hay un feriado ajustado con datos no válidos. No se importó nada.');
      }
    });
    var malos = datos.movimientos.filter(function (m) {
      return validarMovimiento(m, datos).length > 0;
    });
    if (malos.length) {
      throw new Error('Hay ' + malos.length + ' movimientos con datos incompletos. No se importó nada.');
    }
    return datos;
  }

  var API = {
    VERSION_DATOS: VERSION_DATOS,
    TIPOS: TIPOS,
    ESTADOS: ESTADOS,
    AREAS: AREAS,
    uid: uid,
    hoyISO: hoyISO,
    sumarDias: sumarDias,
    parseMonto: parseMonto,
    formatearNumero: formatearNumero,
    formatearMonto: formatearMonto,
    nuevoEstado: nuevoEstado,
    completarEstado: completarEstado,
    crearMovimiento: crearMovimiento,
    validarMovimiento: validarMovimiento,
    calcularSaldos: calcularSaldos,
    resumenCuentas: resumenCuentas,
    resumenPendientes: resumenPendientes,
    resumenMes: resumenMes,
    estadoPresupuestos: estadoPresupuestos,
    actualizarMovimiento: actualizarMovimiento,
    pascua: pascua,
    feriadosNacionales: feriadosNacionales,
    moverFeriado: moverFeriado,
    restaurarFeriado: restaurarFeriado,
    agregarFeriado: agregarFeriado,
    quitarFeriadoAgregado: quitarFeriadoAgregado,
    construirMes: construirMes,
    crearNota: crearNota,
    borrarNota: borrarNota,
    cuentaEnUso: cuentaEnUso,
    categoriaEnUso: categoriaEnUso,
    exportarCSV: exportarCSV,
    exportarJSON: exportarJSON,
    exportarICS: exportarICS,
    presupuestoVigente: presupuestoVigente,
    fijarPresupuesto: fijarPresupuesto,
    marcarPagado: marcarPagado,
    sumarMeses: sumarMeses,
    ocurrencias: ocurrencias,
    ocurrenciasPorPagar: ocurrenciasPorPagar,
    crearRecurrente: crearRecurrente,
    editarRecurrente: editarRecurrente,
    cambiarImporte: cambiarImporte,
    finalizarRecurrente: finalizarRecurrente,
    borrarRecurrente: borrarRecurrente,
    ponerExcepcion: ponerExcepcion,
    quitarExcepcion: quitarExcepcion,
    pagarOcurrencia: pagarOcurrencia,
    importeDelMes: importeDelMes,
    renombrar: renombrar,
    editarNota: editarNota,
    notasProximas: notasProximas,
    transferenciasPendientes: transferenciasPendientes,
    recordatorioRespaldo: recordatorioRespaldo,
    diasEntre: diasEntre,
    importarJSON: importarJSON,
    migrar: migrar,
    resumenDisponible: resumenDisponible,
    proyeccionSaldo: proyeccionSaldo,
    categoriasFrecuentes: categoriasFrecuentes,
    montoEnPalabras: montoEnPalabras,
    mesAnterior: mesAnterior,
    variacionPorcentual: variacionPorcentual,
    mesesConMovimientos: mesesConMovimientos,
    netoRealizado: netoRealizado,
    buscarMovimientos: buscarMovimientos
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  raiz.Logica = API;
})(typeof window !== 'undefined' ? window : globalThis);
