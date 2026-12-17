const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logica.js');

function estadoDePrueba() {
  const e = L.nuevoEstado();
  // Dejamos dos cuentas con saldo inicial para probar.
  e.cuentas[0].saldoInicial = 1000000; // Banco Continental
  e.cuentas[1].saldoInicial = 50000;   // Cooperativa
  e.cuentas[1].nombre = 'Cooperativa Universitaria';
  return e;
}

function cat(e, nombre) {
  return e.categorias.find((c) => c.nombre === nombre);
}

function agregar(e, datos) {
  const m = L.crearMovimiento(datos);
  const errores = L.validarMovimiento(m, e);
  assert.deepEqual(errores, [], 'el movimiento de prueba debería ser válido');
  e.movimientos.push(m);
  return m;
}

test('parseMonto quita separadores y tolera vacíos', () => {
  assert.equal(L.parseMonto('1.250.000'), 1250000);
  assert.equal(L.parseMonto('  400 000 '), 400000);
  assert.equal(L.parseMonto(''), 0);
  assert.equal(L.parseMonto(null), 0);
  assert.equal(L.parseMonto(12000), 12000);
});

test('formatearMonto usa separador de miles y prefijo de guaraníes', () => {
  assert.equal(L.formatearMonto(1250000), '₲ 1.250.000');
  assert.equal(L.formatearMonto(-500), '-₲ 500');
});

test('hoyISO y sumarDias trabajan con fechas locales', () => {
  assert.equal(L.hoyISO(new Date(2026, 10, 7)), '2026-11-07');
  assert.equal(L.sumarDias('2026-11-28', 5), '2026-12-03');
  assert.equal(L.sumarDias('2027-02-27', 1), '2027-02-28');
});

test('el saldo arranca en el saldo inicial y cambia con gastos e ingresos realizados', () => {
  const e = estadoDePrueba();
  agregar(e, { tipo: 'ingreso', fecha: '2026-11-06', monto: '9.000.000', estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Salario').id });
  agregar(e, { tipo: 'gasto', fecha: '2026-11-08', monto: '1.250.000', estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Alquiler').id });
  const r = L.resumenCuentas(e);
  const cont = r.cuentas.find((c) => c.nombre === 'Banco Continental');
  assert.equal(cont.saldo, 1000000 + 9000000 - 1250000);
});

test('lo pendiente no mueve saldos hasta marcarlo como realizado', () => {
  const e = estadoDePrueba();
  const m = agregar(e, { tipo: 'gasto', fecha: '2026-11-10', monto: 400000, estado: 'pendiente',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Posgrado').id });
  assert.equal(L.resumenCuentas(e).total, 1050000);
  m.estado = 'realizado';
  assert.equal(L.resumenCuentas(e).total, 650000);
});

test('una transferencia no cambia el total, solo mueve plata entre cuentas', () => {
  const e = estadoDePrueba();
  agregar(e, { tipo: 'transferencia', fecha: '2026-11-07', monto: 200000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, cuentaDestinoId: e.cuentas[1].id });
  const r = L.resumenCuentas(e);
  const cont = r.cuentas.find((c) => c.nombre === 'Banco Continental');
  const coop = r.cuentas.find((c) => c.nombre === 'Cooperativa Universitaria');
  assert.equal(cont.saldo, 800000);
  assert.equal(coop.saldo, 250000);
  assert.equal(r.total, 1050000);
});

test('las cuentas de ahorro no cuentan como disponible', () => {
  const e = estadoDePrueba();
  const ahorro = L.uid();
  e.cuentas.push({ id: ahorro, nombre: 'Ahorro', saldoInicial: 300000, ahorro: true });
  const r = L.resumenCuentas(e);
  assert.equal(r.total, 1350000);
  assert.equal(r.ahorro, 300000);
  assert.equal(r.disponible, 1050000);
});

test('vencidos y próximos se separan por fecha y solo cuentan pagos', () => {
  const e = estadoDePrueba();
  const hoy = '2026-11-07';
  agregar(e, { tipo: 'gasto', fecha: '2026-11-01', monto: 100000, estado: 'pendiente',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Contadora').id }); // vencido
  agregar(e, { tipo: 'gasto', fecha: '2026-11-08', monto: 1250000, estado: 'pendiente',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Alquiler').id }); // próximo
  agregar(e, { tipo: 'gasto', fecha: '2026-12-20', monto: 50000, estado: 'pendiente',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Gimnasio').id }); // fuera de 30 días
  agregar(e, { tipo: 'ingreso', fecha: '2026-11-15', monto: 800000, estado: 'pendiente',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Otros ingresos').id }); // por cobrar
  const p = L.resumenPendientes(e, hoy, 30);
  assert.equal(p.vencidos.length, 1);
  assert.equal(p.totalVencidos, 100000);
  assert.equal(p.proximos.length, 1);
  assert.equal(p.totalProximos, 1250000);
  assert.equal(p.totalCobros, 800000);
});

test('resumen del mes separa ingresos, gastos y gastos por área', () => {
  const e = estadoDePrueba();
  agregar(e, { tipo: 'ingreso', fecha: '2026-11-06', monto: 9000000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Salario').id });
  agregar(e, { tipo: 'gasto', fecha: '2026-11-09', monto: 300000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Materiales PROYECTA').id });
  agregar(e, { tipo: 'gasto', fecha: '2026-11-09', monto: 100000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Familia').id });
  agregar(e, { tipo: 'gasto', fecha: '2026-10-30', monto: 999, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Familia').id }); // otro mes
  const r = L.resumenMes(e, '2026-11');
  assert.equal(r.ingresos, 9000000);
  assert.equal(r.gastos, 400000);
  assert.equal(r.neto, 8600000);
  assert.equal(r.gastosPorArea.proyecta, 300000);
  assert.equal(r.gastosPorArea.personal, 100000);
  assert.equal(r.topCategorias[0].nombre, 'Materiales PROYECTA');
});

test('validarMovimiento rechaza datos incompletos o incoherentes', () => {
  const e = estadoDePrueba();
  const base = { tipo: 'gasto', fecha: '2026-11-07', monto: 1000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Alimentación').id };

  assert.deepEqual(L.validarMovimiento(L.crearMovimiento(base), e), []);

  assert.ok(L.validarMovimiento(L.crearMovimiento({ ...base, monto: 0 }), e).length > 0, 'monto cero');
  assert.ok(L.validarMovimiento(L.crearMovimiento({ ...base, fecha: '07/11/2026' }), e).length > 0, 'fecha mal formada');
  assert.ok(L.validarMovimiento(L.crearMovimiento({ ...base, cuentaId: 'nada' }), e).length > 0, 'cuenta inexistente');
  assert.ok(L.validarMovimiento(L.crearMovimiento({ ...base, categoriaId: cat(e, 'Salario').id }), e).length > 0,
    'categoría de ingreso usada en un gasto');
  assert.ok(L.validarMovimiento(L.crearMovimiento({ tipo: 'transferencia', fecha: '2026-11-07', monto: 10,
    estado: 'realizado', cuentaId: e.cuentas[0].id, cuentaDestinoId: e.cuentas[0].id }), e).length > 0,
    'origen igual a destino');
});

test('en una transferencia la categoría se descarta', () => {
  const e = estadoDePrueba();
  const m = L.crearMovimiento({ tipo: 'transferencia', fecha: '2026-11-07', monto: 10, estado: 'realizado',
    cuentaId: e.cuentas[0].id, cuentaDestinoId: e.cuentas[1].id, categoriaId: cat(e, 'Familia').id });
  assert.equal(m.categoriaId, null);
  assert.equal(m.cuentaDestinoId, e.cuentas[1].id);
});

test('exportarCSV usa punto y coma, escapa comillas y pone BOM para Excel', () => {
  const e = estadoDePrueba();
  agregar(e, { tipo: 'gasto', fecha: '2026-11-09', monto: 1500, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Familia').id, nota: 'regalo; "cumple"' });
  const csv = L.exportarCSV(e);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  const lineas = csv.replace(/^﻿/, '').trim().split('\r\n');
  assert.equal(lineas[0], 'fecha;tipo;estado;monto;categoria;area;cuenta;cuenta_destino;nota');
  assert.equal(lineas[1], '2026-11-09;gasto;realizado;1500;Familia;personal;Banco Continental;;"regalo; ""cumple"""');
});

test('importarJSON acepta un respaldo válido y rechaza otros archivos', () => {
  const e = estadoDePrueba();
  agregar(e, { tipo: 'gasto', fecha: '2026-11-09', monto: 1500, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Familia').id });
  const copia = L.importarJSON(L.exportarJSON(e));
  assert.equal(copia.movimientos.length, 1);
  assert.throws(() => L.importarJSON('{"hola": 1}'), /no es un respaldo/);
  assert.throws(() => L.importarJSON('no es json'));
});

test('cuentaEnUso y categoriaEnUso impiden borrar lo que tiene movimientos', () => {
  const e = estadoDePrueba();
  const m = agregar(e, { tipo: 'transferencia', fecha: '2026-11-07', monto: 10, estado: 'realizado',
    cuentaId: e.cuentas[0].id, cuentaDestinoId: e.cuentas[1].id });
  assert.equal(L.cuentaEnUso(e, e.cuentas[1].id), true);
  assert.equal(L.cuentaEnUso(e, e.cuentas[2].id), false);
  agregar(e, { tipo: 'gasto', fecha: '2026-11-07', monto: 10, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Viajes').id });
  assert.equal(L.categoriaEnUso(e, cat(e, 'Viajes').id), true);
  assert.equal(L.categoriaEnUso(e, cat(e, 'Pareja').id), false);
  assert.ok(m.id);
});

function conPresupuesto(e, nombre, monto) {
  cat(e, nombre).presupuesto = monto;
  return cat(e, nombre);
}

test('estadoPresupuestos marca ok, alerta (80 %) y excedido (100 %)', () => {
  const e = estadoDePrueba();
  conPresupuesto(e, 'Alimentación', 1000000);
  conPresupuesto(e, 'Supermercado', 500000);
  conPresupuesto(e, 'Ocio y salidas', 200000);
  agregar(e, { tipo: 'gasto', fecha: '2026-11-03', monto: 300000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Alimentación').id });        // 30 % ok
  agregar(e, { tipo: 'gasto', fecha: '2026-11-04', monto: 420000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Supermercado').id });        // 84 % alerta
  agregar(e, { tipo: 'gasto', fecha: '2026-11-05', monto: 250000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Ocio y salidas').id });      // 125 % excedido
  const p = L.estadoPresupuestos(e, '2026-11');
  const porNombre = Object.fromEntries(p.map((x) => [x.nombre, x]));
  assert.equal(porNombre['Alimentación'].situacion, 'ok');
  assert.equal(porNombre['Supermercado'].situacion, 'alerta');
  assert.equal(porNombre['Ocio y salidas'].situacion, 'excedido');
  assert.equal(porNombre['Ocio y salidas'].restante, -50000);
  assert.equal(p[0].nombre, 'Ocio y salidas', 'se ordena de mayor a menor uso');
});

test('estadoPresupuestos ignora pendientes, otros meses e ingresos, y categorías sin presupuesto', () => {
  const e = estadoDePrueba();
  conPresupuesto(e, 'Familia', 100000);
  agregar(e, { tipo: 'gasto', fecha: '2026-11-03', monto: 90000, estado: 'pendiente',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Familia').id });
  agregar(e, { tipo: 'gasto', fecha: '2026-10-03', monto: 90000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Familia').id });
  agregar(e, { tipo: 'gasto', fecha: '2026-11-03', monto: 90000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Pareja').id }); // sin presupuesto
  const p = L.estadoPresupuestos(e, '2026-11');
  assert.equal(p.length, 1);
  assert.equal(p[0].gastado, 0);
  assert.equal(p[0].situacion, 'ok');
});

test('actualizarMovimiento reemplaza los datos, conserva el id y valida', () => {
  const e = estadoDePrueba();
  const m = agregar(e, { tipo: 'gasto', fecha: '2026-11-03', monto: 1000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Familia').id });
  const errores = L.actualizarMovimiento(e, m.id, { tipo: 'gasto', fecha: '2026-11-04', monto: '2.500',
    estado: 'pendiente', cuentaId: e.cuentas[1].id, categoriaId: cat(e, 'Pareja').id, nota: 'corregido' });
  assert.deepEqual(errores, []);
  const nuevo = e.movimientos.find((x) => x.id === m.id);
  assert.equal(nuevo.monto, 2500);
  assert.equal(nuevo.estado, 'pendiente');
  assert.equal(nuevo.categoriaId, cat(e, 'Pareja').id);
  assert.equal(e.movimientos.length, 1);

  const malo = L.actualizarMovimiento(e, m.id, { tipo: 'gasto', fecha: '2026-11-04', monto: 0,
    estado: 'realizado', cuentaId: e.cuentas[1].id, categoriaId: cat(e, 'Pareja').id });
  assert.ok(malo.length > 0);
  assert.equal(e.movimientos.find((x) => x.id === m.id).monto, 2500, 'no cambia si hay errores');

  assert.deepEqual(L.actualizarMovimiento(e, 'no-existe', {}), ['No encontré ese movimiento.']);
});

test('importarJSON agrega presupuesto 0 a respaldos anteriores', () => {
  const e = estadoDePrueba();
  const viejo = JSON.parse(L.exportarJSON(e));
  viejo.categorias.forEach((c) => { delete c.presupuesto; });
  const nuevo = L.importarJSON(JSON.stringify(viejo));
  assert.ok(nuevo.categorias.every((c) => c.presupuesto === 0));
});

test('pascua calcula la Semana Santa de cada año', () => {
  assert.equal(L.pascua(2024), '2024-03-31');
  assert.equal(L.pascua(2025), '2025-04-20');
  assert.equal(L.pascua(2026), '2026-04-05');
  assert.equal(L.pascua(2027), '2027-03-28');
});

test('los feriados se recalculan para cada año, incluida la Semana Santa', () => {
  const f2026 = L.feriadosNacionales(2026).map((f) => f.fecha);
  const f2027 = L.feriadosNacionales(2027).map((f) => f.fecha);
  assert.ok(f2026.includes('2026-04-02'), 'Jueves Santo 2026');
  assert.ok(f2026.includes('2026-04-03'), 'Viernes Santo 2026');
  assert.ok(f2027.includes('2027-03-25'), 'Jueves Santo 2027');
  assert.ok(f2027.includes('2027-03-26'), 'Viernes Santo 2027');
  assert.ok(f2027.includes('2027-12-25'), 'Navidad 2027');
});

test('construirMes arma semanas de lunes a domingo con todos los días del mes', () => {
  const e = estadoDePrueba();
  const cal = L.construirMes(e, 2026, 12, '2026-12-17');
  const dias = cal.celdas.filter((c) => c);
  assert.equal(dias.length, 31);
  assert.equal(cal.celdas.length % 7, 0);
  const primerDia = (new Date(2026, 11, 1).getDay() + 6) % 7;
  assert.equal(cal.celdas.findIndex((c) => c), primerDia, 'el día 1 cae en su día de la semana');
  const hoy = dias.find((c) => c.esHoy);
  assert.equal(hoy.fecha, '2026-12-17');
  assert.equal(dias.find((c) => c.fecha === '2026-12-25').feriado, 'Navidad');
});

test('construirMes funciona en otro año sin tocar nada: 2027 tiene su propia Semana Santa', () => {
  const e = estadoDePrueba();
  const cal = L.construirMes(e, 2027, 3, '2026-12-17');
  const viernes = cal.celdas.find((c) => c && c.fecha === '2027-03-26');
  assert.equal(viernes.feriado, 'Viernes Santo');
});

test('crearNota ancla la nota a un día y el calendario la muestra', () => {
  const e = estadoDePrueba();
  assert.deepEqual(L.crearNota(e, '2026-12-20', '  Pagar contadora  '), []);
  assert.deepEqual(L.crearNota(e, '2026-12-20', 'Llamar al banco'), []);
  const dia = L.construirMes(e, 2026, 12, '2026-12-17').celdas.find((c) => c && c.fecha === '2026-12-20');
  assert.equal(dia.notas.length, 2);
  assert.equal(dia.notas[0].texto, 'Pagar contadora');
});

test('crearNota rechaza fecha inválida, texto vacío o muy largo', () => {
  const e = estadoDePrueba();
  assert.ok(L.crearNota(e, '20/12/2026', 'x').length > 0);
  assert.ok(L.crearNota(e, '2026-12-20', '   ').length > 0);
  assert.ok(L.crearNota(e, '2026-12-20', 'a'.repeat(301)).length > 0);
  assert.equal(e.notas.length, 0);
});

test('borrarNota quita solo la nota indicada', () => {
  const e = estadoDePrueba();
  L.crearNota(e, '2026-12-20', 'uno');
  L.crearNota(e, '2026-12-21', 'dos');
  const id = e.notas[0].id;
  assert.equal(L.borrarNota(e, id), true);
  assert.equal(e.notas.length, 1);
  assert.equal(e.notas[0].texto, 'dos');
  assert.equal(L.borrarNota(e, 'no-existe'), false);
});

test('importarJSON agrega notas vacías a respaldos anteriores', () => {
  const e = estadoDePrueba();
  const viejo = JSON.parse(L.exportarJSON(e));
  delete viejo.notas;
  assert.deepEqual(L.importarJSON(JSON.stringify(viejo)).notas, []);
});

test('importarJSON agrega feriados ajustados vacíos a respaldos anteriores', () => {
  const e = estadoDePrueba();
  const viejo = JSON.parse(L.exportarJSON(e));
  delete viejo.feriadosAjustes;
  assert.deepEqual(L.importarJSON(JSON.stringify(viejo)).feriadosAjustes, []);
});

test('parseMonto ignora lo que sigue a la coma decimal', () => {
  assert.equal(L.parseMonto('1.500,50'), 1500);
  assert.equal(L.parseMonto('2.000,'), 2000);
  assert.equal(L.parseMonto(',5'), 0);
});

test('exportarCSV neutraliza celdas que Excel leería como fórmula', () => {
  const e = estadoDePrueba();
  agregar(e, { tipo: 'gasto', fecha: '2026-11-09', monto: 1500, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Familia').id, nota: '=SUMA(A1)' });
  const lineas = L.exportarCSV(e).replace(/^﻿/, '').trim().split('\r\n');
  assert.ok(lineas[1].endsWith(";'=SUMA(A1)"), lineas[1]);
});

test('importarJSON rechaza identificadores no válidos o repetidos', () => {
  const e = estadoDePrueba();
  const malo = JSON.parse(L.exportarJSON(e));
  malo.cuentas[0].id = 'Con Espacios';
  assert.throws(() => L.importarJSON(JSON.stringify(malo)), /identificador/);
  const repetido = JSON.parse(L.exportarJSON(e));
  repetido.categorias[1].id = repetido.categorias[0].id;
  assert.throws(() => L.importarJSON(JSON.stringify(repetido)), /repetido/);
});

test('importarJSON rechaza nombres vacíos o de más de 40 caracteres, y notas de más de 300', () => {
  const e = estadoDePrueba();
  L.crearNota(e, '2026-12-20', 'uno');
  const vacio = JSON.parse(L.exportarJSON(e));
  vacio.cuentas[0].nombre = '   ';
  assert.throws(() => L.importarJSON(JSON.stringify(vacio)), /nombre/);
  const largo = JSON.parse(L.exportarJSON(e));
  largo.categorias[0].nombre = 'a'.repeat(41);
  assert.throws(() => L.importarJSON(JSON.stringify(largo)), /nombre/);
  const nota = JSON.parse(L.exportarJSON(e));
  nota.notas[0].texto = 'a'.repeat(301);
  assert.throws(() => L.importarJSON(JSON.stringify(nota)), /300/);
});

test('importarJSON valida los feriados ajustados', () => {
  const e = estadoDePrueba();
  const bien = JSON.parse(L.exportarJSON(e));
  bien.feriadosAjustes = [{ fecha: '2027-09-27', nombre: 'Batalla de Boquerón', accion: 'agregar' }];
  assert.equal(L.importarJSON(JSON.stringify(bien)).feriadosAjustes.length, 1);
  bien.feriadosAjustes = [{ fecha: '2027-09-27', nombre: 'Batalla de Boquerón', accion: 'borrar' }];
  assert.throws(() => L.importarJSON(JSON.stringify(bien)), /feriado/);
});

test('feriados de 2027: los móviles están marcados, y 20/6 y 29/9 existen', () => {
  const f = L.feriadosNacionales(2027);
  const junio = f.find((x) => x.fecha === '2027-06-20');
  assert.equal(junio.nombre, 'Día de la Jura de la Constitución');
  assert.equal(junio.movil, true);
  assert.equal(f.find((x) => x.fecha === '2027-09-29').movil, true);
  const navidad8 = f.find((x) => x.fecha === '2027-12-08');
  assert.equal(navidad8.nombre, 'Día de la Virgen de Caacupé');
  assert.equal(navidad8.movil, false);
  assert.equal(f.find((x) => x.fecha === '2027-03-01').movil, true);
});

test('un ajuste "quitar 29/9 + agregar 27/9" se refleja en la lista y en el calendario', () => {
  const e = estadoDePrueba();
  const r = L.moverFeriado(e.feriadosAjustes, 2027, 'Día de la Batalla de Boquerón', '2027-09-27');
  assert.deepEqual(r.errores, []);
  assert.deepEqual(r.ajustes.map((a) => a.accion), ['quitar', 'agregar']);
  e.feriadosAjustes = r.ajustes;
  const fechas = L.feriadosNacionales(2027, e.feriadosAjustes).map((f) => f.fecha);
  assert.ok(!fechas.includes('2027-09-29'));
  assert.ok(fechas.includes('2027-09-27'));
  const movido = L.feriadosNacionales(2027, e.feriadosAjustes).find((f) => f.fecha === '2027-09-27');
  assert.equal(movido.movil, true, 'sigue siendo móvil después de moverlo');
  const cal = L.construirMes(e, 2027, 9, '2027-09-01');
  assert.equal(cal.celdas.find((c) => c && c.fecha === '2027-09-27').feriado, 'Día de la Batalla de Boquerón');
  assert.equal(cal.celdas.find((c) => c && c.fecha === '2027-09-29').feriado, null);
  assert.ok(L.feriadosNacionales(2026, e.feriadosAjustes).some((f) => f.fecha === '2026-09-29'),
    'un ajuste de 2027 no toca 2026');
});

test('restaurarFeriado vuelve a la fecha de la ley y moverFeriado rechaza los fijos', () => {
  let r = L.moverFeriado([], 2027, 'Día de la Paz del Chaco', '2027-06-14');
  assert.equal(r.ajustes.length, 2);
  r = L.restaurarFeriado(r.ajustes, 2027, 'Día de la Paz del Chaco');
  assert.deepEqual(r.ajustes, []);
  assert.ok(L.moverFeriado([], 2027, 'Navidad', '2027-12-24').errores.length > 0);
  assert.ok(L.moverFeriado([], 2027, 'Día de la Paz del Chaco', '12/06/2027').errores.length > 0);
});

test('agregarFeriado suma un feriado extra y quitarFeriadoAgregado lo saca', () => {
  let r = L.agregarFeriado([], '2027-03-10', 'Feriado extra por decreto');
  assert.deepEqual(r.errores, []);
  const extra = L.feriadosNacionales(2027, r.ajustes).find((f) => f.nombre === 'Feriado extra por decreto');
  assert.equal(extra.origen, 'ajuste');
  assert.equal(extra.movil, false);
  assert.ok(L.agregarFeriado(r.ajustes, '2027-03-10', 'Feriado extra por decreto').errores.length > 0, 'no se repite');
  assert.ok(L.agregarFeriado([], '2027-03-10', 'x'.repeat(41)).errores.length > 0, 'nombre largo');
  r = L.quitarFeriadoAgregado(r.ajustes, '2027-03-10', 'Feriado extra por decreto');
  assert.deepEqual(r.ajustes, []);
});

test('resumenDisponible resta vencidos y pagos de 30 días, y no suma los cobros', () => {
  const e = estadoDePrueba(); // total 1.050.000
  const hoy = '2026-11-07';
  agregar(e, { tipo: 'gasto', fecha: '2026-11-01', monto: 100000, estado: 'pendiente',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Contadora').id }); // vencido
  agregar(e, { tipo: 'gasto', fecha: '2026-11-20', monto: 200000, estado: 'pendiente',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Alquiler').id }); // próximo 30 días
  agregar(e, { tipo: 'gasto', fecha: '2027-03-01', monto: 500000, estado: 'pendiente',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Gimnasio').id }); // fuera de 30 días
  agregar(e, { tipo: 'ingreso', fecha: '2026-11-15', monto: 800000, estado: 'pendiente',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Otros ingresos').id }); // por cobrar
  const r = L.resumenDisponible(e, hoy);
  assert.equal(r.disponible, 1050000);
  assert.equal(r.pendiente, 300000);
  assert.equal(r.podesGastar, 750000);
  assert.equal(r.cobrar, 800000);
});

test('resumenDisponible puede dar negativo cuando lo pendiente supera lo disponible', () => {
  const e = estadoDePrueba();
  agregar(e, { tipo: 'gasto', fecha: '2026-11-20', monto: 1200000, estado: 'pendiente',
    cuentaId: e.cuentas[1].id, categoriaId: cat(e, 'Alquiler').id });
  assert.equal(L.resumenDisponible(e, '2026-11-07').podesGastar, 1050000 - 1200000);
});

test('categoriasFrecuentes cuenta solo el tipo pedido y los últimos 60 días', () => {
  const e = estadoDePrueba();
  const hoy = '2026-11-07';
  [1, 2, 3].forEach((d) => agregar(e, { tipo: 'gasto', fecha: '2026-11-0' + d, monto: 1000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Alimentación').id }));
  agregar(e, { tipo: 'gasto', fecha: '2026-10-01', monto: 1000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Familia').id });
  agregar(e, { tipo: 'gasto', fecha: '2026-06-01', monto: 1000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Pareja').id }); // hace más de 60 días
  agregar(e, { tipo: 'ingreso', fecha: '2026-11-06', monto: 1000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Salario').id });
  const top = L.categoriasFrecuentes(e, 'gasto', hoy, 60, 6);
  assert.deepEqual(top.map((c) => [c.nombre, c.veces]), [['Alimentación', 3], ['Familia', 1]]);
  assert.equal(L.categoriasFrecuentes(e, 'ingreso', hoy, 60, 6)[0].nombre, 'Salario');
});

test('montoEnPalabras da cifras cortas y no se pasa de la escala', () => {
  assert.equal(L.montoEnPalabras(1200000), '1,2 millones');
  assert.equal(L.montoEnPalabras(1000000), '1 millón');
  assert.equal(L.montoEnPalabras(350000), '350 mil');
  assert.equal(L.montoEnPalabras(1500), '1,5 mil');
  assert.equal(L.montoEnPalabras(999999), '1 millón');
  assert.equal(L.montoEnPalabras(999), '999');
  assert.equal(L.montoEnPalabras(2000000000), '2 mil millones');
  assert.equal(L.montoEnPalabras(0), '');
});

test('mesAnterior y variacionPorcentual para comparar meses', () => {
  assert.equal(L.mesAnterior('2027-01'), '2026-12');
  assert.equal(L.mesAnterior('2026-11'), '2026-10');
  assert.equal(L.variacionPorcentual(1200, 1000), 20);
  assert.equal(L.variacionPorcentual(800, 1000), -20);
  assert.equal(L.variacionPorcentual(5, 0), null);
  // Con un anterior negativo, el signo sigue la dirección del cambio.
  assert.equal(L.variacionPorcentual(8000, -500), 1700);
  assert.equal(L.variacionPorcentual(-100, -50), -100);
});

test('resumenMes filtra por área y calcula los gastos por categoría', () => {
  const e = estadoDePrueba();
  agregar(e, { tipo: 'ingreso', fecha: '2026-11-06', monto: 9000000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Salario').id });
  agregar(e, { tipo: 'ingreso', fecha: '2026-11-06', monto: 500000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Cobro de PROYECTA').id });
  agregar(e, { tipo: 'gasto', fecha: '2026-11-09', monto: 300000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Materiales PROYECTA').id });
  agregar(e, { tipo: 'gasto', fecha: '2026-11-09', monto: 100000, estado: 'realizado',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Familia').id });
  const pro = L.resumenMes(e, '2026-11', 'proyecta');
  assert.equal(pro.ingresos, 500000);
  assert.equal(pro.gastos, 300000);
  assert.equal(pro.area, 'proyecta');
  const todo = L.resumenMes(e, '2026-11');
  assert.equal(todo.area, 'todo');
  assert.equal(todo.ingresos, 9500000);
  assert.equal(todo.gastosCategorias.length, 2);
  assert.equal(todo.gastosCategorias[0].nombre, 'Materiales PROYECTA');
});

test('buscarMovimientos filtra por texto (nota, categoría o cuenta), mes y pendientes', () => {
  const e = estadoDePrueba();
  agregar(e, { tipo: 'gasto', fecha: '2026-11-09', monto: 1000, estado: 'realizado',
    cuentaId: e.cuentas[1].id, categoriaId: cat(e, 'Familia').id, nota: 'Regalo de cumpleaños' });
  agregar(e, { tipo: 'gasto', fecha: '2026-10-09', monto: 2000, estado: 'pendiente',
    cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Alquiler').id });
  assert.equal(L.buscarMovimientos(e, { texto: 'regalo' }).length, 1);
  assert.equal(L.buscarMovimientos(e, { texto: 'FAMILIA' }).length, 1, 'no distingue mayúsculas');
  assert.equal(L.buscarMovimientos(e, { texto: 'cooperativa' }).length, 1, 'busca también por cuenta');
  assert.equal(L.buscarMovimientos(e, { mes: '2026-10' }).length, 1);
  assert.equal(L.buscarMovimientos(e, { soloPendientes: true }).length, 1);
  const todos = L.buscarMovimientos(e, {});
  assert.equal(todos[0].fecha, '2026-11-09', 'los más nuevos primero');
  assert.deepEqual(L.mesesConMovimientos(e), ['2026-11', '2026-10']);
});

test('netoRealizado suma ingresos y resta gastos realizados, sin pendientes', () => {
  const movs = [
    { tipo: 'ingreso', monto: 1000, estado: 'realizado' },
    { tipo: 'gasto', monto: 300, estado: 'realizado' },
    { tipo: 'gasto', monto: 900, estado: 'pendiente' }
  ];
  assert.equal(L.netoRealizado(movs), 700);
});

test('migrar lleva un respaldo viejo (sin versión, sin notas ni presupuestos) a la versión actual', () => {
  const viejo = {
    cuentas: [{ id: 'c1', nombre: 'Banco', saldoInicial: 100000, ahorro: false }],
    categorias: [{ id: 'g1', nombre: 'Comida', tipo: 'gasto', area: 'personal' }],
    movimientos: []
  };
  const m = L.migrar(viejo);
  assert.equal(m.version, L.VERSION_DATOS);
  assert.deepEqual(m.notas, []);
  assert.deepEqual(m.feriadosAjustes, []);
  assert.equal(m.categorias[0].presupuesto, 0);
});

test('migrar rechaza datos de una versión más nueva en vez de tocarlos', () => {
  assert.throws(
    () => L.migrar({ version: L.VERSION_DATOS + 1, cuentas: [], categorias: [], movimientos: [] }),
    /más nueva/
  );
});

test('importarJSON acepta un respaldo versión 1 sin notas ni presupuestos y lo deja completo', () => {
  const texto = JSON.stringify({
    version: 1,
    cuentas: [{ id: 'c1', nombre: 'Banco', saldoInicial: 100000, ahorro: false }],
    categorias: [{ id: 'g1', nombre: 'Comida', tipo: 'gasto', area: 'personal' }],
    movimientos: []
  });
  const d = L.importarJSON(texto);
  assert.equal(d.version, L.VERSION_DATOS);
  assert.deepEqual(d.notas, []);
  assert.equal(d.categorias[0].presupuesto, 0);
});

// ---------- Etapa 4: calendario .ics y recordatorio de respaldo ----------

test('exportarICS: un evento por gasto pendiente de los próximos 60 días, con aviso el día anterior a las 9', () => {
  const e = estadoDePrueba();
  const banco = e.cuentas[0].id;
  const alquiler = agregar(e, { tipo: 'gasto', fecha: '2026-12-20', monto: '1.500.000', estado: 'pendiente',
    cuentaId: banco, categoriaId: cat(e, 'Alquiler').id, nota: 'Depto; piso 2, con expensas' });
  agregar(e, { tipo: 'gasto', fecha: '2026-12-10', monto: 1000, estado: 'pendiente', cuentaId: banco, categoriaId: cat(e, 'Internet').id }); // vencido
  agregar(e, { tipo: 'gasto', fecha: '2027-03-01', monto: 1000, estado: 'pendiente', cuentaId: banco, categoriaId: cat(e, 'Internet').id }); // más de 60 días
  agregar(e, { tipo: 'gasto', fecha: '2026-12-21', monto: 1000, estado: 'realizado', cuentaId: banco, categoriaId: cat(e, 'Internet').id });
  agregar(e, { tipo: 'ingreso', fecha: '2026-12-22', monto: 1000, estado: 'pendiente', cuentaId: banco, categoriaId: cat(e, 'Salario').id });

  const ics = L.exportarICS(e, '2026-12-17', 60);
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 1);
  assert.ok(ics.includes('UID:' + alquiler.id + '@finanzas\r\n'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261220\r\n'));
  assert.ok(ics.includes('DTEND;VALUE=DATE:20261221\r\n'));
  assert.ok(ics.includes('SUMMARY:Pagar: Alquiler ₲ 1.500.000\r\n'));
  assert.ok(ics.includes('TRIGGER:-PT15H\r\n'));
  // ; y , se escapan dentro del texto
  assert.ok(ics.replace(/\r\n /g, '').includes('DESCRIPTION:Cuenta: Banco Continental. Depto\\; piso 2\\, con expensas'));
});

test('exportarICS: el UID no cambia al exportar de nuevo, y sin pendientes queda un calendario vacío válido', () => {
  const e = estadoDePrueba();
  const m = agregar(e, { tipo: 'gasto', fecha: '2026-12-20', monto: 5000, estado: 'pendiente', cuentaId: e.cuentas[0].id, categoriaId: cat(e, 'Internet').id });
  const uid = (t) => t.match(/UID:(.+)\r\n/)[1];
  assert.equal(uid(L.exportarICS(e, '2026-12-17')), uid(L.exportarICS(e, '2026-12-18')));
  assert.equal(uid(L.exportarICS(e, '2026-12-17')), m.id + '@finanzas');
  const vacio = L.exportarICS(estadoDePrueba(), '2026-12-17');
  assert.ok(!vacio.includes('BEGIN:VEVENT'));
  assert.ok(vacio.includes('BEGIN:VCALENDAR') && vacio.includes('END:VCALENDAR'));
});

test('exportarICS: ninguna línea pasa de 75 bytes, aunque la nota sea larga y con tildes', () => {
  const e = estadoDePrueba();
  agregar(e, { tipo: 'gasto', fecha: '2026-12-20', monto: 5000, estado: 'pendiente', cuentaId: e.cuentas[0].id,
    categoriaId: cat(e, 'Didáctica Universitaria').id, nota: 'Cuota de diciembre, matrícula y materiales — año académico ñandutí '.repeat(3) });
  const ics = L.exportarICS(e, '2026-12-17');
  ics.split('\r\n').forEach((linea) => assert.ok(Buffer.byteLength(linea, 'utf8') <= 75, 'línea larga: ' + linea));
  const desdoblado = ics.replace(/\r\n /g, '');
  assert.ok(desdoblado.includes('año académico ñandutí'));
});

test('recordatorioRespaldo: aparece con cambios y más de 7 días desde el último respaldo', () => {
  assert.equal(L.recordatorioRespaldo('2026-12-01', null, '2026-12-17'), null); // sin cambios nuevos
  assert.equal(L.recordatorioRespaldo('2026-12-10', '2026-12-12', '2026-12-17'), null); // 7 días: todavía no
  assert.deepEqual(L.recordatorioRespaldo('2026-12-10', '2026-12-12', '2026-12-18'), { dias: 8, nunca: false });
  // Sin ningún respaldo, se cuenta desde el primer cambio.
  assert.equal(L.recordatorioRespaldo(null, '2026-12-15', '2026-12-17'), null);
  assert.deepEqual(L.recordatorioRespaldo(null, '2026-12-01', '2026-12-17'), { dias: 16, nunca: true });
});

test('diasEntre cuenta días de calendario, también entre años', () => {
  assert.equal(L.diasEntre('2026-12-17', '2026-12-17'), 0);
  assert.equal(L.diasEntre('2026-12-31', '2027-01-01'), 1);
  assert.equal(L.diasEntre('2027-03-01', '2027-02-27'), -2);
});
