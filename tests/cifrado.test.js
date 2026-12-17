// Pruebas del respaldo cifrado. Corren con: npm test
// Cada cifrado deriva la clave con 600.000 iteraciones, así que estas pruebas tardan unos segundos.
const test = require('node:test');
const assert = require('node:assert');

// Node 18 trae WebCrypto, pero no siempre como global.
if (!globalThis.crypto || !globalThis.crypto.subtle) {
  globalThis.crypto = require('node:crypto').webcrypto;
}
const C = require('../cifrado.js');
const L = require('../logica.js');

const RESPALDO = L.exportarJSON(L.nuevoEstado());

test('cifrar y descifrar con la misma contraseña devuelve el mismo respaldo', async () => {
  const archivo = await C.cifrarTexto(RESPALDO, 'clave-de-prueba');
  const o = JSON.parse(archivo);
  assert.strictEqual(o.formato, 'finanzas-cifrado');
  assert.strictEqual(o.version, 1);
  assert.strictEqual(o.iteraciones, 600000);
  for (const campo of ['sal', 'iv', 'datos']) assert.match(o[campo], /^[A-Za-z0-9+/]+=*$/);
  assert.ok(!archivo.includes('Banco Continental'), 'el archivo no debe mostrar los datos en claro');
  assert.strictEqual(await C.descifrarTexto(archivo, 'clave-de-prueba'), RESPALDO);
});

test('con otra contraseña no se abre y avisa', async () => {
  const archivo = await C.cifrarTexto(RESPALDO, 'clave-de-prueba');
  await assert.rejects(C.descifrarTexto(archivo, 'otra-clave'), /contraseña no es correcta/);
});

test('un archivo cifrado modificado no se abre', async () => {
  const o = JSON.parse(await C.cifrarTexto('hola', 'clave-de-prueba'));
  const datos = Buffer.from(o.datos, 'base64');
  datos[0] ^= 1;
  o.datos = datos.toString('base64');
  await assert.rejects(C.descifrarTexto(JSON.stringify(o), 'clave-de-prueba'), /contraseña no es correcta, o el archivo fue modificado/);
});

test('cada cifrado usa sal e IV nuevos', async () => {
  const a = JSON.parse(await C.cifrarTexto('hola', 'clave-de-prueba'));
  const b = JSON.parse(await C.cifrarTexto('hola', 'clave-de-prueba'));
  assert.notStrictEqual(a.sal, b.sal);
  assert.notStrictEqual(a.iv, b.iv);
  assert.notStrictEqual(a.datos, b.datos);
});

test('esRespaldoCifrado distingue un respaldo cifrado de uno común', async () => {
  assert.strictEqual(C.esRespaldoCifrado(await C.cifrarTexto('hola', 'clave-de-prueba')), true);
  assert.strictEqual(C.esRespaldoCifrado(RESPALDO), false);
  assert.strictEqual(C.esRespaldoCifrado('no es json'), false);
});

test('archivos dañados o de una versión más nueva se rechazan sin intentar descifrar', async () => {
  const base = JSON.parse(await C.cifrarTexto('hola', 'clave-de-prueba'));
  await assert.rejects(C.descifrarTexto('{roto', 'x'), /dañado/);
  await assert.rejects(C.descifrarTexto(JSON.stringify({ ...base, iteraciones: 5 }), 'x'), /dañado/);
  await assert.rejects(C.descifrarTexto(JSON.stringify({ ...base, iv: 'AAAA' }), 'x'), /dañado/);
  await assert.rejects(C.descifrarTexto(JSON.stringify({ ...base, version: 2 }), 'x'), /versión más nueva/);
  await assert.rejects(C.descifrarTexto(RESPALDO, 'x'), /no es un respaldo cifrado/);
});

test('validarClave pide al menos 8 caracteres y que las dos coincidan', () => {
  assert.deepStrictEqual(C.validarClave('larga-123', 'larga-123'), []);
  assert.match(C.validarClave('corta', 'corta').join(' '), /al menos 8/);
  assert.match(C.validarClave('larga-123', 'larga-124').join(' '), /no coinciden/);
});
