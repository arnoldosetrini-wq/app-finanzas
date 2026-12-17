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
 * @property {number} [presupuesto] - Presupuesto mensual. 0 o ausente = sin límite.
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
 */

export {};
