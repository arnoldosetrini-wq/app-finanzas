// Pruebas de pantalla en un celular de 390 px. Cada prueba empieza con el almacenamiento vacío
// y con datos ficticios. Corren con: npm run test:pantalla
const { test, expect } = require('@playwright/test');

async function irA(page, pestana) {
  await page.locator('nav [data-tab="' + pestana + '"]').click();
}

async function datosGuardados(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('finanzas-personal-v1')));
}

// Carga un gasto desde la pantalla + Cargar. Elige la cuenta y la categoría de forma explícita,
// porque la app ya no elige una por su cuenta.
async function cargarGasto(page, monto, { pendiente = false } = {}) {
  await irA(page, 'cargar');
  await page.locator('#monto').fill(monto);
  await page.locator('select[name="cuentaId"]').selectOption({ label: 'Banco Continental' });
  await page.locator('select[name="categoriaId"]').selectOption({ label: 'Supermercado' });
  if (pendiente) await page.locator('button[data-estado="pendiente"]').click();
  await page.locator('button[form="form-mov"]').click();
}

test.beforeEach(async ({ page }) => {
  // Diálogos de confirmación (borrar todo, importar): se aceptan.
  page.on('dialog', (d) => d.accept());
});

test('1. cargar un gasto realizado baja el saldo de la cuenta y el disponible', async ({ page }) => {
  await page.goto('/');
  await irA(page, 'cuentas');
  const formSaldo = page.locator('form[data-form="saldo"]').first();
  await formSaldo.locator('input[name="saldo"]').fill('1000000');
  await formSaldo.locator('button[type="submit"]').click();
  await expect(page.locator('.aviso')).toContainText('Saldo inicial de');

  await cargarGasto(page, '50000');
  await expect(page.locator('.aviso')).toContainText('Guardado: gasto de');

  await irA(page, 'inicio');
  await expect(page.locator('#contenido .grande')).toContainText('950.000');
  await irA(page, 'cuentas');
  await expect(page.locator('#contenido')).toContainText('950.000');
});

test('2. un pendiente marcado como "Pagado" pasa a realizado sin duplicarse', async ({ page }) => {
  await page.goto('/');
  await cargarGasto(page, '30000', { pendiente: true });
  await irA(page, 'inicio');
  await page.locator('[data-accion="pagar"]').first().click();
  await page.locator('form[data-form="pagar"] button[type="submit"]').click();
  await expect(page.locator('.aviso')).toContainText('Pagado: ₲ 30.000');

  await irA(page, 'movimientos');
  await expect(page.locator('#lista-movimientos li')).toHaveCount(1);
  await expect(page.locator('#lista-movimientos .chip')).toHaveCount(0);
  const movs = await datosGuardados(page);
  expect(movs.movimientos).toHaveLength(1);
  expect(movs.movimientos[0].estado).toBe('realizado');
});

test('3. editar un movimiento no lo duplica', async ({ page }) => {
  await page.goto('/');
  await cargarGasto(page, '20000');
  await irA(page, 'movimientos');
  await page.locator('[data-accion="editar"]').first().click();
  await page.locator('#monto').fill('25000');
  await page.locator('button[form="form-mov"]').click();

  await expect(page.locator('#lista-movimientos li')).toHaveCount(1);
  await expect(page.locator('#lista-movimientos')).toContainText('25.000');
  const movs = await datosGuardados(page);
  expect(movs.movimientos).toHaveLength(1);
});

test('4. monto vacío: aparece el aviso y no se guarda', async ({ page }) => {
  await page.goto('/');
  await irA(page, 'cargar');
  await page.locator('button[form="form-mov"]').click();
  await expect(page.locator('.aviso.error')).toContainText('Ingresá un monto mayor que cero.');
  const movs = await datosGuardados(page);
  expect(movs === null || movs.movimientos.length === 0).toBeTruthy();
});

test('5. escribir un monto y cambiar Gasto por Ingreso: el monto sigue ahí', async ({ page }) => {
  await page.goto('/');
  await irA(page, 'cargar');
  await page.locator('#monto').fill('12345');
  await page.locator('button[data-tipo="ingreso"]').click();
  await expect(page.locator('#monto')).toHaveValue('12.345');
  await expect(page.locator('button[data-tipo="ingreso"]')).toHaveClass(/activo/);
});

test('6. exportar JSON, borrar todo e importar: los datos quedan iguales', async ({ page }) => {
  await page.goto('/');
  await cargarGasto(page, '50000');
  const antes = await datosGuardados(page);

  await irA(page, 'ajustes');
  const [descarga] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-accion="exportar-json"]').click()
  ]);
  const ruta = await descarga.path();

  await page.locator('[data-accion="reiniciar"]').click();
  await expect(page.locator('.aviso')).toContainText('Datos borrados');
  const vacio = await datosGuardados(page);
  expect(vacio.movimientos).toHaveLength(0);

  await irA(page, 'ajustes');
  await page.locator('#archivo').setInputFiles(ruta);
  await expect(page.locator('.aviso')).toContainText('Respaldo importado');
  const despues = await datosGuardados(page);
  expect(despues.cuentas).toEqual(antes.cuentas);
  expect(despues.categorias).toEqual(antes.categorias);
  expect(despues.movimientos).toEqual(antes.movimientos);
});

test('7. calendario: de diciembre a enero cambia el año y muestra los feriados', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 17, 12, 0));
  await page.goto('/');
  await irA(page, 'movimientos');
  await page.locator('[data-vista="calendario"]').click();
  await expect(page.locator('.cal-cab b')).toHaveText('Diciembre de 2026');

  await page.locator('[data-accion="cal-next"]').click();
  await expect(page.locator('.cal-cab b')).toHaveText('Enero de 2027');
  await expect(page.locator('button[data-accion="cal-dia"][data-fecha="2027-01-01"]')).toHaveClass(/feriado/);
});

test('8. una nota con <b>hola</b> se ve como texto, no en negrita', async ({ page }) => {
  await page.goto('/');
  await irA(page, 'movimientos');
  await page.locator('[data-vista="calendario"]').click();
  const form = page.locator('form[data-form="nota"]');
  await form.locator('input[name="texto"]').fill('<b>hola</b>');
  await form.locator('button[type="submit"]').click();

  await expect(page.locator('.texto-nota').last()).toHaveText('<b>hola</b>');
  await expect(page.locator('.texto-nota b')).toHaveCount(0);
});

test('9. sin conexión: con la app ya cargada, la app abre igual', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Espera a que el service worker haya guardado los archivos en la caché.
  await page.evaluate(async () => {
    for (let i = 0; i < 40; i++) {
      const claves = await caches.keys();
      if (claves.length) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    return false;
  });
  await page.reload();
  await expect(page.locator('#contenido')).toContainText('Podés gastar');

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#contenido')).toContainText('Podés gastar');
  await context.setOffline(false);
});

test('10. con datos de una versión más nueva: se avisa, no se muestra ni se pisa nada', async ({ page }) => {
  await page.goto('/');
  const original = JSON.stringify({ version: 99, cuentas: [], categorias: [], movimientos: [], notas: [] });
  await page.evaluate((t) => localStorage.setItem('finanzas-personal-v1', t), original);
  await page.reload();
  await expect(page.locator('.aviso.error')).toContainText('versión más nueva');
  // Tocar otra pestaña sigue bloqueado y no guarda nada.
  await irA(page, 'inicio');
  await expect(page.locator('.aviso.error')).toContainText('versión más nueva');
  const guardado = await page.evaluate(() => localStorage.getItem('finanzas-personal-v1'));
  expect(guardado).toBe(original);
});

test('11. sin elegir cuenta ni categoría: la app avisa y no guarda', async ({ page }) => {
  await page.goto('/');
  await irA(page, 'cargar');
  await page.locator('#monto').fill('15000');
  await page.locator('button[form="form-mov"]').click();
  await expect(page.locator('.aviso.error')).toContainText('Elegí una categoría de gasto.');
  await expect(page.locator('.aviso.error')).toContainText('Elegí una cuenta.');
  const movs = await datosGuardados(page);
  expect(movs.movimientos).toHaveLength(0);
});

test('12. respaldo cifrado: con la contraseña mal no se importa; con la buena, los datos quedan iguales', async ({ page }) => {
  await page.goto('/');
  await cargarGasto(page, '70000');
  const antes = await datosGuardados(page);

  await irA(page, 'ajustes');
  const form = page.locator('form[data-form="respaldo-cifrado"]');
  await form.locator('[name="clave"]').fill('clave-segura-1');
  await form.locator('[name="repetida"]').fill('clave-segura-2');
  await form.locator('button[type="submit"]').click();
  await expect(page.locator('.aviso.error')).toContainText('no coinciden');

  await form.locator('[name="clave"]').fill('clave-segura-1');
  await form.locator('[name="repetida"]').fill('clave-segura-1');
  const [descarga] = await Promise.all([page.waitForEvent('download'), form.locator('button[type="submit"]').click()]);
  expect(descarga.suggestedFilename()).toMatch(/^finanzas-respaldo-cifrado-\d{4}-\d{2}-\d{2}\.json$/);
  const ruta = await descarga.path();
  const contenido = require('fs').readFileSync(ruta, 'utf8');
  expect(contenido).toContain('"formato": "finanzas-cifrado"');
  expect(contenido).not.toContain('Supermercado');

  await page.locator('[data-accion="reiniciar"]').click();
  await expect(page.locator('.aviso')).toContainText('Datos borrados');

  await irA(page, 'ajustes');
  await page.locator('#archivo').setInputFiles(ruta);
  const abrir = page.locator('form[data-form="abrir-cifrado"]');
  await expect(abrir).toContainText('está cifrado');
  await abrir.locator('[name="clave"]').fill('otra-clave-123');
  await abrir.locator('button[type="submit"]').click();
  await expect(page.locator('.aviso.error')).toContainText('contraseña no es correcta');
  expect((await datosGuardados(page)).movimientos).toHaveLength(0);

  await abrir.locator('[name="clave"]').fill('clave-segura-1');
  await abrir.locator('button[type="submit"]').click();
  await expect(page.locator('.aviso')).toContainText('Respaldo importado');
  await expect(page.locator('form[data-form="abrir-cifrado"]')).toHaveCount(0);
  const despues = await datosGuardados(page);
  expect(despues.movimientos).toEqual(antes.movimientos);
  expect(despues.cuentas).toEqual(antes.cuentas);
});

test('13. recordatorio: con cambios y más de 7 días sin respaldo aparece, y al descargar se va', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 17, 12, 0));
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('finanzas-personal-prefs',
    JSON.stringify({ ultimoRespaldo: '2026-12-01', cambiosDesde: '2026-12-05' })));
  await page.reload();
  const tarjeta = page.locator('.recordatorio');
  await expect(tarjeta).toContainText('Hace 16 días que no hacés un respaldo');
  const [descarga] = await Promise.all([page.waitForEvent('download'), tarjeta.locator('[data-accion="exportar-json"]').click()]);
  expect(descarga.suggestedFilename()).toBe('finanzas-respaldo-2026-12-17.json');
  await expect(page.locator('.recordatorio')).toHaveCount(0);
  // Un cambio nuevo no lo vuelve a mostrar hasta que pasen 7 días.
  await cargarGasto(page, '1000');
  await irA(page, 'inicio');
  await expect(page.locator('.recordatorio')).toHaveCount(0);
});

test('14. vencimientos al calendario: el .ics trae el pago pendiente', async ({ page }) => {
  await page.goto('/');
  await irA(page, 'inicio');
  await expect(page.locator('[data-accion="exportar-ics"]')).toHaveCount(0);
  await cargarGasto(page, '45000', { pendiente: true });
  await irA(page, 'inicio');
  const [descarga] = await Promise.all([page.waitForEvent('download'), page.locator('[data-accion="exportar-ics"]').click()]);
  expect(descarga.suggestedFilename()).toMatch(/^vencimientos-.*\.ics$/);
  const ics = require('fs').readFileSync(await descarga.path(), 'utf8');
  expect(ics).toContain('BEGIN:VEVENT');
  expect(ics).toContain('SUMMARY:Pagar: Supermercado ₲ 45.000');
  expect(ics).toContain('TRIGGER:-PT15H');
  await expect(page.locator('.aviso')).toContainText('con 1 pago');
});

test('15. pago fijo: se agrega en Ajustes, aparece en Inicio y se paga con fecha y monto', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 17, 12, 0));
  await page.goto('/');
  await irA(page, 'ajustes');
  const form = page.locator('form[data-form="rec-nuevo"]');
  await form.locator('[name="nombre"]').fill('Alquiler depto');
  await form.locator('[name="monto"]').fill('1500000');
  await form.locator('select[name="categoriaId"]').selectOption({ label: 'Alquiler' });
  await form.locator('select[name="cuentaId"]').selectOption({ label: 'Itaú' });
  await form.locator('[name="dia"]').fill('20');
  await form.locator('button[type="submit"]').click();
  await expect(page.locator('.aviso')).toContainText('Pago fijo agregado');
  await expect(page.locator('#contenido')).toContainText('₲ 1.500.000 · día 20 · todos los meses');

  await irA(page, 'inicio');
  const fila = page.locator('li', { hasText: 'Alquiler depto' });
  await expect(fila).toContainText('vence en 3 días');
  await fila.locator('[data-accion="pagar"]').click();
  const pago = page.locator('form[data-form="pagar"]');
  await pago.locator('[name="fecha"]').fill('2026-12-16');
  await pago.locator('[name="monto"]').fill('1000000');
  await pago.locator('button[type="submit"]').click();
  await expect(page.locator('.aviso')).toContainText('Pagado: ₲ 1.000.000 el 16/12');
  // Pago parcial: queda lo que falta.
  await expect(page.locator('li', { hasText: 'Alquiler depto' })).toContainText('500.000');
  await expect(page.locator('li', { hasText: 'Alquiler depto' })).toContainText('falta');

  const datos = await datosGuardados(page);
  expect(datos.version).toBe(2);
  expect(datos.movimientos[0]).toMatchObject({ estado: 'realizado', fecha: '2026-12-16', mesPrevisto: '2026-12', fechaVencimiento: '2026-12-20', monto: 1000000 });

  // "Este mes es otro monto" desde el menú de la ocurrencia.
  await page.locator('li', { hasText: 'Alquiler depto' }).locator('[data-accion="menu-ocurrencia"]').click();
  await page.locator('form[data-form="monto-mes"] [name="monto"]').fill('1000000');
  await page.locator('form[data-form="monto-mes"] button[type="submit"]').click();
  await expect(page.locator('.aviso')).toContainText('el monto es ₲ 1.000.000');
  // Con el pago de 1.000.000 ya alcanza: diciembre queda pagado y no aparece más.
  await expect(page.locator('li', { hasText: 'Alquiler depto' })).toHaveCount(0);
});

test('16. "Pagado" con otra fecha guarda el vencimiento y la lista lo muestra', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 17, 12, 0));
  await page.goto('/');
  await irA(page, 'cargar');
  await page.locator('#monto').fill('80000');
  await page.locator('select[name="cuentaId"]').selectOption({ label: 'Banco Continental' });
  await page.locator('select[name="categoriaId"]').selectOption({ label: 'Internet' });
  await page.locator('[name="fecha"]').fill('2026-12-10');
  await page.locator('button[data-estado="pendiente"]').click();
  await page.locator('button[form="form-mov"]').click();

  await irA(page, 'movimientos');
  await page.locator('#lista-movimientos [data-accion="pagar"]').click();
  await page.locator('form[data-form="pagar"] [name="fecha"]').fill('2026-12-15');
  await page.locator('form[data-form="pagar"] button[type="submit"]').click();
  await expect(page.locator('#lista-movimientos')).toContainText('Pagado el 15/12, vencía el 10/12');
  const datos = await datosGuardados(page);
  expect(datos.movimientos[0]).toMatchObject({ estado: 'realizado', fecha: '2026-12-15', fechaVencimiento: '2026-12-10' });
});

test('17. renombrar una cuenta, editar una nota y ver notas próximas y transferencias pendientes en Inicio', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 17, 12, 0));
  await page.goto('/');
  await irA(page, 'cuentas');
  await page.locator('li', { hasText: 'Zeta Banco' }).locator('[data-accion="renombrar"]').click();
  await page.locator('form[data-form="renombrar"] [name="nombre"]').fill('Banco Zeta');
  await page.locator('form[data-form="renombrar"] button[type="submit"]').click();
  await expect(page.locator('#contenido')).toContainText('Banco Zeta');

  await irA(page, 'movimientos');
  await page.locator('[data-vista="calendario"]').click();
  await page.locator('button[data-accion="cal-dia"][data-fecha="2026-12-19"]').click();
  await page.locator('form[data-form="nota"] [name="texto"]').fill('Pagar contadora');
  await page.locator('form[data-form="nota"] button[type="submit"]').click();
  await page.locator('[data-accion="editar-nota"]').click();
  await page.locator('form[data-form="editar-nota"] [name="texto"]').fill('Pagar a la contadora');
  await page.locator('form[data-form="editar-nota"] button[type="submit"]').click();
  await expect(page.locator('.texto-nota')).toHaveText('Pagar a la contadora');

  await irA(page, 'cargar');
  await page.locator('button[data-tipo="transferencia"]').click();
  await page.locator('#monto').fill('200000');
  await page.locator('select[name="cuentaId"]').selectOption({ label: 'Banco Continental' });
  await page.locator('select[name="cuentaDestinoId"]').selectOption({ label: 'Efectivo' });
  await page.locator('button[data-estado="pendiente"]').click();
  await page.locator('button[form="form-mov"]').click();

  await irA(page, 'inicio');
  await expect(page.locator('#contenido')).toContainText('Notas de los próximos días');
  await expect(page.locator('#contenido')).toContainText('Pagar a la contadora');
  const trans = page.locator('li', { hasText: 'Banco Continental → Efectivo' });
  await expect(trans).toContainText('200.000');
  await trans.locator('[data-accion="pagar"]').click();
  await page.locator('form[data-form="pagar"] button[type="submit"]').click();
  await expect(page.locator('.aviso')).toContainText('Hecha: ₲ 200.000');
  await expect(page.locator('#contenido')).not.toContainText('Transferencias pendientes');
});
