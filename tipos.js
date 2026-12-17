// Tipos de datos de la app. Solo comentarios JSDoc: este archivo no se carga en la página.
// VS Code los usa para marcar errores en logica.js (con // @ts-check) sin instalar nada.

/**
 * Cuenta bancaria, cooperativa o efectivo.
 * @typedef {Object} Cuenta
 * @property {string} id
 * @property {string} nombre - De 1 a 40 caracteres.
 * @property {number} saldoInicial - Entero, en guaraníes.
 * @property {boolean} ahorro - Si es ahorro, no cuenta como disponible.
 */

/**
 * Categoría de ingreso o gasto.
 * @typedef {Object} Categoria
 * @property {string} id
 * @property {string} nombre - De 1 a 40 caracteres.
 * @property {'gasto'|'ingreso'} tipo
 * @property {'personal'|'proyecta'} area
 * @property {TramoPresupuesto[]} presupuestos - Presupuesto mensual por vigencia (vacío = sin límite).
 */

/**
 * Tramo de presupuesto: vale desde ese mes hasta el próximo tramo. Monto 0 = sin límite.
 * @typedef {Object} TramoPresupuesto
 * @property {string} desde - AAAA-MM.
 * @property {number} monto - Entero, 0 o más.
 */

/**
 * Movimiento: gasto, ingreso o transferencia entre cuentas.
 * @typedef {Object} Movimiento
 * @property {string} id
 * @property {'gasto'|'ingreso'|'transferencia'} tipo
 * @property {'realizado'|'pendiente'} estado
 * @property {string} fecha - AAAA-MM-DD, en hora local.
 * @property {number} monto - Entero mayor que cero.
 * @property {string} cuentaId
 * @property {string|null} cuentaDestinoId - Solo en transferencias.
 * @property {string|null} categoriaId - Solo en gastos e ingresos.
 * @property {string} nota - Máximo 200 caracteres.
 * @property {string} [recurrenciaId] - Si es el pago de un pago fijo.
 * @property {string} [mesPrevisto] - AAAA-MM: el mes del pago fijo al que corresponde.
 * @property {string} [fechaVencimiento] - AAAA-MM-DD: cuándo vencía (se guarda al marcar "Pagado").
 */

/**
 * Pago fijo recurrente. Las ocurrencias de cada mes se calculan, no se guardan.
 * @typedef {Object} Recurrente
 * @property {string} id
 * @property {string} nombre - De 1 a 40 caracteres.
 * @property {string} categoriaId - Categoría de gasto.
 * @property {string} cuentaId
 * @property {number} diaVencimiento - 1 a 31. En meses más cortos, el último día.
 * @property {number} cadaMeses - 1 a 12 (1 = todos los meses).
 * @property {string} desde - AAAA-MM.
 * @property {string|null} hasta - AAAA-MM o null si no termina.
 * @property {string} creado - AAAA-MM: mes de alta. Antes de este mes no hay vencidas.
 * @property {{desde: string, monto: number}[]} importes - Importe por vigencia.
 * @property {{mes: string, tipo: 'omitir'|'monto'|'fecha', valor: (number|string|null)}[]} excepciones
 */

/**
 * Nota anclada a un día del calendario.
 * @typedef {Object} Nota
 * @property {string} id
 * @property {string} fecha - AAAA-MM-DD.
 * @property {string} texto - Máximo 300 caracteres.
 */

/**
 * Ajuste de feriados del año: quitar un feriado de la ley o agregar uno.
 * @typedef {Object} AjusteFeriado
 * @property {string} fecha - AAAA-MM-DD.
 * @property {string} nombre
 * @property {'agregar'|'quitar'} accion
 */

/**
 * Todo lo que guarda la app (y lo que va en un respaldo).
 * @typedef {Object} Estado
 * @property {number} version - Versión del formato. Ver VERSION_DATOS en logica.js.
 * @property {Cuenta[]} cuentas
 * @property {Categoria[]} categorias
 * @property {Movimiento[]} movimientos
 * @property {Nota[]} notas
 * @property {AjusteFeriado[]} feriadosAjustes
 * @property {Recurrente[]} recurrentes - Pagos fijos (desde la versión 2).
 */

export {};
