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
      '<section class="tarjeta">' +
        '<p class="ayuda">Los datos se guardan en este dispositivo. Hacé un respaldo cada semana y guardalo en OneDrive.</p>' +
        (copia ? '<p class="ayuda">Hay una copia de datos que no se pudieron leer.</p>' +
          '<button class="secundario" data-accion="descargar-danada">Descargar copia dañada</button>' : '') +
        '<button class="secundario" data-accion="exportar-json">Descargar respaldo (.json)</button>' +
        '<button class="secundario" data-accion="exportar-csv">Exportar movimientos a Excel (.csv)</button>' +
        '<label class="secundario boton-archivo">Importar respaldo' +
          '<input type="file" id="archivo" accept=".json,application/json">' +
        '</label>' +
        '<button class="peligro-total" data-accion="reiniciar">Borrar todos los datos</button>' +
      '</section>';
  }

  A.vistaAjustes = vistaAjustes;
  A.vistaFeriados = vistaFeriados;
  A.presupuestoForm = presupuestoForm;
})();
