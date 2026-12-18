# Control financiero personal: documentación del proyecto

Documento para revisar o continuar el proyecto. Describe la idea, la arquitectura, las reglas de negocio, el estado actual, las limitaciones y lo que falta.

## 1. Idea

Una app web instalable en el celular (PWA) para llevar las finanzas personales en guaraníes: cuentas, ingresos, gastos, transferencias, pagos pendientes, presupuesto mensual, calendario con feriados y notas por día.

Reemplaza y amplía un Excel de control financiero que ya existía. El objetivo es cargar un movimiento en pocos segundos desde el celular y ver el estado real del dinero: cuánto hay disponible después de pagar lo pendiente, qué vence y qué se va a cobrar.

## 2. Usuario y contexto

- Una persona en Paraguay. Moneda: guaraníes (₲), sin decimales.
- Celular Android. Computadora con Windows 11 Home.
- Uso inicial personal. Podría compartirse con socios más adelante, pero eso no está definido.
- No es programador de oficio. El desarrollo se hace con asistencia de IA.
- Los datos son sensibles (saldos, deudas). No deben enviarse a servicios externos sin decisión explícita.

## 3. Requisitos funcionales (versión actual)

1. Registrar cuentas (bancos, cooperativa, efectivo) con saldo inicial. Cuentas marcables como ahorro.
2. Registrar movimientos de tres tipos: gasto, ingreso y transferencia entre cuentas.
3. Cada movimiento puede ser realizado o pendiente. Lo pendiente no mueve saldos hasta marcarlo.
4. Categorías propias para ingresos y gastos, con área personal o PROYECTA.
5. Presupuesto mensual por categoría de gasto, con alerta al 80 % y aviso de exceso.
6. Inicio con: "Podés gastar", total en cuentas, vencidos, pagos de los próximos 30 días, por cobrar, resultado del mes, presupuesto y saldos por cuenta.
7. Editar y borrar movimientos.
8. Calendario mensual con movimientos, feriados (según la Ley 7544/2025, con ajustes por año) y notas por día.
9. Respaldo y restauración en JSON. Exportación a CSV para Excel.
10. Funciona sin conexión una vez instalada (service worker).
11. Feriados del año: mover un feriado móvil a otra fecha o agregar un feriado extra decretado, desde Ajustes.
12. Protección de datos: si lo guardado no se puede leer, se conserva una copia; antes de importar un respaldo o de borrar todo, se descarga un respaldo automático de lo que hay.
13. Inicio muestra "Podés gastar" (disponible menos pagos pendientes), en rojo si es negativo. Botón 👁 para ocultar los montos; la elección se recuerda en el dispositivo.
14. Cargar: categorías más usadas como botones, monto escrito en palabras, botón Guardar siempre visible, y recuerda la última cuenta usada para cada tipo.
15. Movimientos: buscar por nota, categoría o cuenta; filtrar por mes; mostrar de a 100.
16. Resumen del mes: comparación con el mes anterior, gastos por categoría en barras, y filtro Personal | PROYECTA | Todo.
17. Borrar movimientos, notas, cuentas, categorías y pagos fijos se puede deshacer durante 6 segundos, sin pedir confirmación.
18. Recordatorio de respaldo y vencimientos al calendario del celular (.ics).
19. **Pagos fijos** (alquiler, cuotas, servicios): se cargan una vez y aparecen solos cada mes en Próximos pagos, en el calendario y en el .ics. Importe por vigencia, excepciones por mes ("este mes no se paga", "este mes es otro monto"), pagos parciales, adelantados y atrasados.
20. "Pagado / Cobrado / Hecha" pide la fecha de pago (hoy por defecto) y guarda la fecha de vencimiento original.
21. Presupuesto por vigencia: cambiarlo vale desde el mes actual y no altera los meses pasados.
22. Renombrar cuentas y categorías, editar notas, notas de los próximos 7 días y transferencias pendientes en Inicio.

## 4. Decisiones de diseño

| Decisión | Motivo | Consecuencia |
|---|---|---|
| HTML, CSS y JavaScript sin frameworks ni build | Simple de mantener, no requiere instalar nada | Todo el render es manual con cadenas de texto |
| PWA (manifest + service worker) | Se instala desde el navegador, sin Play Store | Requiere publicar en https |
| Datos en `localStorage`, un solo JSON | Sin servidor ni cuenta | Los datos quedan solo en ese navegador o app instalada |
| Lógica separada de la pantalla (`logica.js` no toca el DOM) | Se puede probar con Node | Hay que mantener la separación |
| Montos como enteros | Guaraníes no usan decimales | El formulario limpia separadores antes de guardar |
| Fechas como texto `AAAA-MM-DD` en hora local | Evita que el día se corra por UTC | Las comparaciones de fecha son por texto |
| Render completo del HTML en cada cambio | Simple, sin estado de interfaz complejo | Se pierde el foco de los campos; el formulario guarda lo escrito en `borrador` antes de cambiar de botón. La búsqueda de movimientos es la excepción: solo redibuja la lista |
| Eventos delegados en `document` con `data-accion`, `data-tab`, `data-form` | Un solo listener por tipo de evento | Cada acción nueva necesita su caso en el `if/else` |
| Feriados como ley + lista de ajustes (no una lista fija de fechas) | La ley permite que el Poder Ejecutivo mueva algunos por decreto | Los ajustes se guardan en el respaldo (`feriadosAjustes`) |
| Guardar = armar el texto, grabar, y si falla volver al último estado grabado | Un fallo de almacenamiento no deja la pantalla con datos que no se guardaron | Cada cambio en memoria se deshace solo si la grabación falla |
| Preferencias de pantalla (ocultar montos, última cuenta por tipo) en una clave aparte | No cambian los datos ni entran en los respaldos | Si se borra el almacenamiento del navegador, se pierden, pero no los datos |
| Borrar sin confirmación, con botón Deshacer de 6 segundos | Un toque para borrar y una salida si fue sin querer | El deshacer no sobrevive a recargar la app. Importar y borrar todo sí siguen pidiendo confirmación |
| Pantalla en varios archivos con `window.App`, sin módulos ES | Se sigue abriendo con doble clic en `index.html`, sin servidor | Cada archivo se carga con su `<script>` en el orden de `index.html`, y el de la lista de `sw.js` |
| Dependencias de prueba (Playwright) solo en `devDependencies` | La app sigue sin npm; las pruebas de pantalla sí lo necesitan | `npm install` solo hace falta para correr las pruebas |
| Formatos de datos con `migrar()` paso a paso | Un respaldo viejo entra en la versión actual sin perder datos | Cada cambio de formato agrega un paso y sube `VERSION_DATOS` |

## 5. Estructura de archivos

```
app-finanzas/
├── index.html            Estructura de la página, barra inferior (5 pestañas) y botón 👁
├── styles.css            Estilos, con modo oscuro automático (prefers-color-scheme)
├── logica.js             Reglas de negocio, sin DOM. Exporta window.Logica (o module.exports en Node)
├── app/                  Pantallas y acciones. Scripts clásicos que comparten window.App
│   ├── estado.js         Datos, preferencias, guardado y borrador del formulario
│   ├── util.js           Formato de montos y fechas, búsqueda
│   ├── render.js         Dibuja la pantalla actual y los avisos
│   ├── vistas/           Una pantalla por archivo: inicio, movimientos, calendario, cargar, cuentas, ajustes
│   ├── acciones.js       Guardar, pagar, pagos fijos, borrar con Deshacer, renombrar, feriados, respaldos e importación
│   ├── eventos.js        Listeners y el objeto ACCIONES (cada data-accion → su función)
│   └── main.js           Arranque
├── sw.js                 Service worker: caché de la app, red primero, respaldo sin conexión
├── manifest.webmanifest  Nombre, colores, íconos e instalación
├── icon.svg              Ícono vectorial
├── icon-192.png          Ícono Android
├── icon-512.png          Ícono Android (alta resolución)
├── apple-touch-icon.png  Ícono iPhone (180 px)
├── README.md             Instrucciones de uso, publicación e instalación
├── DOCUMENTACION.md      Este documento
├── cifrado.js            Lee respaldos cifrados con contraseña de versiones anteriores (WebCrypto), sin DOM. Exporta window.Cifrado
├── tipos.js              Tipos de datos en JSDoc (para // @ts-check de logica.js)
├── package.json          Solo para las pruebas de pantalla (la app no usa npm)
├── playwright.config.js  Configuración de las pruebas de pantalla
├── .github/workflows/pruebas.yml   Corre las dos pruebas en GitHub en cada envío
└── tests/
    ├── logica.test.js    69 pruebas de la lógica (node:test)
    ├── cifrado.test.js   7 pruebas del respaldo cifrado
    └── pantalla/         17 pruebas de pantalla (Playwright) y servidor local para correrlas
```

Constantes importantes:
- Clave de `localStorage` de los datos: `finanzas-personal-v1`.
- Preferencias de pantalla: `finanzas-personal-prefs`, con `{ ultimaCuenta: { gasto, ingreso, transferencia }, ocultarMontos, ultimoRespaldo, cambiosDesde }`. No forma parte de los datos ni de los respaldos.
- Copia de datos que no se pudieron leer: `finanzas-personal-v1-danado-AAAA-MM-DD` (si ya existe una de ese día, se agrega `-2`, `-3`…). Nunca se borra sola.
- Versión de los datos: `VERSION_DATOS` en `logica.js` (hoy 2: pagos fijos y presupuesto por vigencia). Un cambio de formato sube este número y agrega un paso en `migrar()`.
- Versión de caché del service worker: `finanzas-v12`. Hay que subirla cada vez que cambie un archivo de la app, para que los celulares descarguen la versión nueva.

## 6. Modelo de datos

Todo el estado es un solo objeto JSON:

```json
{
  "version": 2,
  "cuentas": [
    { "id": "m1abc2", "nombre": "Banco A", "saldoInicial": 5000000, "ahorro": false }
  ],
  "categorias": [
    { "id": "m1abd3", "nombre": "Alquiler", "tipo": "gasto", "area": "personal",
      "presupuestos": [{ "desde": "2026-12", "monto": 1500000 }, { "desde": "2027-03", "monto": 1800000 }] }
  ],
  "movimientos": [
    {
      "id": "m1abe4",
      "fecha": "2026-12-08",
      "tipo": "gasto",
      "monto": 85000,
      "estado": "realizado",
      "cuentaId": "m1abc2",
      "cuentaDestinoId": null,
      "categoriaId": "m1abd3",
      "nota": "texto libre, máximo 200",
      "recurrenciaId": "m1abg6",
      "mesPrevisto": "2026-12",
      "fechaVencimiento": "2026-12-10"
    }
  ],
  "recurrentes": [
    {
      "id": "m1abg6",
      "nombre": "Alquiler depto",
      "categoriaId": "m1abd3",
      "cuentaId": "m1abc2",
      "diaVencimiento": 10,
      "cadaMeses": 1,
      "desde": "2026-12",
      "hasta": null,
      "creado": "2026-12",
      "importes": [{ "desde": "2026-12", "monto": 1500000 }, { "desde": "2027-03", "monto": 1650000 }],
      "excepciones": [{ "mes": "2027-01", "tipo": "omitir", "valor": null }]
    }
  ],
  "notas": [
    { "id": "m1abf5", "fecha": "2026-12-25", "texto": "máximo 300 caracteres" }
  ],
  "feriadosAjustes": [
    { "fecha": "2027-09-29", "nombre": "Día de la Batalla de Boquerón", "accion": "quitar" },
    { "fecha": "2027-09-27", "nombre": "Día de la Batalla de Boquerón", "accion": "agregar" }
  ]
}
```

Valores permitidos:
- `tipo` de movimiento: `gasto`, `ingreso`, `transferencia`.
- `estado`: `realizado`, `pendiente`.
- `area` de categoría: `personal`, `proyecta`.
- `cuentaDestinoId` solo existe en transferencias. `categoriaId` solo en gastos e ingresos.
- `feriadosAjustes[].accion`: `quitar` (saca el feriado de la ley con esa fecha y nombre) o `agregar` (suma un feriado con esa fecha y nombre). Se aplican en orden.
- Los `id` se generan con `Date.now()` en base 36 más un sufijo aleatorio. Al importar deben cumplir `^[a-z0-9]+$` y no repetirse dentro de su lista.
- Nombres de cuentas, categorías y feriados: texto de 1 a 40 caracteres. Notas: máximo 300.
- `recurrenciaId`, `mesPrevisto` y `fechaVencimiento` son opcionales: los dos primeros solo en pagos de un pago fijo; `fechaVencimiento` se guarda al marcar "Pagado".
- `recurrentes[]`: día de 1 a 31, `cadaMeses` de 1 a 12, `hasta` null o un mes igual o posterior a `desde`, al menos un importe mayor que cero. `excepciones[].tipo`: `omitir`, `monto` (valor entero) o `fecha` (valor AAAA-MM-DD).
- **Migración 1 → 2:** el `presupuesto` único de cada categoría pasa a `presupuestos: [{ desde: <mes de la migración>, monto }]` (vacío si era 0), y se agrega `recurrentes: []`. Corre sola al abrir la app o al importar un respaldo viejo.
- Respaldos anteriores sin `notas` o `feriadosAjustes` se completan con listas vacías.

## 7. Reglas de negocio

**Saldos**
- Saldo de cuenta = saldo inicial + ingresos realizados − gastos realizados ± transferencias realizadas.
- Lo pendiente no mueve saldos.
- Una transferencia resta en la cuenta de origen y suma en la de destino. No es ingreso ni gasto.
- Total en cuentas = suma de todos los saldos.
- Ahorro = suma de las cuentas marcadas como ahorro.
- Disponible = total − ahorro.

**Pendientes**
- Pago vencido: gasto pendiente con fecha anterior a hoy.
- Próximo pago: gasto pendiente desde hoy hasta 30 días.
- Por cobrar: todo ingreso pendiente.
- "Pagado" (o "Cobrado", o "Hecha" en transferencias) abre un formulario con la fecha de pago, hoy por defecto. Al confirmar, la fecha original queda en `fechaVencimiento` y la fecha del movimiento pasa a ser la del pago. La lista muestra "Pagado el 17/12, vencía el 10/12".
- Los pagos de los pagos fijos se suman a vencidos y próximos (ver **Pagos fijos**).
- **Podés gastar** = disponible − (pagos vencidos + próximos 30 días). Si da negativo, Inicio lo muestra en rojo y dice cuánto falta para cubrir lo pendiente. Por cobrar se muestra aparte y no suma.

**Pagos fijos**
- Las ocurrencias de cada mes se calculan, no se guardan. Un pago fijo con `cadaMeses` 3 aparece en el mes de inicio y cada 3 meses.
- Vencimiento: el día elegido; si el mes es más corto (29, 30 o 31), el último día del mes.
- Importe del mes: el último tramo de `importes` con `desde` menor o igual al mes, salvo una excepción "monto" para ese mes. Cambiar el importe nunca toca los meses anteriores.
- Estado de cada mes: **omitida** (excepción "omitir"), **pagada** (los pagos con ese `recurrenciaId` y `mesPrevisto` alcanzan el importe), **parcial** (pagó menos; lo que falta sigue pendiente), **vencida** (pasó la fecha), **pendiente**. Los meses anteriores al de creación sin pago quedan como "anterior" y no cuentan como deuda.
- Un pago adelantado o atrasado cuenta para su `mesPrevisto`, no para el mes de su fecha. Borrar el pago vuelve el mes a vencido o pendiente.
- Vencidos, próximos 30 días y "Podés gastar" suman lo que falta de los pagos fijos vencidos, pendientes o parciales. Si ya hay un gasto pendiente cargado con ese `recurrenciaId` y `mesPrevisto`, no se cuenta dos veces.
- El mismo mes en que se crea un pago fijo ya cuenta: si el día ya pasó, aparece vencido. Si ya se había pagado antes de cargarlo, se usa "Más… › Este mes no se paga" o se marca "Pagado".
- "Pagado" en un pago fijo crea un gasto realizado con la categoría, la cuenta y el nombre del pago fijo, con fecha y monto editables (un monto menor deja el mes como parcial).
- Finalizar pone el último mes que se paga y no borra nada. Borrar solo se permite si nunca tuvo pagos.
- Una cuenta o categoría usada por un pago fijo cuenta como "en uso" y no se puede borrar.

**Presupuesto**
- Por vigencia: cada categoría de gasto tiene tramos `{ desde, monto }`. Vale el último tramo que empezó en o antes del mes consultado. Monto 0 = sin límite desde ese mes.
- Cambiarlo en Ajustes crea (o reemplaza) el tramo del mes actual: los meses pasados conservan su presupuesto.
- Usado = gastos realizados de la categoría en el mes.
- Alerta desde 80 % de uso. Excedido desde 100 %.

**Resumen del mes**
- Ingresos y gastos realizados cuyo mes (`AAAA-MM`) coincide con el consultado.
- Resultado = ingresos − gastos. Incluye lo de PROYECTA si se carga como categoría.
- Con el filtro Personal o PROYECTA, solo cuentan las categorías de esa área. Todo cuenta todas.
- Variación frente al mes anterior = (actual − anterior) / |anterior| × 100, redondeado. No se muestra si el mes anterior es cero. Si el anterior es negativo, el signo sigue la dirección del cambio (pasar de −500 a +8.000 es una suba).
- Los gastos por categoría se muestran en barras, con el monto y el porcentaje sobre el total del gasto del mes.

**Validaciones de un movimiento**
- Monto entero mayor que cero.
- Fecha con formato válido.
- Tipo y estado permitidos.
- Cuenta existente.
- Categoría del mismo tipo que el movimiento (ingreso o gasto).
- En transferencias: cuenta destino existente y distinta de la de origen.

**Montos al escribir**
- Se toman solo los dígitos. Si se escribe coma decimal (`1.500,50`), lo que sigue a la coma se ignora, porque en guaraníes no hay decimales.
- Mientras se escribe, el monto se separa en miles y el cursor queda donde estaba.
- Debajo del monto se muestra en palabras (por ejemplo "1,2 millones").

**Borrado**
- Una cuenta o categoría solo se puede borrar si no tiene movimientos ni pagos fijos. Se pueden renombrar siempre: los movimientos guardan el id.
- Borrar un movimiento, nota, cuenta o categoría no pide confirmación: aparece "Deshacer" durante 6 segundos y el elemento vuelve al mismo lugar.
- "Borrar todos los datos" e "Importar respaldo" siguen pidiendo confirmación.

**Calendario y feriados**
- Semanas de lunes a domingo.
- Feriados según la **Ley Nº 7544/2025** (Art. 1 y 2). Fijos: 1 de enero, Jueves y Viernes Santo (según la Pascua de cada año), 1 de mayo, 14 y 15 de mayo, 15 de agosto, 8 de diciembre (Día de la Virgen de Caacupé) y 25 de diciembre. Móviles (marcados `movil: true`): 1 de marzo, 12 de junio, 20 de junio (Jura de la Constitución) y 29 de setiembre (Batalla de Boquerón).
- Por el Art. 3 de la ley, el Poder Ejecutivo puede pasar los móviles a un lunes cercano. Eso se carga en Ajustes > Feriados del año, como un ajuste (`feriadosAjustes`), sin tocar la lista de la ley.
- Un móvil movido queda con `origen: "ajuste"` y sigue siendo móvil. "Fecha original" quita el ajuste y vuelve a la fecha de la ley.
- Un feriado extra (decretado) se agrega con fecha y nombre, y se puede quitar.
- El nombre "Día de la Jura de la Constitución" va abreviado (la ley dice "…Constitución Nacional") para respetar el límite de 40 caracteres.
- La ley también menciona el 15 de agosto "y eventualmente" el Día de Transmisión del Mando Presidencial. No está incluido.
- Las notas van ancladas a una fecha, con 1 a 300 caracteres. Se pueden editar y borrar. Las de los próximos 7 días aparecen en Inicio.
- Si la app queda abierta de un día para otro, al volver a mostrarla "hoy", el calendario y la fecha por defecto del formulario se actualizan. La fecha que el usuario eligió a mano no se cambia. Si el día no cambió, la pantalla no se vuelve a dibujar, así no se pierde lo que se estaba escribiendo.

**Respaldo**
- El JSON incluye todo el estado, con los feriados ajustados. No incluye las preferencias de pantalla.
- Importar reemplaza todos los datos, con confirmación. Antes de reemplazar se descarga `finanzas-antes-de-importar-AAAA-MM-DD.json` con lo que había.
- Un respaldo se rechaza entero si tiene identificadores no válidos o repetidos, nombres vacíos o de más de 40 caracteres, notas de más de 300, feriados ajustados con datos no válidos o movimientos incompletos. No se importa nada a medias.
- "Borrar todos los datos" también descarga antes un respaldo: `finanzas-antes-de-borrar-AAAA-MM-DD.json`.
- Si lo guardado en `localStorage` no se puede leer, se copia tal cual en `finanzas-personal-v1-danado-AAAA-MM-DD` y se avisa. En Ajustes aparece "Descargar copia dañada" mientras exista esa copia. Si no se puede ni copiar, la app no guarda nada hasta que se libere espacio.
- Si lo guardado es de una versión más nueva de la app, no se copia como dañado ni se toca: la app muestra un aviso, no muestra ni guarda nada, y pide recargar con conexión para actualizarse. Así no se pisan los datos con una base vacía.
- **Respaldo cifrado (solo lectura desde el 18/12/2026):** a pedido del usuario, Ajustes ya no ofrece crear respaldos con contraseña; queda solo el respaldo común (.json). cifrado.js se conserva para poder importar los que se hayan hecho antes. Formato: PBKDF2 con SHA-256 y 600.000 iteraciones deriva la clave desde la contraseña; AES-GCM cifra, con sal (16 bytes) e IV (12 bytes) aleatorios en cada respaldo. Archivo `finanzas-respaldo-cifrado-AAAA-MM-DD.json` con `{ formato: "finanzas-cifrado", version: 1, sal, iv, iteraciones, datos }` en base64. La contraseña se pide dos veces, con mínimo 8 caracteres, y se avisa que si se olvida el respaldo no se puede abrir. El respaldo sin cifrar sigue disponible.
- "Importar respaldo" acepta los comunes y los cifrados viejos: si el archivo está cifrado, Ajustes pide la contraseña. Con una contraseña equivocada (o un archivo modificado) no se importa nada y se puede volver a intentar. Al leer, se rechazan archivos con iteraciones fuera de 100.000–10.000.000 o de una versión más nueva.
- **Recordatorio de respaldo:** las preferencias del dispositivo guardan `ultimoRespaldo` (último respaldo descargado, común o cifrado) y `cambiosDesde` (día del primer cambio guardado después). Si hubo cambios y pasaron más de 7 días desde el último respaldo (o desde el primer cambio, si nunca hubo respaldo), Inicio muestra "Hace X días que no hacés un respaldo" con un botón para descargarlo. Cuenta cualquier cambio de datos, no solo movimientos. Los respaldos automáticos antes de importar o borrar no cuentan.
- Al arrancar, la app pide `navigator.storage.persist()` para que el navegador no borre los datos por falta de espacio. Ajustes muestra si el navegador lo aceptó.
- **Vencimientos al calendario:** `vencimientos-AAAA-MM-DD.ics` (iCalendar) con cada gasto pendiente de hoy a 60 días: evento de día completo "Pagar: <categoría> ₲ <monto>", la cuenta y la nota en la descripción, y un aviso 15 horas antes del inicio (el día anterior a las 9:00). UID `<id del movimiento>@finanzas`, así al volver a importarlo no se duplica. Líneas de hasta 75 bytes y texto escapado según el formato.
- CSV con separador `;` y BOM UTF-8, para que Excel en configuración hispana lo abra bien. Las celdas que empiezan con `=`, `+`, `-` o `@` llevan una comilla simple delante, para que Excel no las tome como fórmula.

## 8. Pantallas y navegación

Barra inferior: **Inicio | Movimientos | + Cargar | Cuentas | Ajustes**. Arriba a la derecha, el botón 👁 oculta o muestra todos los montos de la pantalla (aparecen como ₲ •••••). Solo cambia lo que se ve: los respaldos y el CSV siguen con los montos completos.

- **Inicio (diseño de diciembre 2026):** encabezado con la fecha del día. Tarjeta azul "Podés gastar" (roja si es negativo) con el texto "después de pagar todo lo pendiente hasta el …", gráfico escalonado "Tu saldo, día a día" de los próximos 30 días (`proyeccionSaldo`) y pie con disponible, pendiente y ahorro aparte. Tres cajitas: vencidos, próximos 30 días y por cobrar. "A pagar": columna con la fecha (roja si está vencido), ícono según la categoría, cuánto queda del disponible después de cada pago, botón Pagado (pagos fijos con Pagado y Más… en su renglón) y los cobros esperados en verde ("no cuenta en el saldo"), hasta 8 filas. Transferencias pendientes y notas de los próximos 7 días. El mes con flechas ‹ › para ver meses anteriores, filtro Personal / PROYECTA / Todo, Entró y Salió con variación (verde si mejora, rojo si empeora), "Te sobró" o "Te faltó", "En qué se fue" (5 categorías y el resto junto) y presupuestos con Bien / Atención / Excedido. "Dónde está la plata": cuentas, "Para gastar" y aparte las de ahorro. Barra de abajo con íconos y el botón "+ Cargar".
- **Movimientos:** selector Lista | Calendario.
  - *Lista:* filtro Todos | Pendientes, buscador (nota, categoría o cuenta), selector de mes, agrupada por fecha con el total del día (ingresos − gastos realizados). Muestra 100 y un botón "Ver más" para seguir. Cada movimiento tiene Pagado/Cobrado/Hecha con fecha (si está pendiente), Editar y Borrar. Los pagos muestran "Pagado el 17/12, vencía el 10/12" y, si son de un pago fijo, la cuota del mes.
  - *Calendario:* cuadrícula mensual con puntos de color (gasto, ingreso, pendiente, feriado, nota). Navegación con ‹ ›, botón "Ir a hoy". Los pagos fijos por pagar suman el punto de pendiente. Al tocar un día: feriado (con su nombre, y si es móvil), pagos fijos de ese día (con su estado y "Pagado"), movimientos, notas (con editar y borrar) y formulario para anotar.
- **+ Cargar:** selector Gasto | Ingreso | Transferencia, monto grande con el valor en palabras, categorías más usadas de los últimos 60 días (tocar una la elige), cuenta (o "desde" y "hacia"), fecha, Realizado | Pendiente y nota. El botón Guardar queda fijo abajo, siempre visible. La cuenta propuesta es la última que se usó para ese tipo. Si no hay una propuesta, aparece «Elegí una cuenta» y «Elegí una categoría»: la app no elige por su cuenta, y no guarda hasta que el usuario elija (el aviso lo dice). En modo edición muestra un banner con "Cancelar edición" y el botón dice "Guardar cambios". Si cambiás de pestaña sin guardar, la edición se descarta. La fecha se pone en hoy salvo que el usuario la haya elegido a mano.
- **Cuentas:** lista con saldo actual, saldo inicial editable en línea, Renombrar, y Eliminar si no tiene movimientos ni pagos fijos. Alta de cuenta con nombre, saldo inicial y opción de ahorro.
- **Ajustes:** **Pagos fijos** (lista con importe del mes, día, frecuencia y cambios por mes con "Quitar"; Editar, Cambiar importe desde un mes, Finalizar, y Borrar si nunca tuvo pagos; alta con nombre, monto, categoría, cuenta, día, frecuencia y mes de inicio). Categorías de ingreso y de gasto (alta, Renombrar, baja si no están en uso, presupuesto mensual en gastos desde el mes actual). **Feriados del año** (con ‹ › para cambiar de año; mover, volver a la fecha original, quitar un feriado agregado, y agregar uno). Respaldo: fecha del último respaldo, estado del almacenamiento persistente, respaldo JSON, exportación CSV, importar respaldo (común o cifrado, con la contraseña), descargar copia dañada (si existe). Respaldo cifrado con contraseña. Vencimientos al calendario: cómo abrir el .ics en Android. Borrar todo.

## 9. Funciones principales

**`logica.js`** (expuesto como `window.Logica`):

| Función | Qué hace |
|---|---|
| `nuevoEstado()` | Estado inicial con cuentas y categorías de ejemplo, sin saldos ni movimientos |
| `completarEstado(datos)` | Completa campos que faltan en datos anteriores (presupuesto, notas, feriados ajustados). No valida |
| `migrar(datos)` | Lleva un estado o respaldo a la versión actual, paso a paso. Rechaza datos de una versión más nueva |
| `crearMovimiento(datos)` | Normaliza un formulario a movimiento (monto entero, campos según tipo) |
| `validarMovimiento(m, estado)` | Devuelve la lista de errores (vacía si es válido) |
| `actualizarMovimiento(estado, id, datos)` | Reemplaza un movimiento conservando el id |
| `calcularSaldos(estado)` | Saldo por cuenta, solo con lo realizado |
| `resumenCuentas(estado)` | Cuentas con saldo, total, ahorro y disponible |
| `resumenPendientes(estado, hoy, dias)` | Vencidos, próximos y por cobrar con sus totales |
| `resumenDisponible(estado, hoy)` | Disponible, pagos pendientes, "podés gastar" (puede ser negativo) y por cobrar |
| `proyeccionSaldo(estado, hoy, dias)` | Cómo baja el disponible pago por pago en los próximos días (vencidos hoy; cobros no suman). Termina en "podés gastar" |
| `resumenMes(estado, "AAAA-MM", area?)` | Ingresos, gastos, resultado, gastos por categoría completos y top 5. Con `area` filtra por área |
| `mesAnterior("AAAA-MM")`, `variacionPorcentual(actual, anterior)` | Mes previo y variación en % (null si el anterior es cero) |
| `estadoPresupuestos(estado, mes)` | Uso de cada presupuesto con situación ok, alerta o excedido |
| `categoriasFrecuentes(estado, tipo, hoy, dias, limite)` | Categorías más usadas en los últimos días, para los botones de Cargar |
| `montoEnPalabras(n)` | "1,2 millones", "350 mil" (vacío si es cero) |
| `buscarMovimientos(estado, {texto, mes, soloPendientes})` | Filtra la lista, del más nuevo al más viejo |
| `mesesConMovimientos(estado)`, `netoRealizado(movs)` | Meses con datos para el selector; ingresos − gastos realizados de una lista |
| `cuentaEnUso`, `categoriaEnUso` | Para impedir borrados con movimientos |
| `pascua(anio)` | Fecha de Pascua del año |
| `feriadosNacionales(anio, ajustes)` | Feriados del año: ley más ajustes. Cada uno trae `fecha`, `nombre`, `movil` y `origen` (`ley` o `ajuste`) |
| `moverFeriado(ajustes, anio, nombre, nuevaFecha)`, `restaurarFeriado(ajustes, anio, nombre)` | Devuelven `{ ajustes, errores }` con el cambio de un feriado móvil |
| `agregarFeriado(ajustes, fecha, nombre)`, `quitarFeriadoAgregado(ajustes, fecha, nombre)` | Devuelven `{ ajustes, errores }` para feriados extra |
| `construirMes(estado, anio, mes, hoy)` | Celdas del calendario con movimientos, feriado (nombre) y notas por día |
| `crearNota`, `borrarNota` | Alta y baja de notas |
| `exportarCSV`, `exportarJSON`, `importarJSON` | Respaldos y validación al importar |
| `exportarICS(estado, hoy, dias)` | Calendario .ics con los gastos pendientes y los pagos fijos por pagar de los próximos días (60 por defecto) |
| `marcarPagado(estado, id, fechaPago)` | Pendiente → realizado, guardando `fechaVencimiento` |
| `ocurrencias(estado, desdeMes, hastaMes, hoy)` | Meses de cada pago fijo con fecha, importe, lo pagado, lo que falta y su estado |
| `ocurrenciasPorPagar(estado, hoy, hastaFecha)` | Lo que falta de los pagos fijos, con forma de gasto pendiente (lo usa `resumenPendientes`) |
| `crearRecurrente`, `editarRecurrente`, `cambiarImporte`, `finalizarRecurrente`, `borrarRecurrente` | Alta, cambios y baja de pagos fijos. Devuelven la lista de errores |
| `ponerExcepcion`, `quitarExcepcion` | "Este mes no se paga", "otro monto" u "otra fecha" para un mes |
| `pagarOcurrencia(estado, id, mes, fechaPago, monto)` | Registra el pago (o pago parcial) de un mes |
| `presupuestoVigente(categoria, mes)`, `fijarPresupuesto(estado, id, mes, monto)` | Presupuesto por vigencia |
| `renombrar(estado, coleccion, id, nombre)`, `editarNota(estado, id, texto)` | Mejoras chicas, con validación |
| `notasProximas(estado, hoy, dias)`, `transferenciasPendientes(estado)` | Listas de Inicio |
| `recordatorioRespaldo(ultimoRespaldo, cambiosDesde, hoy, dias)` | `null` o `{ dias, nunca }` para la tarjeta de Inicio |
| `diasEntre(desde, hasta)` | Días de calendario entre dos fechas |

**`cifrado.js`** (expuesto como `window.Cifrado`): `cifrarTexto(texto, clave)` y `descifrarTexto(archivo, clave)` (devuelven promesas), `esRespaldoCifrado(texto)` y `validarClave(clave, repetida)`.
| `parseMonto`, `formatearNumero`, `formatearMonto` | Separadores de miles y formato ₲ |
| `hoyISO`, `sumarDias`, `uid` | Utilidades de fecha e identificadores |

**`app/`:** `cargarEstado` (con la copia de datos dañados), `guardar` (arma el texto, graba, y deshace si falla), `cargarPrefs` y `guardarPrefs`, `fmt` (muestra ₲ ••••• si los montos están ocultos), `sincronizarDia`, `render`, `registrarBorrado` y `deshacerBorrado`, `formatearCampoMonto` (separa miles mientras se escribe), `htmlListaMovimientos` y `actualizarListaMovimientos` (solo redibujan la lista al buscar). Hay una función `vista...` por pantalla (`vistaInicio`, `vistaMovimientos`, `vistaListaMovimientos`, `vistaCalendario`, `vistaCargar`, `vistaCuentas`, `vistaAjustes`, `vistaFeriados`, `vistaPresupuestos`), y ayudas como `barrasCategorias` y `variacionTexto`. Las acciones son `guardarMovimiento`, `confirmarPago` (formulario "Pagado" con fecha, para pendientes y pagos fijos), `nuevoRecurrente`, `editarRecurrenteForm`, `importeRecurrenteForm`, `finalizarRecurrenteForm`, `borrarRecurrenteUI`, `omitirMes`, `montoMesForm`, `quitarExcepcionUI`, `renombrarForm`, `editarNotaForm`, `borrarMovimiento`, `abrirEdicion`, `cancelarEdicion`, `guardarCuenta`, `guardarSaldo`, `borrarCuenta`, `guardarCategoria`, `borrarCategoria`, `guardarPresupuesto`, `guardarNota`, `borrarNota`, `moverMes`, `irAHoy`, `moverFeriadoForm`, `agregarFeriadoForm`, `restaurarFeriadoUI`, `quitarFeriadoUI`, `descargarRespaldoPrevio`, `descargarCopiaDanada`, `exportar`, `descargarCifrado`, `importarArchivo`, `abrirCifrado`, `aplicarImportacion`, `exportarICS` y `reiniciar`.

## 10. Estado de las pruebas

- **Pruebas unitarias:** 77 con `npm test`: 70 en `tests/logica.test.js` y 7 en `tests/cifrado.test.js` (cifrar y descifrar, contraseña equivocada, archivo modificado, sal e IV nuevos, detección, archivos dañados o más nuevos, validación de la contraseña). Cubren saldos, transferencias, ahorro, pendientes, "podés gastar", presupuestos, validaciones, edición, CSV (incluidas las fórmulas), importación (identificadores, nombres, notas, feriados ajustados), Pascua, feriados de la ley con ajustes, calendario, notas, formato de montos con coma, montos en palabras, categorías frecuentes, resumen del mes por área, variación frente al mes anterior (también con mes anterior negativo), búsqueda, neto realizado, migración de respaldos viejos, rechazo de versiones nuevas, archivo .ics (filtro de 60 días, UID estable, escape y líneas de 75 bytes), recordatorio de respaldo, migración 1 → 2, presupuesto por vigencia, "Pagado" con fecha de vencimiento, y pagos fijos (fin de mes corto y bisiesto, cambio de importe en marzo, pago adelantado y atrasado, parcial, mes omitido y otro monto, borrar el pago vuelve a vencida, vencidas solo desde la creación, sin contar dos veces, cada 3 meses, finalizar y borrar, validaciones, respaldo, calendario y .ics), renombrar, editar notas, notas próximas y transferencias pendientes. Todas pasan.
- **Pruebas de pantalla:** se hicieron en Edge sin interfaz, con datos ficticios, a 390 px de ancho. Se verificó que cada pantalla carga sin errores de JavaScript, que guardar y marcar como pagado funcionan, que el aviso de monto vacío aparece y no guarda, que la edición reemplaza sin duplicar, que el presupuesto se guarda y que el calendario avanza de mes y de año. En la Etapa 2 se verificó además: ocultar montos (y que la elección se recuerde), categorías rápidas, cuenta recordada, monto en palabras, aviso de pago pendiente, "Podés gastar" en positivo y en negativo, la búsqueda sin perder el foco, "Ver más", el filtro por mes, Deshacer al borrar un movimiento, la variación con mes anterior negativo, el resumen por área, y el nombre de los feriados al tocarlos. Sin errores de JavaScript. Las capturas de 390 px mostraron dos problemas que se corrigieron: montos cortados en las tarjetas de vencidos y próximos, y el signo de la variación cuando el mes anterior era negativo. Esas pruebas temporales no están en el proyecto. Desde la Etapa 3, las pruebas de pantalla sí están: `npm run test:pantalla`, con 17 pruebas (cargar y baja el saldo, pendiente a pagado sin duplicar, editar sin duplicar, monto vacío, monto al cambiar de tipo, exportar/borrar/importar, calendario de diciembre a enero, nota con HTML, modo sin conexión, datos de una versión más nueva que no se pisan, cuenta o categoría sin elegir, respaldo cifrado de ida y vuelta con contraseña equivocada y correcta, recordatorio de respaldo, archivo .ics, pago fijo con pago parcial y "otro monto", "Pagado" con otra fecha, y renombrar, editar nota, notas próximas y transferencias pendientes). Corren con Microsoft Edge en Windows y con Chromium en GitHub Actions.
- **Probado en el celular del usuario:** la app funciona bien en el uso general (etapas 1, 2 y 3, y la revisión posterior).
- **No probado todavía:** descarga de archivos desde el celular, importación de un respaldo desde el teléfono, la descarga automática de respaldos y la copia de datos dañados en un celular real, y cualquier iPhone. De la Etapa 4: abrir el .ics en Google Calendar desde Android, el tiempo de cifrado en el celular, y si el navegador del celular acepta el almacenamiento persistente.

## 11. Limitaciones conocidas

1. **Sin sincronización:** cada navegador o app instalada tiene sus propios datos. Celular y computadora no se comparten.
2. **En iPhone**, la app instalada podría guardar sus datos aparte de Safari (comportamiento de iOS, no verificado en un iPhone real).
3. **Sin autenticación ni PIN:** cualquiera con el celular desbloqueado puede abrirla.
4. **Los datos no están cifrados** en `localStorage` ni en el respaldo: quien tenga el archivo .json puede leerlo. Guardalo en un lugar privado (OneDrive personal).
5. **Feriados:** la lista sigue la Ley 7544/2025 (texto leído en bacn.gov.py). No incluye el 15 de agosto "eventualmente" como Día de Transmisión del Mando, ni los feriados extra que decrete el Poder Ejecutivo por su cuenta, salvo que se carguen a mano como ajuste.
6. **Presupuesto por vigencia:** al migrar a la versión 2, el presupuesto que había vale desde el mes de la migración; los meses anteriores quedan sin presupuesto.
7. **Pagos fijos:** solo gastos (no ingresos fijos como el salario). La excepción "otra fecha" existe en la lógica pero todavía no tiene botón en la pantalla.
8. **No hay módulo de deudas** (cuotero, capital e interés), ni metas, ni patrimonio histórico, ni gráficos.
9. **PROYECTA** está solo como área de categoría. No hay caja separada, retiros, ni trabajos con ingreso previsto.
10. **"Pagado"** en movimientos cargados antes de la Etapa 5 no tiene la fecha de vencimiento original: solo se guarda desde ahora.
11. **Notas:** máximo 300 caracteres.
12. **Categorías y cuentas:** se renombran, pero no cambian de tipo ni de área.
13. **Calendario:** la semana empieza en lunes.
14. **Deshacer** dura 6 segundos y se pierde al recargar o cerrar la app.
15. **Importar respaldo** reemplaza todo (con respaldo automático previo).
16. **Almacenamiento:** `localStorage` tiene un límite aproximado de 5 MB. La app avisa si no puede guardar, pero no hay estrategia de limpieza.
17. **Pruebas de pantalla:** cubren 17 flujos principales, no todas las pantallas ni todos los casos borde.
18. **Importación desde el Excel** original: no implementada. Falta que el usuario pase el archivo para analizarlo (Etapa 4.4).
19. **Descarga automática de respaldos:** depende de que el navegador o el celular permita descargar archivos sin pedir permiso. No se verificó en Android.
20. **Calendario .ics:** es una foto del momento. Si después se paga o se borra un pendiente, el evento sigue en Google Calendar hasta borrarlo a mano.

## 12. Hoja de ruta propuesta

Ver el plan por etapas en el mensaje de planificación. Están aplicadas la Etapa 1 (arreglos urgentes), la Etapa 2 (presentación y diseño) y la Etapa 3 (estructura y pruebas), y subidas a GitHub. Las pruebas de GitHub Actions pasan. Las etapas 2 y 3 y la revisión posterior se probaron en el celular del usuario. A pedido del usuario se siguió igual con la Etapa 4: hechos 4.1 (respaldo cifrado), 4.2 (recordatorio y almacenamiento persistente) y 4.3 (vencimientos .ics). Falta 4.4 (Excel): el usuario tiene que pasar el archivo, revisado, para analizar hojas y columnas antes de programar el importador. A pedido del usuario se hizo también la Etapa 5 completa: 5.1 y 5.2 (pagos fijos, lógica y pantalla), 5.3 ("Pagado" con fecha de vencimiento), 5.4 (presupuesto por vigencia) y 5.5 (renombrar, editar notas, notas próximas y transferencias pendientes en Inicio). Datos en versión 2.

1. **Publicación:** hecha en GitHub Pages. Cada etapa se sube con commit y push, y se prueba en el celular antes de seguir.
2. **Pagos fijos recurrentes:** hechos en la Etapa 5 (ver Reglas de negocio). Pendiente: ingresos fijos y el botón "otra fecha".
3. **Sincronización con Supabase** (propuesta):
   - Tablas por entidad (cuentas, categorías, movimientos, notas, recurrentes), con `user_id`, `updated_at` y borrado lógico (`deleted`).
   - Seguridad por fila: cada usuario solo ve sus registros.
   - Inicio de sesión por correo (enlace mágico).
   - Offline primero: los cambios locales se guardan y se suben cuando hay conexión. En conflicto gana el `updated_at` más reciente.
4. **Avisos de vencimiento.** Sin servidor, solo funcionan con la app abierta. Con la nube se pueden programar.
5. **Bloqueo con PIN** y, opcionalmente, cifrado de datos locales con WebCrypto.
6. **Importación desde el Excel** (Etapa 4.4): cuentas, categorías, presupuestos y movimientos, desde CSV con vista previa.
7. **Módulos de largo plazo:** deudas con cuotero, metas, patrimonio histórico, gráficos mensuales y comparación entre meses.
8. **PROYECTA como módulo separado:** caja del negocio, retiros hacia lo personal, trabajos con ingreso previsto.
9. **Mejoras menores:** hechas en la Etapa 5.

## 13. Preguntas abiertas para revisar

1. Pagos fijos (hechos): ¿falta algún caso del uso real, por ejemplo cuotas con fecha de fin conocida o ingresos fijos?
2. Para sincronizar datos de una sola persona en Paraguay: ¿Supabase, Firebase, o un enfoque más simple? Comparar costo, complejidad y riesgo.
3. ¿Cómo proteger datos financieros en una PWA sin servidor propio? PIN, cifrado local y respaldos cifrados: ¿qué vale la pena y qué no?
4. ¿Qué se puede hacer de verdad con avisos en Android desde una PWA sin servidor?
5. ¿Qué pruebas automatizadas de pantalla conviene agregar, y con qué herramienta?
6. **Revisión del código (hecha):** se revisaron `logica.js` y todo `app/`. Se corrigieron: datos de una versión más nueva que se trataban como dañados (y el primer guardado podía pisarlos); cuenta y categoría que se guardaban por defecto sin que el usuario las eligiera; el re-dibujado al volver a la app, que borraba lo que se escribía en otras pantallas; una pantalla con error que dejaba la app en blanco. Quedan sin cambiar: el aviso de tipo estricto de TypeScript (175 parámetros sin tipo, sin efecto en el funcionamiento) y la fecha de "Pagado" (limitación 10).

## 14. Cómo ejecutar y publicar

- **Pruebas:** `npm test` (lógica, con Node 18 o superior) y `npm run test:pantalla` (pantalla, con Microsoft Edge). Ver el README.
- **Abrir en la computadora:** `index.html` en el navegador. El modo sin conexión solo funciona con https.
- **Publicar:** GitHub Pages desde la rama principal, carpeta raíz. La URL es pública, pero no contiene datos: cada usuario guarda los suyos en su dispositivo.
- **Instalar en Android:** abrir la URL en Chrome, menú ⋮ > "Instalar aplicación".
- **Instalar en iPhone:** abrir la URL en Safari, Compartir > "Agregar a pantalla de inicio".
- **Después de cambiar archivos:** subir `VERSION` en `sw.js`.
- **Archivo nuevo de la app:** agregarlo también a la lista `ARCHIVOS` de `sw.js` y a `index.html`, para que funcione sin conexión.
