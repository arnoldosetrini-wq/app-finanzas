# Control financiero (app para el celular)

App personal para registrar cuentas, ingresos, gastos, transferencias y pagos pendientes, en guaraníes. Se instala en el celular como una app y funciona sin internet.

## Qué hace (versión 1)

- **Inicio:** la fecha del día y una tarjeta grande con "Podés gastar" y un gráfico de cómo baja tu saldo en los próximos 30 días. Debajo: vencidos, próximos y por cobrar; "A pagar" con la fecha de cada pago y cuánto te queda después; el mes (con flechas para ver meses anteriores) con lo que entró, lo que salió, "Te sobró" y en qué se fue; presupuestos en verde, ámbar o rojo; y "Dónde está la plata". El botón 👁 oculta los montos.
- **+ Cargar:** gasto, ingreso o transferencia, con monto (y en palabras), categorías más usadas, cuenta, fecha, nota y estado (realizado o pendiente).
- **Movimientos:** lista por fecha, con buscador (nota, categoría o cuenta), filtro por mes, botón "Pagado" o "Cobrado" en los pendientes (pide la fecha real del pago y guarda la fecha de vencimiento), editar y borrar. Al borrar aparece "Deshacer" durante 6 segundos.
- **Presupuesto mensual por categoría** (se carga en Ajustes; un cambio vale desde el mes en que lo hacés, sin tocar los meses anteriores): en Inicio ves cuánto llevás de cada uno, con alerta al 80 % y aviso de exceso.
- **Calendario** (en Movimientos > Calendario): cada día muestra sus movimientos, feriados y notas con puntos de colores. Tocás un día para ver el detalle y anotar algo. Los feriados siguen la Ley 7544/2025 y la Semana Santa se calcula sola para cualquier año. Los feriados móviles se pueden mover, y se puede agregar un feriado extra, en Ajustes > Feriados del año.
- **Pagos fijos** (se cargan en Ajustes): alquiler, servicios, cuotas. Cada mes aparecen solos en Inicio y en el calendario; se puede pagar una parte, saltear un mes, cambiar el monto de un mes, cambiar el importe desde cierto mes o finalizarlos.
- **Cuentas:** saldo inicial de cada banco o efectivo, y cuentas de ahorro (no cuentan como disponible).
- **Ajustes:** categorías propias, feriados del año, respaldo en JSON, exportación a CSV para Excel, importación de respaldo. Antes de importar o borrar todo, la app descarga un respaldo de lo que hay.

Reglas, igual que el Excel de control: lo pendiente no mueve saldos hasta marcarlo como realizado; las transferencias no son ingreso ni gasto; los montos son números enteros.

## Dónde se guardan los datos

Dentro del navegador o de la app instalada en **ese** dispositivo. Por eso:

- Un celular y una computadora tienen datos separados.
- Si borrás los datos del navegador o desinstalás la app, se pierden. Hacé un respaldo (Ajustes > Descargar respaldo) y guardalo en OneDrive.

La sincronización entre dispositivos con una base de datos en la nube es la siguiente etapa.

## Probar en la computadora

Abrí `index.html` con el navegador. El modo sin conexión solo funciona cuando la app está publicada en internet (ver abajo).

### Pruebas de la lógica

Requiere Node 18 o superior. Desde la carpeta del proyecto:

```
node --test tests/logica.test.js tests/cifrado.test.js
```

(También se puede con `npm test`.) Las pruebas de cifrado tardan unos segundos.

### Pruebas de pantalla (Windows 11)

Simulan un celular de 390 px: cargan, marcan, editan, borran, exportan e importan movimientos, y comprueban el modo sin conexión. Usan Microsoft Edge, que ya viene instalado en Windows 11.

1. Instalar Node.js desde nodejs.org (versión LTS), si no está instalado.
2. Abrir PowerShell en la carpeta del proyecto y ejecutar una sola vez:
   ```
   npm install
   ```
3. Correr las pruebas:
   ```
   npm run test:pantalla
   ```

Las pruebas levantan solas un servidor local en `http://localhost:5181` y lo cierran al terminar. Si ese puerto está ocupado, se puede usar otro con la variable `PUERTO`. Si una prueba falla, el registro queda en la carpeta `test-results`.

### Revisión del código (ESLint)

```
npm run lint
```

Busca errores comunes (variables mal escritas, comparaciones dudosas, código que no se usa). La configuración está en `eslint.config.js`.

### Antes de cada commit

En esta computadora, Git corre solo `npm run lint` y `npm test` antes de cada commit (archivo `.git/hooks/pre-commit`, que no se sube a GitHub). Si algo falla, el commit no se hace.

### En VS Code

Al abrir la carpeta, VS Code recomienda las extensiones del proyecto (`.vscode/extensions.json`): ESLint y Error Lens (errores en la misma línea), Prettier (Shift+Alt+F para ordenar un archivo), GitLens, Playwright Test (correr las pruebas de pantalla con un botón), Live Preview (ver la app dentro del editor) y el corrector de ortografía en español.

### Probar en el celular conectado a la computadora

1. En el Android: Ajustes › Acerca del teléfono › tocar 7 veces "Número de compilación" para activar las Opciones de desarrollador; después activar **Depuración por USB**.
2. Conectar el celular por USB y aceptar el aviso en el teléfono.
3. En Chrome o Edge de la computadora, abrir `chrome://inspect` (o `edge://inspect`) y tocar **inspect** debajo de la app. Se ven la consola y los errores del celular.

En GitHub, cada vez que se sube un cambio, la pestaña **Actions** corre ESLint y las dos baterías de pruebas. Si algo falla, aparece una X roja.

## Publicar (para usarla desde el celular)

El celular necesita un enlace `https`. Opción gratuita: **GitHub Pages**.

1. Crear una cuenta gratuita en GitHub.
2. Crear un repositorio nuevo, por ejemplo `finanzas-personal`, y subir todos los archivos de esta carpeta.
3. En el repositorio: Settings > Pages > Deploy from a branch > `main` / `(root)`.
4. El enlace queda en `https://TU-USUARIO.github.io/finanzas-personal/`.

No hay datos en ese servidor: solo se publica el código. Cada persona que abra el enlace empieza con su propia información en su dispositivo.

## Instalar en el celular

- **Android (Chrome):** abrir el enlace > menú ⋮ > "Instalar aplicación" o "Agregar a pantalla principal".
- **iPhone (Safari):** abrir el enlace > botón Compartir > "Agregar a pantalla de inicio". Tiene que hacerse desde Safari.

## Archivos

| Archivo | Para qué |
|---|---|
| `index.html` | Estructura de la pantalla |
| `styles.css` | Diseño (se adapta al modo oscuro del celular) |
| `logica.js` | Cuentas, saldos, validaciones, respaldos y exportaciones (sin pantalla) |
| `app/estado.js` | Datos y preferencias compartidos, guardado y arranque de la sesión |
| `app/util.js` | Formato de montos y fechas, búsqueda en listas |
| `app/render.js` | Dibuja la pantalla actual y los avisos |
| `app/vistas/*.js` | Una pantalla por archivo: inicio, movimientos, calendario, cargar, cuentas, ajustes |
| `app/acciones.js` | Guardar, pagar (con fecha), pagos fijos, renombrar, borrar (con Deshacer), feriados, respaldos e importación |
| `app/eventos.js` | Botones y formularios (cada `data-accion` tiene su función) |
| `app/main.js` | Arranque: carga los datos y dibuja la primera pantalla |
| `cifrado.js` | Abre respaldos con contraseña hechos con versiones anteriores (WebCrypto, sin librerías) |
| `tipos.js` | Descripción de los datos (para el editor, no se carga en la página) |
| `sw.js` | Modo sin conexión |
| `manifest.webmanifest` | Datos para instalar la app (nombre, íconos, colores) |
| `tests/logica.test.js`, `tests/cifrado.test.js` | Pruebas de la lógica y del cifrado |
| `eslint.config.js`, `.prettierrc.json`, `.vscode/` | Revisión del código, formato y configuración del editor |
| `tests/pantalla/` | Pruebas de pantalla (Playwright) y el servidor local para correrlas |
| `package.json`, `playwright.config.js` | Solo para las pruebas: la app en sí no usa npm |
| `.github/workflows/pruebas.yml` | Corre las pruebas en GitHub en cada envío |

Si cambiás algún archivo de la app, subí el número de `VERSION` en `sw.js` para que los celulares descarguen la versión nueva.

## Próxima etapa

- Sincronización en la nube con cuenta propia (por ejemplo Supabase) para usar los mismos datos en el celular y en la computadora.
- Cargar los presupuestos de `Control_financiero_2026.xlsx` (hoja Listas, columna E) en Ajustes.
- Importar las cuentas y categorías del Excel `Control_financiero_2026.xlsx`.
