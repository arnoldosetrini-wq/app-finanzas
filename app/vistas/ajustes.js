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
        (c.presupuesto ? L.formatearNumero(c.presupuesto) : '') + '">' +
      '<button class="mini" type="submit">OK</button>' +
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
          return '<li class="fila-cuenta">' +
            '<div class="izq"><div class="titulo">' + esc(c.nombre) + '</div>' +
              '<div class="sub">' + area + (enUso ? ' · en uso' : '') + '</div>' +
              (c.tipo === 'gasto' ? presupuestoForm(c) : '') + '</div>' +
            '<div class="derecha">' +
              (enUso ? '' : '<button class="mini peligro" data-accion="borrar-categoria" data-id="' + c.id + '">Eliminar</button>') +
            '</div>' +
          '</li>';
        }).join('');
      return '<h2>' + s.titulo + '</h2><ul class="lista">' + filas + '</ul>';
    }).join('');

    return categorias +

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
})();
