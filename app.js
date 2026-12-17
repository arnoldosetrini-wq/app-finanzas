(function () {
  'use strict';

  var L = window.Logica;
  var CLAVE = 'finanzas-personal-v1';
  var PREFIJO_DANADO = CLAVE + '-danado-';
  // Preferencias de la pantalla (ocultar montos, última cuenta). No van en los respaldos.
  var CLAVE_PREFS = 'finanzas-personal-prefs';
  var PASO_LISTA = 100;

  var vista = 'inicio';
  var filtroMov = 'todos';
  var busqueda = '';
  var mesFiltro = '';
  var limiteMov = PASO_LISTA;
  var areaResumen = 'todo';
  var aviso = null;
  var deshacer = null;                 // último borrado, para poder volver atrás (6 segundos)
  var enfocarMonto = false;
  var editandoId = null;
  var vistaMovs = 'lista';
  var hoyInicial = L.hoyISO();
  var ultimoHoy = hoyInicial;          // para notar si cambió el día con la app abierta
  var calAnio = Number(hoyInicial.slice(0, 4));
  var calMes = Number(hoyInicial.slice(5, 7));
  var diaSel = hoyInicial;
  var anioFeriados = Number(hoyInicial.slice(0, 4));
  var ultimoGuardado = null;           // texto del último estado que sí se grabó
  var copiaDanadaFallo = false;        // true si lo guardado está dañado y no se pudo copiar
  var estado = cargarEstado();
  var prefs = cargarPrefs();
  var borrador = borradorNuevo();

  // ---------- Preferencias ----------

  function cargarPrefs() {
    var p = null;
    try { p = JSON.parse(localStorage.getItem(CLAVE_PREFS)); } catch (e) { p = null; }
    if (!p || typeof p !== 'object') p = {};
    p.ultimaCuenta = p.ultimaCuenta && typeof p.ultimaCuenta === 'object' ? p.ultimaCuenta : {};
    p.ocultarMontos = p.ocultarMontos === true;
    return p;
  }

  function guardarPrefs() {
    try { localStorage.setItem(CLAVE_PREFS, JSON.stringify(prefs)); } catch (e) { /* solo preferencias */ }
  }

  // ---------- Almacenamiento ----------

  function esEstadoLegible(datos) {
    return !!datos && Array.isArray(datos.cuentas) && Array.isArray(datos.categorias) && Array.isArray(datos.movimientos);
  }

  // Copia lo dañado tal cual en otra clave, con la fecha de hoy. No pisa copias anteriores.
  function guardarCopiaDanada(raw) {
    var fecha = L.hoyISO();
    for (var n = 1; n <= 99; n++) {
      var clave = PREFIJO_DANADO + fecha + (n > 1 ? '-' + n : '');
      try {
        var existente = localStorage.getItem(clave);
        if (existente === raw) return true;
        if (existente === null) {
          localStorage.setItem(clave, raw);
          return true;
        }
      } catch (e) {
        return false;
      }
    }
    return false;
  }

  // La copia dañada más reciente, o null si no hay ninguna.
  function ultimaCopiaDanada() {
    var claves = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(PREFIJO_DANADO) === 0) claves.push(k);
      }
    } catch (e) {
      return null;
    }
    if (!claves.length) return null;
    claves.sort();
    var clave = claves[claves.length - 1];
    return { clave: clave, texto: localStorage.getItem(clave) || '' };
  }

  function cargarEstado() {
    var raw = null;
    try {
      raw = localStorage.getItem(CLAVE);
    } catch (e) {
      console.error('No se pudo leer el almacenamiento:', e);
    }
    if (raw !== null) {
      var datos = null;
      try { datos = JSON.parse(raw); } catch (e) { datos = null; }
      if (esEstadoLegible(datos)) {
        ultimoGuardado = raw;
        return L.completarEstado(datos);
      }
      // Lo guardado no se puede leer: se copia tal cual antes de tocar nada más.
      copiaDanadaFallo = !guardarCopiaDanada(raw);
      aviso = {
        tipo: 'error',
        texto: 'No se pudieron leer los datos guardados. ' + (copiaDanadaFallo
          ? 'Tampoco se pudo guardar una copia, así que no se guarda nada hasta liberar espacio del navegador.'
          : 'Se guardó una copia (en Ajustes, “Descargar copia dañada”). Conviene importar el último respaldo.')
      };
      return L.nuevoEstado();
    }
    var nuevo = L.nuevoEstado();
    try {
      var texto = JSON.stringify(nuevo);
      localStorage.setItem(CLAVE, texto);
      ultimoGuardado = texto;
    } catch (e) { /* sin almacenamiento: se trabaja en memoria */ }
    return nuevo;
  }

  // Primero arma el texto y recién después lo graba. Si la grabación falla, vuelve al último estado guardado.
  function guardar() {
    if (copiaDanadaFallo) {
      aviso = { tipo: 'error', texto: 'No se guardó nada: primero hay que liberar espacio del navegador y recargar la app.' };
      return false;
    }
    var texto;
    try {
      texto = JSON.stringify(estado);
    } catch (e) {
      aviso = { tipo: 'error', texto: 'No se pudo preparar el guardado (' + e.message + ').' };
      return false;
    }
    try {
      localStorage.setItem(CLAVE, texto);
      ultimoGuardado = texto;
      return true;
    } catch (e) {
      if (ultimoGuardado !== null) estado = JSON.parse(ultimoGuardado);
      aviso = { tipo: 'error', texto: 'No se pudo guardar en este dispositivo, así que se deshizo el cambio (' + e.message + ').' };
      return false;
    }
  }

  // ---------- Utilidades ----------

  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Con "ocultar montos" activo, los montos se muestran como ₲ •••••.
  function fmt(n) {
    return prefs.ocultarMontos ? '₲ •••••' : L.formatearMonto(n);
  }

  // Monto con signo (+ o −). Un cero no lleva signo.
  function signado(n, signo) {
    return (n ? signo : '') + fmt(n);
  }

  function signadoNeto(n) {
    return n > 0 ? '+' + fmt(n) : (n < 0 ? '−' + fmt(-n) : fmt(0));
  }

  function buscar(lista, id) {
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].id === id) return lista[i];
    }
    return null;
  }

  function indiceDe(lista, id) {
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].id === id) return i;
    }
    return -1;
  }

  function nombreCuenta(id) {
    var c = buscar(estado.cuentas, id);
    return c ? c.nombre : '—';
  }

  function nombreCategoria(id) {
    var c = buscar(estado.categorias, id);
    return c ? c.nombre : 'Sin categoría';
  }

  // Cuenta que se propone por defecto para un tipo, según la última usada.
  function cuentaPreferida(tipo) {
    var id = prefs.ultimaCuenta[tipo];
    return buscar(estado.cuentas, id) ? id : '';
  }

  function partes(iso) { return iso.split('-').map(Number); }

  // Días de diferencia entre dos fechas AAAA-MM-DD (desde − hasta).
  function diasEntre(desde, hasta) {
    var a = partes(desde);
    var b = partes(hasta);
    return Math.round((new Date(a[0], a[1] - 1, a[2]) - new Date(b[0], b[1] - 1, b[2])) / 86400000);
  }

  function fechaLarga(iso) {
    var p = partes(iso);
    return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString('es-PY', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  function fechaCorta(iso) {
    var p = partes(iso);
    return p[2] + '/' + p[1];
  }

  function textoPlazo(fecha, hoy) {
    var d = diasEntre(fecha, hoy);
    if (d < 0) return '<span class="rojo">vencido hace ' + (-d) + (d === -1 ? ' día' : ' días') + '</span>';
    if (d === 0) return 'vence hoy';
    return 'vence en ' + d + (d === 1 ? ' día' : ' días');
  }

  function etiquetaTipo(t) {
    if (t === 'gasto') return 'Gasto';
    if (t === 'ingreso') return 'Ingreso';
    return 'Transferencia';
  }

  function avisarError(texto) {
    aviso = { tipo: 'error', texto: texto };
    render();
  }

  function descargar(nombre, texto, tipo) {
    var blob = new Blob([texto], { type: tipo });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1000);
  }

  // Si cambió el día con la app abierta (por ejemplo, al volver al celular), se pone "hoy" al día.
  function sincronizarDia() {
    var hoy = L.hoyISO();
    if (hoy === ultimoHoy) return;
    if (!editandoId && !borrador.fechaTocada) borrador.fecha = hoy;
    if (mesISO(calAnio, calMes) === ultimoHoy.slice(0, 7)) {
      calAnio = Number(hoy.slice(0, 4));
      calMes = Number(hoy.slice(5, 7));
    }
    if (diaSel === ultimoHoy) diaSel = hoy;
    ultimoHoy = hoy;
  }

  // ---------- Pantallas ----------

  function render() {
    sincronizarDia();
    document.querySelectorAll('nav.tabs [data-tab]').forEach(function (b) {
      b.classList.toggle('activo', b.getAttribute('data-tab') === vista);
    });
    actualizarBotonOjo();
    var vistas = {
      inicio: vistaInicio,
      movimientos: vistaMovimientos,
      cargar: vistaCargar,
      cuentas: vistaCuentas,
      ajustes: vistaAjustes
    };
    var contenido = vistas[vista]();
    var msg = '';
    if (aviso) {
      msg = '<div class="aviso ' + aviso.tipo + '" role="status">' + esc(aviso.texto) + '</div>';
      aviso = null;
    }
    if (deshacer) {
      msg += '<div class="aviso ok deshacer" role="status"><span>' + esc(deshacer.texto) + '</span>' +
        '<button class="mini" type="button" data-accion="deshacer">Deshacer</button></div>';
    }
    document.getElementById('contenido').innerHTML = msg + contenido;
    if (enfocarMonto) {
      enfocarMonto = false;
      var campo = document.querySelector('#form-mov [name="monto"]');
      if (campo) campo.focus();
    }
  }

  function actualizarBotonOjo() {
    var b = document.getElementById('btn-ojo');
    if (!b) return;
    b.classList.toggle('activo', prefs.ocultarMontos);
    b.setAttribute('aria-pressed', String(prefs.ocultarMontos));
    b.setAttribute('aria-label', prefs.ocultarMontos ? 'Mostrar montos' : 'Ocultar montos');
  }

  function filaPago(m, hoy) {
    return '<li class="fila-mov pend">' +
      '<div class="izq">' +
        '<div class="titulo">' + esc(nombreCategoria(m.categoriaId)) + '</div>' +
        '<div class="sub">' + fechaCorta(m.fecha) + ' · ' + esc(nombreCuenta(m.cuentaId)) + ' · ' + textoPlazo(m.fecha, hoy) + '</div>' +
      '</div>' +
      '<div class="derecha">' +
        '<b class="gasto">' + signado(m.monto, '−') + '</b>' +
        '<div class="acciones"><button class="mini" data-accion="marcar" data-id="' + m.id + '">Pagado</button></div>' +
      '</div>' +
    '</li>';
  }

  // Texto "↑ 12 % vs. noviembre" con la variación del mes frente al anterior.
  function variacionTexto(actual, anterior, nombreAnterior) {
    var v = L.variacionPorcentual(actual, anterior);
    if (v === null) return '';
    var flecha = v > 0 ? '↑' : (v < 0 ? '↓' : '=');
    return '<span class="variacion">' + flecha + ' ' + Math.abs(v) + ' % vs. ' + esc(nombreAnterior) + '</span>';
  }

  function barrasCategorias(mes) {
    if (!mes.gastosCategorias.length) {
      return '<p class="ayuda">No hay gastos este mes en esta área.</p>';
    }
    return mes.gastosCategorias.map(function (c) {
      var pct = mes.gastos ? Math.round((c.monto / mes.gastos) * 100) : 0;
      return '<div class="cat-fila">' +
        '<div class="cat-cab"><span>' + esc(c.nombre) + '</span><b>' + fmt(c.monto) + ' · ' + pct + ' %</b></div>' +
        '<div class="cat-barra" aria-hidden="true"><div style="width:' + pct + '%"></div></div>' +
      '</div>';
    }).join('');
  }

  function botonArea(valor, texto) {
    return '<button type="button" data-area="' + valor + '" class="' + (areaResumen === valor ? 'activo' : '') + '">' + texto + '</button>';
  }

  function vistaInicio() {
    var hoy = L.hoyISO();
    var mesActual = hoy.slice(0, 7);
    var dis = L.resumenDisponible(estado, hoy);
    var pe = L.resumenPendientes(estado, hoy, 30);
    var cu = L.resumenCuentas(estado);
    var area = areaResumen === 'todo' ? null : areaResumen;
    var mes = L.resumenMes(estado, mesActual, area);
    var mesPrev = L.resumenMes(estado, L.mesAnterior(mesActual), area);
    var nombreAnterior = nombreSoloMes(Number(mesPrev.mes.slice(5, 7)));
    var proximos = pe.vencidos.concat(pe.proximos).slice(0, 6);
    var negativo = dis.podesGastar < 0;

    var primerPaso = '';
    var sinMovimientos = estado.movimientos.length === 0;
    var saldosEnCero = estado.cuentas.every(function (c) { return !c.saldoInicial; });
    if (sinMovimientos && saldosEnCero) {
      primerPaso = '<div class="tarjeta"><b>Primer paso:</b> en <b>Cuentas</b> poné el saldo actual de cada banco. ' +
        'Después cargá tus gastos e ingresos con <b>+ Cargar</b>.</div>';
    }

    var top = mes.gastosCategorias.length ? barrasCategorias(mes) : '';

    var cuentas = cu.cuentas.map(function (c) {
      return '<div class="fila"><span>' + esc(c.nombre) + (c.ahorro ? ' <span class="chip">ahorro</span>' : '') + '</span><b>' + fmt(c.saldo) + '</b></div>';
    }).join('');

    return primerPaso +
      '<section class="tarjeta destacada' + (negativo ? ' negativo' : '') + '">' +
        '<div class="etiqueta">Podés gastar</div>' +
        '<div class="grande">' + fmt(dis.podesGastar) + '</div>' +
        '<div class="sub">Disponible ' + fmt(dis.disponible) + ' − pagos pendientes ' + fmt(dis.pendiente) + '</div>' +
        (negativo ? '<div class="sub"><b>Te faltan ' + fmt(-dis.podesGastar) + ' para cubrir lo pendiente.</b></div>' : '') +
      '</section>' +
      '<div class="cuadricula3">' +
        '<div class="tarjeta' + (pe.vencidos.length ? ' alerta' : '') + '">' +
          '<div class="etiqueta">Vencidos</div>' +
          '<div class="mediano gasto">' + signado(pe.totalVencidos, '−') + '</div>' +
          '<div class="sub">' + pe.vencidos.length + ' pago(s)</div>' +
        '</div>' +
        '<div class="tarjeta">' +
          '<div class="etiqueta">Próx. 30 días</div>' +
          '<div class="mediano">' + signado(pe.totalProximos, '−') + '</div>' +
          '<div class="sub">' + pe.proximos.length + ' pago(s)</div>' +
        '</div>' +
        '<div class="tarjeta">' +
          '<div class="etiqueta">Por cobrar</div>' +
          '<div class="mediano ingreso">' + signado(pe.totalCobros, '+') + '</div>' +
          '<div class="sub">' + pe.cobros.length + ' cobro(s), aparte</div>' +
        '</div>' +
      '</div>' +

      '<h2>Próximos pagos</h2>' +
      (proximos.length
        ? '<ul class="lista">' + proximos.map(function (m) { return filaPago(m, hoy); }).join('') + '</ul>'
        : '<p class="vacio">No tenés pagos pendientes. ✔</p>') +

      '<h2>Este mes · ' + esc(nombreMes(Number(mesActual.slice(0, 4)), Number(mesActual.slice(5, 7)))) + '</h2>' +
      '<div class="segmento" role="group" aria-label="Ver el resumen de">' +
        botonArea('personal', 'Personal') + botonArea('proyecta', 'PROYECTA') + botonArea('todo', 'Todo') +
      '</div>' +
      '<section class="tarjeta">' +
        '<div class="fila"><span>Ingresos</span><span class="derecha"><b class="ingreso">' + signado(mes.ingresos, '+') + '</b>' +
          variacionTexto(mes.ingresos, mesPrev.ingresos, nombreAnterior) + '</span></div>' +
        '<div class="fila"><span>Gastos</span><span class="derecha"><b class="gasto">' + signado(mes.gastos, '−') + '</b>' +
          variacionTexto(mes.gastos, mesPrev.gastos, nombreAnterior) + '</span></div>' +
        '<div class="fila"><span>Resultado</span><span class="derecha"><b>' + signadoNeto(mes.neto) + '</b>' +
          variacionTexto(mes.neto, mesPrev.neto, nombreAnterior) + '</span></div>' +
        (top ? '<div class="sub" style="margin-top:14px">Gastos por categoría</div>' + top : '') +
      '</section>' +

      '<h2>Presupuesto del mes</h2>' +
      vistaPresupuestos(mesActual) +

      '<h2>Cuentas</h2>' +
      '<section class="tarjeta">' +
        '<div class="fila"><span>Total en cuentas</span><b>' + fmt(cu.total) + '</b></div>' +
        '<div class="fila"><span>Ahorro (no cuenta como disponible)</span><b>' + fmt(cu.ahorro) + '</b></div>' +
        (cuentas || '<p class="vacio">Todavía no hay cuentas.</p>') +
      '</section>';
  }

  function filaMovimiento(m) {
    var esTransferencia = m.tipo === 'transferencia';
    var titulo = esTransferencia ? 'Transferencia' : nombreCategoria(m.categoriaId);
    var cuentas = esTransferencia
      ? esc(nombreCuenta(m.cuentaId)) + ' → ' + esc(nombreCuenta(m.cuentaDestinoId))
      : esc(nombreCuenta(m.cuentaId));
    var signo = m.tipo === 'ingreso' ? '+' : (m.tipo === 'gasto' ? '−' : '');
    var clase = m.tipo === 'ingreso' ? 'ingreso' : (m.tipo === 'gasto' ? 'gasto' : '');
    var pendiente = m.estado === 'pendiente';
    var etiquetaAccion = m.tipo === 'ingreso' ? 'Cobrado' : 'Pagado';

    return '<li class="' + (pendiente ? 'pend' : '') + '">' +
      '<div class="fila-mov">' +
        '<div class="izq">' +
          '<div class="titulo">' + esc(titulo) + (pendiente ? ' <span class="chip">pendiente</span>' : '') + '</div>' +
          '<div class="sub">' + cuentas + (m.nota ? ' · ' + esc(m.nota) : '') + '</div>' +
        '</div>' +
        '<div class="derecha">' +
          '<b class="' + clase + '">' + signo + fmt(m.monto) + '</b>' +
        '</div>' +
      '</div>' +
      '<div class="acciones">' +
        (pendiente ? '<button class="mini" data-accion="marcar" data-id="' + m.id + '">' + etiquetaAccion + '</button>' : '') +
        '<button class="mini" data-accion="editar" data-id="' + m.id + '">Editar</button>' +
        '<button class="mini peligro" data-accion="borrar-mov" data-id="' + m.id + '">Borrar</button>' +
      '</div>' +
    '</li>';
  }

  function vistaMovimientos() {
    var selector = '<div class="segmento">' +
      '<button data-vista="lista" class="' + (vistaMovs === 'lista' ? 'activo' : '') + '">Lista</button>' +
      '<button data-vista="calendario" class="' + (vistaMovs === 'calendario' ? 'activo' : '') + '">Calendario</button>' +
    '</div>';
    return selector + (vistaMovs === 'calendario' ? vistaCalendario() : vistaListaMovimientos());
  }

  function vistaListaMovimientos() {
    var meses = L.mesesConMovimientos(estado);
    var opcionesMes = '<option value="">Todos los meses</option>' + meses.map(function (mm) {
      var p = partes(mm + '-01');
      return '<option value="' + mm + '"' + (mm === mesFiltro ? ' selected' : '') + '>' + esc(nombreMes(p[0], p[1])) + '</option>';
    }).join('');

    return '<div class="segmento">' +
        '<button data-filtro="todos" class="' + (filtroMov === 'todos' ? 'activo' : '') + '">Todos</button>' +
        '<button data-filtro="pendientes" class="' + (filtroMov === 'pendientes' ? 'activo' : '') + '">Pendientes</button>' +
      '</div>' +
      '<label class="campo">Buscar' +
        '<input type="search" name="buscar" value="' + esc(busqueda) + '" placeholder="Nota, categoría o cuenta" autocomplete="off">' +
      '</label>' +
      '<label class="campo">Mes<select name="mes">' + opcionesMes + '</select></label>' +
      '<div id="lista-movimientos">' + htmlListaMovimientos() + '</div>';
  }

  // Solo la lista (sin los filtros), para actualizarla sin perder el foco del buscador.
  function htmlListaMovimientos() {
    var filtrados = L.buscarMovimientos(estado, {
      texto: busqueda,
      mes: mesFiltro,
      soloPendientes: filtroMov === 'pendientes'
    });
    if (!filtrados.length) {
      var filtrando = busqueda || mesFiltro;
      return '<p class="vacio">' + (filtrando
        ? 'No hay movimientos que coincidan con la búsqueda.'
        : (filtroMov === 'pendientes'
          ? 'No hay pendientes. ✔'
          : 'Todavía no hay movimientos. Tocá “+ Cargar” para agregar el primero.')) + '</p>';
    }

    var visibles = filtrados.slice(0, limiteMov);
    var grupos = {};
    var orden = [];
    visibles.forEach(function (m) {
      if (!grupos[m.fecha]) {
        grupos[m.fecha] = [];
        orden.push(m.fecha);
      }
      grupos[m.fecha].push(m);
    });

    var html = '';
    orden.forEach(function (f) {
      html += '<h3 class="fecha"><span>' + esc(fechaLarga(f)) + '</span><b>' +
          signadoNeto(L.netoRealizado(grupos[f])) + '</b></h3>' +
        '<ul class="lista">' + grupos[f].map(filaMovimiento).join('') + '</ul>';
    });
    html += '<p class="ayuda">Mostrando ' + visibles.length + ' de ' + filtrados.length + '.</p>';
    if (filtrados.length > visibles.length) {
      var quedan = filtrados.length - visibles.length;
      html += '<button class="secundario" type="button" data-accion="mas-movimientos">Ver ' +
        Math.min(PASO_LISTA, quedan) + ' más</button>';
    }
    return html;
  }

  function actualizarListaMovimientos() {
    var el = document.getElementById('lista-movimientos');
    if (el) el.innerHTML = htmlListaMovimientos();
  }

  function opcionesCuentas(seleccionada) {
    return estado.cuentas.map(function (c) {
      return '<option value="' + c.id + '"' + (c.id === seleccionada ? ' selected' : '') + '>' + esc(c.nombre) + '</option>';
    }).join('');
  }

  function opcionesCategorias(tipo, seleccionada) {
    return estado.categorias
      .filter(function (c) { return c.tipo === tipo; })
      .map(function (c) {
        return '<option value="' + c.id + '"' + (c.id === seleccionada ? ' selected' : '') + '>' + esc(c.nombre) + '</option>';
      }).join('');
  }

  function vistaCargar() {
    var b = borrador;
    var esTransferencia = b.tipo === 'transferencia';

    if (!estado.cuentas.length) {
      return '<p class="vacio">Primero agregá al menos una cuenta en <b>Cuentas</b>.</p>';
    }

    var destinoSeleccionado = b.cuentaDestinoId;
    if (!destinoSeleccionado) {
      var origen = b.cuentaId || estado.cuentas[0].id;
      var otra = estado.cuentas.find(function (c) { return c.id !== origen; });
      destinoSeleccionado = otra ? otra.id : '';
    }

    var tipos = ['gasto', 'ingreso', 'transferencia'].map(function (t) {
      return '<button type="button" data-tipo="' + t + '" class="' + (b.tipo === t ? 'activo' : '') + '">' + etiquetaTipo(t) + '</button>';
    }).join('');

    var banner = editandoId
      ? '<div class="aviso ok">Editando un movimiento. <button class="mini" type="button" data-accion="cancelar-edicion">Cancelar edición</button></div>'
      : '';

    // Categorías más usadas en los últimos 60 días, para tocar en vez de buscar en la lista.
    var frecuentes = esTransferencia ? [] : L.categoriasFrecuentes(estado, b.tipo, L.hoyISO(), 60, 6);
    var chips = frecuentes.length
      ? '<div class="chips" role="group" aria-label="Categorías usadas recientemente">' + frecuentes.map(function (c) {
          return '<button type="button" data-chip="' + c.id + '" class="' + (c.id === b.categoriaId ? 'activo' : '') + '">' + esc(c.nombre) + '</button>';
        }).join('') + '</div>'
      : '';

    var palabras = prefs.ocultarMontos ? '' : L.montoEnPalabras(L.parseMonto(b.monto));

    return banner + '<form id="form-mov" data-form="movimiento" class="formulario" autocomplete="off">' +
      '<div class="segmento">' + tipos + '</div>' +

      '<label class="campo grande-campo">Monto (₲)' +
        '<input id="monto" name="monto" class="dinero grande-input" inputmode="numeric" value="' + esc(b.monto) + '" required>' +
      '</label>' +
      '<div class="monto-palabras" id="monto-palabras" aria-live="polite">' + esc(palabras) + '</div>' +

      (esTransferencia ? '' :
        chips +
        '<label class="campo">Categoría' +
          '<select name="categoriaId" required>' + opcionesCategorias(b.tipo, b.categoriaId) + '</select>' +
        '</label>') +

      '<label class="campo">' + (esTransferencia ? 'Desde la cuenta' : 'Cuenta') +
        '<select name="cuentaId" required>' + opcionesCuentas(b.cuentaId) + '</select>' +
      '</label>' +

      (esTransferencia ?
        '<label class="campo">Hacia la cuenta' +
          '<select name="cuentaDestinoId" required>' + opcionesCuentas(destinoSeleccionado) + '</select>' +
        '</label>' : '') +

      '<label class="campo">Fecha' +
        '<input type="date" name="fecha" value="' + esc(b.fecha) + '" required>' +
      '</label>' +

      '<div class="segmento">' +
        '<button type="button" data-estado="realizado" class="' + (b.estado === 'realizado' ? 'activo' : '') + '">Realizado</button>' +
        '<button type="button" data-estado="pendiente" class="' + (b.estado === 'pendiente' ? 'activo' : '') + '">Pendiente</button>' +
      '</div>' +

      '<label class="campo">Nota (opcional)' +
        '<input type="text" name="nota" maxlength="200" value="' + esc(b.nota) + '">' +
      '</label>' +
    '</form>' +
    '<div class="barra-guardar">' +
      '<button class="principal" type="submit" form="form-mov">' + (editandoId ? 'Guardar cambios' : 'Guardar') + '</button>' +
    '</div>';
  }

  function vistaCuentas() {
    var r = L.resumenCuentas(estado);

    var filas = estado.cuentas.map(function (c) {
      var saldoActual = buscar(r.cuentas, c.id).saldo;
      var enUso = L.cuentaEnUso(estado, c.id);
      return '<li class="fila-cuenta">' +
        '<div class="izq">' +
          '<div class="titulo">' + esc(c.nombre) + (c.ahorro ? ' <span class="chip">ahorro</span>' : '') + '</div>' +
          '<div class="sub">Saldo actual ' + fmt(saldoActual) + '</div>' +
          '<form class="inline" data-form="saldo" data-id="' + c.id + '">' +
            '<span class="sub">Saldo inicial</span>' +
            '<input class="dinero chico" name="saldo" inputmode="numeric" value="' + L.formatearNumero(c.saldoInicial) + '">' +
            '<button class="mini" type="submit">OK</button>' +
          '</form>' +
        '</div>' +
        '<div class="derecha">' +
          (enUso ? '' : '<button class="mini peligro" data-accion="borrar-cuenta" data-id="' + c.id + '">Eliminar</button>') +
        '</div>' +
      '</li>';
    }).join('');

    return '<p class="ayuda">El saldo inicial es lo que tenías en cada cuenta al empezar a usar la app. ' +
      'Después el saldo se calcula solo con tus movimientos realizados.</p>' +
      '<ul class="lista">' + (filas || '') + '</ul>' +

      '<h2>Nueva cuenta</h2>' +
      '<form class="formulario" data-form="cuenta">' +
        '<label class="campo">Nombre<input type="text" name="nombre" maxlength="40" required></label>' +
        '<label class="campo">Saldo inicial (₲)<input type="text" name="saldo" class="dinero" inputmode="numeric" placeholder="0"></label>' +
        '<label class="check"><input type="checkbox" name="ahorro"> Es una cuenta de ahorro (no cuenta como disponible)</label>' +
        '<button class="principal" type="submit">Agregar cuenta</button>' +
      '</form>';
  }

  function vistaAjustes() {
    var copia = ultimaCopiaDanada();
    var secciones = [
      { tipo: 'ingreso', titulo: 'Categorías de ingresos' },
      { tipo: 'gasto', titulo: 'Categorías de gastos' }
    ];

    var categorias = secciones.map(function (s) {
      var filas = estado.categorias
        .filter(function (c) { return c.tipo === s.tipo; })
        .map(function (c) {
          var enUso = L.categoriaEnUso(estado, c.id);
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

  // ---------- Feriados ----------

  function vistaFeriados() {
    var anio = anioFeriados;
    var filas = L.feriadosNacionales(anio, estado.feriadosAjustes).map(function (f) {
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
          '<div class="titulo">' + esc(fechaCorta(f.fecha)) + ' · ' + esc(f.nombre) + '</div>' +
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

  // ---------- Presupuestos y edición ----------

  function borradorNuevo() {
    return {
      tipo: 'gasto',
      estado: 'realizado',
      fecha: L.hoyISO(),
      fechaTocada: false,
      monto: '',
      cuentaId: cuentaPreferida('gasto'),
      cuentaDestinoId: '',
      categoriaId: '',
      nota: ''
    };
  }

  function vistaPresupuestos(mes) {
    var items = L.estadoPresupuestos(estado, mes);
    if (!items.length) {
      return '<p class="ayuda">Todavía no tenés presupuestos. Ponelos en <b>Ajustes</b>, en cada categoría de gasto.</p>';
    }
    return '<section class="tarjeta">' + items.map(function (p) {
      var ancho = Math.min(p.proporcion, 1) * 100;
      var detalle = p.situacion === 'excedido'
        ? '<span class="rojo">Excedido en ' + fmt(-p.restante) + '</span>'
        : fmt(p.restante) + ' disponibles';
      return '<div class="presupuesto ' + p.situacion + '">' +
        '<div class="fila-pres"><span>' + esc(p.nombre) + '</span>' +
          '<b>' + fmt(p.gastado) + ' de ' + fmt(p.presupuesto) + '</b></div>' +
        '<div class="barra"><div style="width:' + ancho.toFixed(0) + '%"></div></div>' +
        '<div class="sub">' + detalle + '</div>' +
      '</div>';
    }).join('') + '</section>';
  }

  function presupuestoForm(c) {
    return '<form class="inline" data-form="presupuesto" data-id="' + c.id + '">' +
      '<span class="sub">Presupuesto/mes</span>' +
      '<input class="dinero chico" name="presupuesto" inputmode="numeric" placeholder="sin límite" value="' +
        (c.presupuesto ? L.formatearNumero(c.presupuesto) : '') + '">' +
      '<button class="mini" type="submit">OK</button>' +
    '</form>';
  }

  function guardarPresupuesto(f) {
    var c = buscar(estado.categorias, f.getAttribute('data-id'));
    if (!c) return;
    c.presupuesto = L.parseMonto(f.elements.presupuesto.value);
    if (guardar()) {
      aviso = {
        tipo: 'ok',
        texto: c.presupuesto
          ? 'Presupuesto de ' + c.nombre + ': ' + fmt(c.presupuesto) + ' por mes.'
          : 'Quitado el presupuesto de ' + c.nombre + '.'
      };
    }
    render();
  }

  function abrirEdicion(id) {
    var m = buscar(estado.movimientos, id);
    if (!m) return;
    editandoId = id;
    borrador = {
      tipo: m.tipo,
      estado: m.estado,
      fecha: m.fecha,
      fechaTocada: true,
      monto: L.formatearNumero(m.monto),
      cuentaId: m.cuentaId || '',
      cuentaDestinoId: m.cuentaDestinoId || '',
      categoriaId: m.categoriaId || '',
      nota: m.nota || ''
    };
    vista = 'cargar';
    window.scrollTo(0, 0);
    render();
  }

  function cancelarEdicion() {
    editandoId = null;
    borrador = borradorNuevo();
    vista = 'movimientos';
    render();
  }

  // ---------- Calendario ----------

  function mesISO(anio, mes) {
    return anio + '-' + (mes < 10 ? '0' : '') + mes;
  }

  function nombreMes(anio, mes) {
    var s = new Date(anio, mes - 1, 1).toLocaleDateString('es-PY', { month: 'long', year: 'numeric' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  // Solo el nombre del mes, en minúscula (para "vs. noviembre").
  function nombreSoloMes(mes) {
    return new Date(2000, mes - 1, 1).toLocaleDateString('es-PY', { month: 'long' });
  }

  // El feriado del día (con nombre y si es móvil), o null.
  function feriadoDe(fecha) {
    var anio = Number(fecha.slice(0, 4));
    var f = L.feriadosNacionales(anio, estado.feriadosAjustes).find(function (x) { return x.fecha === fecha; });
    return f || null;
  }

  function celdaCalendario(c) {
    if (!c) return '<div class="cal-vacio"></div>';
    var clases = ['cal-dia'];
    if (c.esHoy) clases.push('hoy');
    if (c.fecha === diaSel) clases.push('sel');
    if (c.feriado) clases.push('feriado');
    var puntos = [];
    if (c.movimientos.some(function (m) { return m.tipo === 'gasto' && m.estado === 'realizado'; })) puntos.push('gasto');
    if (c.movimientos.some(function (m) { return m.tipo === 'ingreso' && m.estado === 'realizado'; })) puntos.push('ingreso');
    if (c.movimientos.some(function (m) { return m.estado === 'pendiente'; })) puntos.push('pend');
    if (c.feriado) puntos.push('feriado');
    if (c.notas.length) puntos.push('nota');
    return '<button class="' + clases.join(' ') + '" data-accion="cal-dia" data-fecha="' + c.fecha + '"' +
        ' aria-label="' + esc(c.dia + (c.feriado ? ', feriado: ' + c.feriado : '')) + '">' +
      '<span class="num">' + c.dia + '</span>' +
      '<span class="puntos">' + puntos.map(function (p) { return '<i class="pt ' + p + '"></i>'; }).join('') + '</span>' +
    '</button>';
  }

  function detalleDia(fecha) {
    var hoy = L.hoyISO();
    var feriado = feriadoDe(fecha);
    var movs = estado.movimientos.filter(function (m) { return m.fecha === fecha; });
    var notas = (estado.notas || []).filter(function (n) { return n.fecha === fecha; });

    var listaMovs = movs.length
      ? '<ul class="lista">' + movs.map(filaMovimiento).join('') + '</ul>'
      : '<p class="ayuda">Sin movimientos este día.</p>';

    var listaNotas = notas.length
      ? '<ul class="lista">' + notas.map(function (n) {
          return '<li><div class="fila-mov"><div class="izq"><div class="texto-nota">' + esc(n.texto) + '</div></div>' +
            '<div class="derecha"><button class="mini peligro" data-accion="borrar-nota" data-id="' + n.id + '">Borrar</button></div></div></li>';
        }).join('') + '</ul>'
      : '<p class="ayuda">Sin notas este día.</p>';

    var avisoFeriado = feriado
      ? '<div class="aviso ok">Feriado: ' + esc(feriado.nombre) + '. ' +
        (feriado.movil
          ? 'Es móvil: el Poder Ejecutivo puede pasarlo a otro día por decreto.'
          : 'Es fijo por ley.') + '</div>'
      : '';

    return '<h2>' + esc(fechaLarga(fecha)) + (fecha === hoy ? ' · hoy' : '') + '</h2>' +
      avisoFeriado +
      '<div class="sub-titulo">Movimientos</div>' + listaMovs +
      '<div class="sub-titulo">Notas</div>' + listaNotas +
      '<form class="formulario" data-form="nota" data-fecha="' + fecha + '">' +
        '<label class="campo">Anotar en este día' +
          '<input type="text" name="texto" maxlength="300" placeholder="Ej.: pagar contadora, cumpleaños">' +
        '</label>' +
        '<button class="principal" type="submit">Agregar nota</button>' +
      '</form>';
  }

  function vistaCalendario() {
    var hoy = L.hoyISO();
    var cal = L.construirMes(estado, calAnio, calMes, hoy);
    var cabecera = '<div class="cal-cab">' +
        '<button class="mini" data-accion="cal-prev" aria-label="Mes anterior">‹</button>' +
        '<b>' + esc(nombreMes(calAnio, calMes)) + '</b>' +
        '<button class="mini" data-accion="cal-next" aria-label="Mes siguiente">›</button>' +
      '</div>' +
      '<div class="cal-acciones"><button class="mini" data-accion="cal-hoy">Ir a hoy</button></div>';
    var semana = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do']
      .map(function (s) { return '<div class="cal-sem">' + s + '</div>'; }).join('');
    var dias = cal.celdas.map(celdaCalendario).join('');
    var leyenda = '<div class="cal-leyenda">' +
      '<span><i class="pt gasto"></i>Gasto</span>' +
      '<span><i class="pt ingreso"></i>Ingreso</span>' +
      '<span><i class="pt pend"></i>Pendiente</span>' +
      '<span><i class="pt feriado"></i>Feriado</span>' +
      '<span><i class="pt nota"></i>Nota</span>' +
    '</div>';
    return cabecera + '<div class="cal-grid">' + semana + dias + '</div>' + leyenda + detalleDia(diaSel);
  }

  function moverMes(delta) {
    var nuevo = new Date(calAnio, calMes - 1 + delta, 1);
    calAnio = nuevo.getFullYear();
    calMes = nuevo.getMonth() + 1;
    var hoy = L.hoyISO();
    diaSel = mesISO(calAnio, calMes) === hoy.slice(0, 7) ? hoy : mesISO(calAnio, calMes) + '-01';
  }

  function irAHoy() {
    var hoy = L.hoyISO();
    calAnio = Number(hoy.slice(0, 4));
    calMes = Number(hoy.slice(5, 7));
    diaSel = hoy;
  }

  function guardarNota(f) {
    var fecha = f.getAttribute('data-fecha');
    var errores = L.crearNota(estado, fecha, f.elements.texto.value);
    if (errores.length) return avisarError(errores.join(' '));
    diaSel = fecha;
    if (guardar()) aviso = { tipo: 'ok', texto: 'Nota agregada.' };
    render();
  }

  // ---------- Acciones ----------

  // Lee lo que hay escrito en el formulario de cargar, para no perderlo al cambiar de botón.
  function leerFormulario() {
    var f = document.getElementById('form-mov');
    if (!f) return;
    var e = f.elements;
    borrador.monto = e.monto.value;
    var fechaNueva = e.fecha.value;
    if (fechaNueva && fechaNueva !== borrador.fecha) {
      borrador.fecha = fechaNueva;
      borrador.fechaTocada = true;
    }
    borrador.nota = e.nota.value;
    if (e.cuentaId) borrador.cuentaId = e.cuentaId.value;
    if (e.cuentaDestinoId) borrador.cuentaDestinoId = e.cuentaDestinoId.value;
    if (e.categoriaId) borrador.categoriaId = e.categoriaId.value;
  }

  function guardarMovimiento() {
    leerFormulario();
    var m = L.crearMovimiento({
      tipo: borrador.tipo,
      estado: borrador.estado,
      fecha: borrador.fecha,
      monto: borrador.monto,
      cuentaId: borrador.cuentaId,
      cuentaDestinoId: borrador.cuentaDestinoId,
      categoriaId: borrador.categoriaId,
      nota: borrador.nota
    });
    if (editandoId) {
      var errs = L.actualizarMovimiento(estado, editandoId, {
        tipo: m.tipo,
        estado: m.estado,
        fecha: m.fecha,
        monto: m.monto,
        cuentaId: m.cuentaId,
        cuentaDestinoId: m.cuentaDestinoId,
        categoriaId: m.categoriaId,
        nota: m.nota
      });
      if (errs.length) {
        avisarError(errs.join(' '));
        return;
      }
      editandoId = null;
      borrador = borradorNuevo();
      vista = 'movimientos';
      if (guardar()) aviso = { tipo: 'ok', texto: 'Cambios guardados.' };
      render();
      return;
    }

    var errores = L.validarMovimiento(m, estado);
    if (errores.length) {
      avisarError(errores.join(' '));
      return;
    }
    estado.movimientos.push(m);
    if (guardar()) {
      // La próxima vez se propone la misma cuenta para este tipo.
      prefs.ultimaCuenta[m.tipo] = m.cuentaId;
      guardarPrefs();
      borrador.monto = '';
      borrador.nota = '';
      aviso = {
        tipo: 'ok',
        texto: 'Guardado: ' + etiquetaTipo(m.tipo).toLowerCase() + ' de ' + fmt(m.monto) +
          (m.estado === 'pendiente' ? ' (pendiente).' : '.')
      };
      enfocarMonto = true;
    }
    render();
  }

  function marcarRealizado(id) {
    var m = buscar(estado.movimientos, id);
    if (!m) return;
    m.estado = 'realizado';
    m.fecha = L.hoyISO(); // la fecha real de pago o cobro es hoy
    if (guardar()) {
      aviso = { tipo: 'ok', texto: fmt(m.monto) + ' marcado como realizado hoy.' };
    }
    render();
  }

  // Borrar sin pedir confirmación: se puede deshacer durante 6 segundos.
  function registrarBorrado(coleccion, item, indice, texto) {
    if (deshacer) clearTimeout(deshacer.timer);
    var timer = setTimeout(function () {
      deshacer = null;
      var barra = document.querySelector('.aviso.deshacer');
      if (barra) barra.remove();
    }, 6000);
    deshacer = { coleccion: coleccion, item: item, indice: indice, texto: texto, timer: timer };
  }

  function deshacerBorrado() {
    if (!deshacer) return;
    var d = deshacer;
    clearTimeout(d.timer);
    deshacer = null;
    var lista = estado[d.coleccion];
    lista.splice(Math.min(d.indice, lista.length), 0, d.item);
    if (guardar()) aviso = { tipo: 'ok', texto: 'Listo, volvió a su lugar.' };
    render();
  }

  function borrarMovimiento(id) {
    var idx = indiceDe(estado.movimientos, id);
    if (idx === -1) return;
    var item = estado.movimientos[idx];
    estado.movimientos.splice(idx, 1);
    if (guardar()) registrarBorrado('movimientos', item, idx, 'Movimiento borrado.');
    render();
  }

  function guardarCuenta(f) {
    var nombre = f.elements.nombre.value.trim();
    if (!nombre) return avisarError('Poné un nombre para la cuenta.');
    var repetida = estado.cuentas.some(function (c) {
      return c.nombre.toLowerCase() === nombre.toLowerCase();
    });
    if (repetida) return avisarError('Ya existe una cuenta con ese nombre.');
    estado.cuentas.push({
      id: L.uid(),
      nombre: nombre,
      saldoInicial: L.parseMonto(f.elements.saldo.value),
      ahorro: f.elements.ahorro.checked
    });
    if (guardar()) aviso = { tipo: 'ok', texto: 'Cuenta agregada.' };
    render();
  }

  function guardarSaldo(f) {
    var c = buscar(estado.cuentas, f.getAttribute('data-id'));
    if (!c) return;
    c.saldoInicial = L.parseMonto(f.elements.saldo.value);
    if (guardar()) aviso = { tipo: 'ok', texto: 'Saldo inicial de ' + c.nombre + ' actualizado.' };
    render();
  }

  function borrarCuenta(id) {
    if (L.cuentaEnUso(estado, id)) return avisarError('No se puede borrar: tiene movimientos.');
    var idx = indiceDe(estado.cuentas, id);
    if (idx === -1) return;
    var item = estado.cuentas[idx];
    estado.cuentas.splice(idx, 1);
    if (guardar()) registrarBorrado('cuentas', item, idx, 'Cuenta eliminada.');
    render();
  }

  function guardarCategoria(f) {
    var nombre = f.elements.nombre.value.trim();
    var tipo = f.elements.tipo.value;
    var area = f.elements.area.value;
    if (!nombre) return avisarError('Poné un nombre para la categoría.');
    var repetida = estado.categorias.some(function (c) {
      return c.tipo === tipo && c.nombre.toLowerCase() === nombre.toLowerCase();
    });
    if (repetida) return avisarError('Ya existe una categoría con ese nombre.');
    estado.categorias.push({
      id: L.uid(),
      nombre: nombre,
      tipo: tipo,
      area: L.AREAS.indexOf(area) === -1 ? 'personal' : area
    });
    if (guardar()) aviso = { tipo: 'ok', texto: 'Categoría agregada.' };
    render();
  }

  function borrarCategoria(id) {
    if (L.categoriaEnUso(estado, id)) return avisarError('No se puede borrar: tiene movimientos.');
    var idx = indiceDe(estado.categorias, id);
    if (idx === -1) return;
    var item = estado.categorias[idx];
    estado.categorias.splice(idx, 1);
    if (guardar()) registrarBorrado('categorias', item, idx, 'Categoría eliminada.');
    render();
  }

  function borrarNota(id) {
    var idx = indiceDe(estado.notas || [], id);
    if (idx === -1) return;
    var item = estado.notas[idx];
    estado.notas.splice(idx, 1);
    if (guardar()) registrarBorrado('notas', item, idx, 'Nota borrada.');
    render();
  }

  // Feriados: cada cambio se guarda como ajuste y se aplica con la ley (ver logica.js).
  function aplicarAjustesFeriados(r, textoOk) {
    if (r.errores.length) return avisarError(r.errores.join(' '));
    estado.feriadosAjustes = r.ajustes;
    if (guardar()) aviso = { tipo: 'ok', texto: textoOk };
    render();
  }

  function moverFeriadoForm(f) {
    aplicarAjustesFeriados(
      L.moverFeriado(estado.feriadosAjustes, anioFeriados, f.getAttribute('data-nombre'), f.elements.nueva.value),
      'Feriado movido.'
    );
  }

  function agregarFeriadoForm(f) {
    aplicarAjustesFeriados(
      L.agregarFeriado(estado.feriadosAjustes, f.elements.fecha.value, f.elements.nombre.value),
      'Feriado agregado.'
    );
  }

  function restaurarFeriadoUI(nombre) {
    aplicarAjustesFeriados(
      L.restaurarFeriado(estado.feriadosAjustes, anioFeriados, nombre),
      'Feriado vuelto a su fecha original.'
    );
  }

  function quitarFeriadoUI(fecha, nombre) {
    aplicarAjustesFeriados(L.quitarFeriadoAgregado(estado.feriadosAjustes, fecha, nombre), 'Feriado quitado.');
  }

  // Respaldo automático de lo que hay antes de importar o borrar.
  function descargarRespaldoPrevio(prefijo) {
    descargar(prefijo + L.hoyISO() + '.json', L.exportarJSON(estado), 'application/json');
  }

  function descargarCopiaDanada() {
    var copia = ultimaCopiaDanada();
    if (!copia) return avisarError('No hay ninguna copia dañada guardada.');
    descargar('finanzas-danado-' + copia.clave.slice(PREFIJO_DANADO.length) + '.json', copia.texto, 'application/json');
  }

  function exportar(formato) {
    var hoy = L.hoyISO();
    if (formato === 'json') {
      descargar('finanzas-respaldo-' + hoy + '.json', L.exportarJSON(estado), 'application/json');
    } else {
      descargar('movimientos-' + hoy + '.csv', L.exportarCSV(estado), 'text/csv;charset=utf-8');
    }
  }

  function reiniciar() {
    if (!confirm('Esto borra TODOS los datos de la app. Antes se descarga un respaldo de lo que hay. ¿Seguro?')) return;
    descargarRespaldoPrevio('finanzas-antes-de-borrar-');
    estado = L.nuevoEstado();
    deshacer = null;
    vista = 'cuentas';
    if (guardar()) aviso = { tipo: 'ok', texto: 'Datos borrados. Empezá cargando tus cuentas.' };
    render();
  }

  // Separa los miles mientras se escribe un monto y deja el cursor en el mismo lugar.
  function formatearCampoMonto(t) {
    var antes = t.selectionStart || 0;
    var digitosAntes = (String(t.value).slice(0, antes).match(/\d/g) || []).length;
    var n = L.parseMonto(t.value);
    var nuevo = n ? L.formatearNumero(n) : '';
    t.value = nuevo;
    var pos = 0;
    var vistos = 0;
    while (pos < nuevo.length && vistos < digitosAntes) {
      if (/\d/.test(nuevo.charAt(pos))) vistos++;
      pos++;
    }
    if (document.activeElement === t) t.setSelectionRange(pos, pos);
    if (t.id === 'monto') {
      var palabras = document.getElementById('monto-palabras');
      if (palabras) palabras.textContent = prefs.ocultarMontos ? '' : L.montoEnPalabras(n);
    }
  }

  // ---------- Eventos ----------

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-tab],[data-tipo],[data-estado],[data-filtro],[data-vista],[data-area],[data-chip],[data-accion]');
    if (!el) return;

    if (el.hasAttribute('data-tab')) {
      if (editandoId && el.getAttribute('data-tab') !== 'cargar') {
        // Salir de la edición sin guardar: se descartan los cambios del formulario.
        editandoId = null;
        borrador = borradorNuevo();
      } else {
        leerFormulario();
      }
      vista = el.getAttribute('data-tab');
      window.scrollTo(0, 0);
      render();
    } else if (el.hasAttribute('data-tipo')) {
      leerFormulario();
      borrador.tipo = el.getAttribute('data-tipo');
      borrador.categoriaId = '';
      if (!editandoId) borrador.cuentaId = cuentaPreferida(borrador.tipo);
      render();
    } else if (el.hasAttribute('data-estado')) {
      leerFormulario();
      borrador.estado = el.getAttribute('data-estado');
      render();
    } else if (el.hasAttribute('data-chip')) {
      leerFormulario();
      borrador.categoriaId = el.getAttribute('data-chip');
      render();
    } else if (el.hasAttribute('data-vista')) {
      vistaMovs = el.getAttribute('data-vista');
      render();
    } else if (el.hasAttribute('data-area')) {
      areaResumen = el.getAttribute('data-area');
      render();
    } else if (el.hasAttribute('data-filtro')) {
      filtroMov = el.getAttribute('data-filtro');
      limiteMov = PASO_LISTA;
      render();
    } else {
      var accion = el.getAttribute('data-accion');
      var id = el.getAttribute('data-id');
      if (accion === 'marcar') marcarRealizado(id);
      else if (accion === 'borrar-mov') borrarMovimiento(id);
      else if (accion === 'borrar-cuenta') borrarCuenta(id);
      else if (accion === 'borrar-categoria') borrarCategoria(id);
      else if (accion === 'exportar-json') exportar('json');
      else if (accion === 'exportar-csv') exportar('csv');
      else if (accion === 'reiniciar') reiniciar();
      else if (accion === 'editar') abrirEdicion(id);
      else if (accion === 'cancelar-edicion') cancelarEdicion();
      else if (accion === 'cal-prev') { moverMes(-1); render(); }
      else if (accion === 'cal-next') { moverMes(1); render(); }
      else if (accion === 'cal-hoy') { irAHoy(); render(); }
      else if (accion === 'cal-dia') { diaSel = el.getAttribute('data-fecha'); render(); }
      else if (accion === 'borrar-nota') borrarNota(id);
      else if (accion === 'feriados-prev') { anioFeriados -= 1; render(); }
      else if (accion === 'feriados-next') { anioFeriados += 1; render(); }
      else if (accion === 'feriado-restaurar') restaurarFeriadoUI(el.getAttribute('data-nombre'));
      else if (accion === 'feriado-quitar') quitarFeriadoUI(el.getAttribute('data-fecha'), el.getAttribute('data-nombre'));
      else if (accion === 'descargar-danada') descargarCopiaDanada();
      else if (accion === 'ocultar-montos') {
        prefs.ocultarMontos = !prefs.ocultarMontos;
        guardarPrefs();
        render();
      }
      else if (accion === 'mas-movimientos') {
        limiteMov += PASO_LISTA;
        actualizarListaMovimientos();
      }
      else if (accion === 'deshacer') deshacerBorrado();
    }
  });

  document.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var f = ev.target;
    var tipo = f.getAttribute('data-form');
    if (tipo === 'movimiento') guardarMovimiento();
    else if (tipo === 'cuenta') guardarCuenta(f);
    else if (tipo === 'saldo') guardarSaldo(f);
    else if (tipo === 'categoria') guardarCategoria(f);
    else if (tipo === 'presupuesto') guardarPresupuesto(f);
    else if (tipo === 'nota') guardarNota(f);
    else if (tipo === 'feriado-mover') moverFeriadoForm(f);
    else if (tipo === 'feriado-agregar') agregarFeriadoForm(f);
  });

  // Buscador de movimientos: solo cambia la lista, así el campo no pierde el foco.
  // Los montos se formatean mientras se escriben.
  document.addEventListener('input', function (ev) {
    var t = ev.target;
    if (t.name === 'buscar') {
      busqueda = t.value;
      limiteMov = PASO_LISTA;
      actualizarListaMovimientos();
      return;
    }
    if (t.classList && t.classList.contains('dinero')) formatearCampoMonto(t);
  });

  document.addEventListener('change', function (ev) {
    var input = ev.target;
    if (input.name === 'mes' && input.tagName === 'SELECT') {
      mesFiltro = input.value;
      limiteMov = PASO_LISTA;
      actualizarListaMovimientos();
      return;
    }
    if (input.id !== 'archivo' || !input.files || !input.files[0]) return;
    var lector = new FileReader();
    lector.onload = function () {
      try {
        var nuevo = L.importarJSON(String(lector.result));
        if (!confirm('Esto reemplaza los datos actuales por los del respaldo. ¿Continuar?')) {
          input.value = '';
          return;
        }
        descargarRespaldoPrevio('finanzas-antes-de-importar-');
        estado = nuevo;
        deshacer = null;
        if (guardar()) aviso = { tipo: 'ok', texto: 'Respaldo importado.' };
      } catch (e) {
        aviso = { tipo: 'error', texto: 'No se pudo importar: ' + e.message };
      }
      render();
    };
    lector.readAsText(input.files[0]);
  });

  // ---------- Arranque ----------

  // Al volver a la app (por ejemplo, desde otra aplicación del celular) se redibuja con la fecha de hoy.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    leerFormulario();
    render();
  });

  render();

  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(function (e) {
      console.warn('Sin modo sin conexión:', e);
    });
  }
})();
