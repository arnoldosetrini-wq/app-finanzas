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

  var VERSION_DATOS = 1;
  var TIPOS = ['gasto', 'ingreso', 'transferencia'];
  var ESTADOS = ['realizado', 'pendiente'];
  var AREAS = ['personal', 'proyecta'];
  var ID_VALIDO = /^[a-z0-9]+$/;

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
        return { id: uid(), nombre: c.nombre, tipo: c.tipo, area: c.area, presupuesto: 0 };
      }),
      movimientos: [],
      notas: [],
      feriadosAjustes: []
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
  function resumenPendientes(estado, hoy, dias) {
    var limite = sumarDias(hoy, dias || 30);
    var pendientes = estado.movimientos
      .filter(function (m) { return m.estado === 'pendiente'; })
      .sort(porFecha);
    var pagos = pendientes.filter(function (m) { return m.tipo === 'gasto'; });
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

  function cuentaEnUso(estado, id) {
    return estado.movimientos.some(function (m) {
      return m.cuentaId === id || m.cuentaDestinoId === id;
    });
  }

  function categoriaEnUso(estado, id) {
    return estado.movimientos.some(function (m) { return m.categoriaId === id; });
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
    estado.movimientos
      .filter(function (m) {
        return m.estado === 'pendiente' && m.tipo === 'gasto' && m.fecha >= hoy && m.fecha <= limite;
      })
      .sort(porFecha)
      .forEach(function (m) {
        var cat = categorias[m.categoriaId];
        var cuenta = cuentas[m.cuentaId];
        var titulo = 'Pagar: ' + (cat ? cat.nombre : 'Sin categoría') + ' ' + formatearMonto(m.monto);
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

  // Presupuesto mensual por categoría de gasto (solo las que tienen presupuesto cargado).
  // 'alerta' desde el 80 % (como en el Excel), 'excedido' desde el 100 %.
  function estadoPresupuestos(estado, mes, umbralAlerta) {
    var umbral = umbralAlerta || 0.8;
    var gastado = {};
    estado.movimientos.forEach(function (m) {
      if (m.estado !== 'realizado' || m.tipo !== 'gasto' || m.fecha.slice(0, 7) !== mes) return;
      gastado[m.categoriaId] = (gastado[m.categoriaId] || 0) + m.monto;
    });
    return estado.categorias
      .filter(function (c) { return c.tipo === 'gasto' && (Number(c.presupuesto) || 0) > 0; })
      .map(function (c) {
        var presupuesto = Number(c.presupuesto);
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
    var errores = validarMovimiento(m, estado);
    if (errores.length) return errores;
    estado.movimientos[idx] = m;
    return [];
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
        notas: notas[fecha] || []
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
      return Object.assign({}, base, { presupuesto: Number(base.presupuesto) || 0 });
    });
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
  function migrar(datos) {
    var v = Number(datos.version) || 0; // los respaldos viejos no tenían versión
    if (v > VERSION_DATOS) {
      throw new Error('Este respaldo es de una versión más nueva de la app. Actualizá la app para abrirlo.');
    }
    // v 0 → 1: sin cambios de formato (solo faltan campos que completarEstado agrega).
    // Para un cambio futuro: if (v < 2) { ...transformar...; v = 2; }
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
    recordatorioRespaldo: recordatorioRespaldo,
    diasEntre: diasEntre,
    importarJSON: importarJSON,
    migrar: migrar,
    resumenDisponible: resumenDisponible,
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
