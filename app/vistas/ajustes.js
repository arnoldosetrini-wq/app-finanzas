// Pantalla Ajustes: categorías y presupuestos, feriados del año, respaldo y borrado de datos.
(function () {
  'use strict';

  var A = window.App = window.App || {};
  var L = window.Logica;
  var S = A.S;
  var esc = A.esc, fmt = A.fmt;

  function presupuestoForm(c) {
    return '<form class="inline" data-form="presupuesto" data-id="' + c.id + '">' +
      '<span class="sub">Presupuesto/mes</span>' +
      '<input class="dinero chico" name="presupuesto" inputmode="numeric" placeholder="sin límite" value="' +
        (L.presupuestoVigente(c, L.hoyISO().slice(0, 7)) ? L.formatearNumero(L.presupuestoVigente(c, L.hoyISO().slice(0, 7))) : '') + '">' +
      '<button class="mini" type="submit">OK</button>' +
    '</form>';
  }

  // Formulario en línea para renombrar una cuenta o categoría ("cuentas|<id>" o "categorias|<id>").
  function formRenombrar(coleccion, item) {
    return '<form class="inline" data-form="renombrar" data-coleccion="' + coleccion + '" data-id="' + item.id + '">' +
      '<input type="text" name="nombre" maxlength="40" value="' + esc(item.nombre) + '" aria-label="Nombre nuevo">' +
      '<button class="mini" type="submit">Guardar</button>' +
      '<button class="mini" type="button" data-accion="cancelar-renombrar">Cancelar</button>' +
    '</form>';
  }

  function botonRenombrar(coleccion, item) {
    return '<button class="mini" type="button" data-accion="renombrar" data-clave="' + coleccion + '|' + item.id + '">Renombrar</button>';
  }

  // ---------- Pagos fijos ----------

  function opciones(lista, seleccionada, vacio) {
    var hay = lista.some(function (x) { return x.id === seleccionada; });
    return '<option value="" disabled' + (hay ? '' : ' selected') + '>' + vacio + '</option>' +
      lista.map(function (x) {
        return '<option value="' + x.id + '"' + (x.id === seleccionada ? ' selected' : '') + '>' + esc(x.nombre) + '</option>';
      }).join('');
  }

  function opcionesCada(valor) {
    return [[1, 'Todos los meses'], [2, 'Cada 2 meses'], [3, 'Cada 3 meses'], [6, 'Cada 6 meses'], [12, 'Una vez por año']]
      .map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === valor ? ' selected' : '') + '>' + o[1] + '</option>'; })
      .join('');
  }

  // Campos comunes de alta y edición de un pago fijo.
  function camposRecurrente(r, conMontoYDesde) {
    var gastos = S.estado.categorias.filter(function (c) { return c.tipo === 'gasto'; });
    var mesActual = L.hoyISO().slice(0, 7);
    return '<label class="campo">Nombre<input type="text" name="nombre" maxlength="40" value="' + esc(r ? r.nombre : '') + '" placeholder="Ej.: Alquiler, cuota del préstamo"></label>' +
      (conMontoYDesde ? '<label class="campo">Monto (₲)<input type="text" name="monto" class="dinero" inputmode="numeric"></label>' : '') +
      '<label class="campo">Categoría<select name="categoriaId">' + opciones(gastos, r ? r.categoriaId : '', 'Elegí una categoría') + '</select></label>' +
      '<label class="campo">Cuenta<select name="cuentaId">' + opciones(S.estado.cuentas, r ? r.cuentaId : '', 'Elegí una cuenta') + '</select></label>' +
      '<label class="campo">Día de vencimiento (1 a 31)<input type="number" name="dia" min="1" max="31" inputmode="numeric" value="' + (r ? r.diaVencimiento : '') + '"></label>' +
      '<label class="campo">Frecuencia<select name="cada">' + opcionesCada(r ? r.cadaMeses : 1) + '</select></label>' +
      (conMontoYDesde ? '<label class="campo">Desde el mes<input type="month" name="desde" value="' + mesActual + '"></label>' : '');
  }

  function textoExcepcion(e) {
    if (e.tipo === 'omitir') return 'no se paga';
    if (e.tipo === 'monto') return 'monto ' + fmt(e.valor);
    return 'vence el ' + A.fechaCorta(e.valor);
  }

  function vistaPagosFijos() {
    var mesActual = L.hoyISO().slice(0, 7);
    var lista = (S.estado.recurrentes || []).map(function (r) {
      var activo = !r.hasta || r.hasta >= mesActual;
      var conPagos = S.estado.movimientos.some(function (m) { return m.recurrenciaId === r.id; });
      var frecuencia = r.cadaMeses === 1 ? 'todos los meses' : (r.cadaMeses === 12 ? 'una vez por año' : 'cada ' + r.cadaMeses + ' meses');
      var accion = S.recAccion && S.recAccion.id === r.id ? S.recAccion.que : null;
      var form = '';
      if (accion === 'editar') {
        form = '<form class="formulario" data-form="rec-editar" data-id="' + r.id + '">' + camposRecurrente(r, false) +
          '<button class="principal" type="submit">Guardar cambios</button></form>';
      } else if (accion === 'importe') {
        form = '<form class="formulario" data-form="rec-importe" data-id="' + r.id + '">' +
          '<label class="campo">Nuevo monto (₲)<input type="text" name="monto" class="dinero" inputmode="numeric"></label>' +
          '<label class="campo">Desde el mes<input type="month" name="desde" value="' + (mesActual > r.desde ? mesActual : r.desde) + '"></label>' +
          '<p class="ayuda">Los meses anteriores conservan el monto que tenían.</p>' +
          '<button class="principal" type="submit">Cambiar importe</button></form>';
      } else if (accion === 'finalizar') {
        form = '<form class="formulario" data-form="rec-finalizar" data-id="' + r.id + '">' +
          '<label class="campo">Último mes que se paga<input type="month" name="hasta" value="' + (mesActual > r.desde ? mesActual : r.desde) + '"></label>' +
          '<p class="ayuda">No se borra nada: los pagos hechos quedan guardados.</p>' +
          '<button class="principal" type="submit">Finalizar</button></form>';
      }
      var excepciones = (r.excepciones || []).slice().sort(function (a, b) { return a.mes < b.mes ? -1 : 1; }).map(function (e) {
        return '<div class="sub">' + esc(A.mesCorto(e.mes)) + ': ' + textoExcepcion(e) +
          ' <button class="mini" type="button" data-accion="quitar-excepcion" data-id="' + r.id + '" data-mes="' + e.mes + '" data-que="' + e.tipo + '">Quitar</button></div>';
      }).join('');
      return '<li class="fila-cuenta">' +
        '<div class="izq">' +
          '<div class="titulo">' + esc(r.nombre) + (activo ? '' : ' <span class="chip">finalizado</span>') + '</div>' +
          '<div class="sub">' + fmt(L.importeDelMes(r, mesActual)) + ' · día ' + r.diaVencimiento + ' · ' + frecuencia + '</div>' +
          '<div class="sub">' + esc(A.nombreCategoria(r.categoriaId)) + ' · ' + esc(A.nombreCuenta(r.cuentaId)) + ' · desde ' + esc(A.mesCorto(r.desde)) +
            (r.hasta ? ' hasta ' + esc(A.mesCorto(r.hasta)) : '') + '</div>' +
          excepciones +
          '<div class="acciones inicio">' +
            '<button class="mini" type="button" data-accion="rec-accion" data-id="' + r.id + '" data-que="editar">Editar</button>' +
            '<button class="mini" type="button" data-accion="rec-accion" data-id="' + r.id + '" data-que="importe">Cambiar importe</button>' +
            (activo ? '<button class="mini" type="button" data-accion="rec-accion" data-id="' + r.id + '" data-que="finalizar">Finalizar</button>' : '') +
            (conPagos ? '' : '<button class="mini peligro" type="button" data-accion="rec-borrar" data-id="' + r.id + '">Borrar</button>') +
          '</div>' +
          form +
        '</div>' +
      '</li>';
    }).join('');
    return '<h2>Pagos fijos</h2>' +
      '<p class="ayuda">Alquiler, cuotas, servicios: se cargan una vez y aparecen solos cada mes en Próximos pagos y en el calendario.</p>' +
      (lista ? '<ul class="lista">' + lista + '</ul>' : '<p class="vacio">Todavía no hay pagos fijos.</p>') +
      '<h2>Nuevo pago fijo</h2>' +
      '<form class="formulario" data-form="rec-nuevo" autocomplete="off">' + camposRecurrente(null, true) +
        '<button class="principal" type="submit">Agregar pago fijo</button>' +
      '</form>';
  }

  // ---------- Feriados ----------

  function vistaFeriados() {
    var anio = S.anioFeriados;
    var filas = L.feriadosNacionales(anio, S.estado.feriadosAjustes).map(function (f) {
      var detalle = [];
      if (f.movil) detalle.push('móvil');
      if (f.origen === 'ajuste') detalle.push(f.movil ? 'movido' : 'agregado');
      var acciones = '';
      if (f.movil) {
        acciones = '<form class="inline" data-form="feriado-mover" data-nombre="' + esc(f.nombre) + '">' +
          '<input type="date" name="nueva" value="' + esc(f.fecha) + '" required>' +
          '<button class="mini" type="submit">Mover</button>' +
          (f.origen === 'ajuste'
            ? '<button class="mini" type="button" data-accion="feriado-restaurar" data-nombre="' + esc(f.nombre) + '">Fecha original</button>'
            : '') +
        '</form>';
      } else if (f.origen === 'ajuste') {
        acciones = '<div class="acciones"><button class="mini peligro" data-accion="feriado-quitar" data-fecha="' +
          esc(f.fecha) + '" data-nombre="' + esc(f.nombre) + '">Quitar</button></div>';
      }
      return '<li class="fila-cuenta">' +
        '<div class="izq">' +
          '<div class="titulo">' + esc(A.fechaCorta(f.fecha)) + ' · ' + esc(f.nombre) + '</div>' +
          '<div class="sub">' + esc(detalle.length ? detalle.join(' · ') : 'fijo por ley') + '</div>' +
          acciones +
        '</div>' +
      '</li>';
    }).join('');

    return '<h2>Feriados del año</h2>' +
      '<section class="tarjeta">' +
        '<div class="cal-cab">' +
          '<button class="mini" data-accion="feriados-prev" aria-label="Año anterior">‹</button>' +
          '<b>' + anio + '</b>' +
          '<button class="mini" data-accion="feriados-next" aria-label="Año siguiente">›</button>' +
        '</div>' +
        '<p class="ayuda">Los feriados “móvil” el Poder Ejecutivo los puede pasar a otra fecha por decreto. Acá los podés mover, o agregar un feriado extra.</p>' +
        '<ul class="lista">' + filas + '</ul>' +
      '</section>' +
      '<h2>Agregar feriado</h2>' +
      '<form class="formulario" data-form="feriado-agregar">' +
        '<label class="campo">Fecha<input type="date" name="fecha" required></label>' +
        '<label class="campo">Nombre<input type="text" name="nombre" maxlength="40" required></label>' +
        '<button class="principal" type="submit">Agregar feriado</button>' +
      '</form>';
  }

  // ---------- Pantalla ----------

  function vistaAjustes() {
    var copia = A.ultimaCopiaDanada();
    var secciones = [
      { tipo: 'ingreso', titulo: 'Categorías de ingresos' },
      { tipo: 'gasto', titulo: 'Categorías de gastos' }
    ];

    var categorias = secciones.map(function (s) {
      var filas = S.estado.categorias
        .filter(function (c) { return c.tipo === s.tipo; })
        .map(function (c) {
          var enUso = L.categoriaEnUso(S.estado, c.id);
          var area = c.area === 'proyecta' ? 'PROYECTA' : 'Personal';
          var renombrando = S.renombrando === 'categorias|' + c.id;
          return '<li class="fila-cuenta">' +
            '<div class="izq"><div class="titulo">' + (renombrando ? formRenombrar('categorias', c) : esc(c.nombre)) + '</div>' +
              '<div class="sub">' + area + (enUso ? ' · en uso' : '') + '</div>' +
              (c.tipo === 'gasto' ? presupuestoForm(c) : '') +
              (renombrando ? '' : '<div class="acciones inicio">' + botonRenombrar('categorias', c) +
                (enUso ? '' : '<button class="mini peligro" data-accion="borrar-categoria" data-id="' + c.id + '">Eliminar</button>') +
              '</div>') + '</div>' +
          '</li>';
        }).join('');
      return '<h2>' + s.titulo + '</h2><ul class="lista">' + filas + '</ul>';
    }).join('');

    return vistaPagosFijos() +
      categorias +

      '<h2>Nueva categoría</h2>' +
      '<form class="formulario" data-form="categoria">' +
        '<label class="campo">Nombre<input type="text" name="nombre" maxlength="40" required></label>' +
        '<label class="campo">Tipo<select name="tipo">' +
          '<option value="gasto">Gasto</option><option value="ingreso">Ingreso</option>' +
        '</select></label>' +
        '<label class="campo">Área<select name="area">' +
          '<option value="personal">Personal</option><option value="proyecta">PROYECTA</option>' +
        '</select></label>' +
        '<button class="principal" type="submit">Agregar categoría</button>' +
      '</form>' +

      vistaFeriados() +

      '<h2>Respaldo</h2>' +
      formularioAbrirCifrado() +
      '<section class="tarjeta">' +
        '<p class="ayuda">Los datos se guardan en este dispositivo. Hacé un respaldo cada semana y guardalo en OneDrive.</p>' +
        '<p class="ayuda">' + (S.prefs.ultimoRespaldo
          ? 'Último respaldo en este dispositivo: ' + esc(A.fechaLarga(S.prefs.ultimoRespaldo)) + '.'
          : 'Todavía no descargaste ningún respaldo en este dispositivo.') + '</p>' +
        textoPersistente() +
        (copia ? '<p class="ayuda">Hay una copia de datos que no se pudieron leer.</p>' +
          '<button class="secundario" data-accion="descargar-danada">Descargar copia dañada</button>' : '') +
        '<button class="secundario" data-accion="exportar-json">Descargar respaldo (.json)</button>' +
        '<button class="secundario" data-accion="exportar-csv">Exportar movimientos a Excel (.csv)</button>' +
        '<label class="secundario boton-archivo">Importar respaldo (común o cifrado)' +
          '<input type="file" id="archivo" accept=".json,application/json">' +
        '</label>' +
      '</section>' +

      '<h2>Respaldo cifrado</h2>' +
      '<form class="formulario" data-form="respaldo-cifrado" autocomplete="off">' +
        '<p class="ayuda">El respaldo queda protegido con una contraseña: sin ella nadie puede leerlo. ' +
          '<b>Si olvidás la contraseña, el respaldo no se puede abrir de ninguna forma.</b> ' +
          'Mínimo ' + window.Cifrado.CLAVE_MINIMA + ' caracteres.</p>' +
        '<label class="campo">Contraseña<input type="password" name="clave" autocomplete="new-password"></label>' +
        '<label class="campo">Repetí la contraseña<input type="password" name="repetida" autocomplete="new-password"></label>' +
        '<button class="principal" type="submit">Descargar respaldo cifrado</button>' +
      '</form>' +

      '<h2>Vencimientos al calendario</h2>' +
      '<section class="tarjeta">' +
        '<p class="ayuda">En Inicio, “Agregar vencimientos al calendario” descarga un archivo .ics con los pagos pendientes de los próximos 60 días, con aviso el día anterior a las 9:00.</p>' +
        '<p class="ayuda"><b>En Android:</b> tocá la notificación de la descarga (o abrí la app Archivos › Descargas) y tocá el archivo <i>vencimientos-….ics</i>. ' +
          'Si te ofrece <b>Google Calendar</b> (o el calendario de tu celular), elegilo, revisá la cuenta y confirmá.</p>' +
        '<p class="ayuda"><b>Si el celular no lo abre:</b> en el navegador entrá a calendar.google.com (en la computadora, o en el celular con “Versión para computadoras”), ' +
          'Configuración › Importar y exportar › Seleccionar archivo › Importar. Los eventos llegan solos a la app del celular.</p>' +
        '<p class="ayuda">Cada pago tiene un identificador fijo: si volvés a importar el archivo, no se duplica.</p>' +
        '<p class="ayuda">Ojo: al importarlo en Google Calendar, los montos quedan guardados en tu cuenta de Google.</p>' +
      '</section>' +

      '<h2>Borrar</h2>' +
      '<section class="tarjeta">' +
        '<button class="peligro-total" data-accion="reiniciar">Borrar todos los datos</button>' +
      '</section>';
  }

  // Si se eligió un respaldo cifrado para importar, se pide la contraseña.
  function formularioAbrirCifrado() {
    var p = S.importacionCifrada;
    if (!p) return '';
    return '<form class="formulario tarjeta alerta" data-form="abrir-cifrado" autocomplete="off">' +
      '<p><b>El respaldo «' + esc(p.nombre) + '» está cifrado.</b> Escribí su contraseña para importarlo.</p>' +
      '<label class="campo">Contraseña del respaldo<input type="password" name="clave" autocomplete="current-password"></label>' +
      '<button class="principal" type="submit">Abrir e importar</button>' +
      '<button class="secundario" type="button" data-accion="cancelar-importacion">Cancelar</button>' +
    '</form>';
  }

  function textoPersistente() {
    if (S.persistente === true) {
      return '<p class="ayuda">El navegador protege estos datos: no los borra aunque le falte espacio.</p>';
    }
    if (S.persistente === false) {
      return '<p class="ayuda">El navegador no aseguró que vaya a conservar estos datos si le falta espacio. ' +
        'Instalar la app en la pantalla de inicio suele ayudar. Igual, hacé respaldos seguido.</p>';
    }
    return '';
  }

  A.vistaAjustes = vistaAjustes;
  A.vistaFeriados = vistaFeriados;
  A.presupuestoForm = presupuestoForm;
  A.formRenombrar = formRenombrar;
  A.botonRenombrar = botonRenombrar;
})();
