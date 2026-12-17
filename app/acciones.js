// Acciones que cambian datos: guardar, marcar, borrar (con Deshacer), feriados, respaldos e importación.
// Cada acción cambia S, guarda con A.guardar() y vuelve a dibujar con A.render().
(function () {
  'use strict';

  var A = window.App = window.App || {};
  var L = window.Logica;
  var S = A.S;
  var fmt = A.fmt;

  // ---------- Movimientos ----------

  function guardarMovimiento() {
    A.leerFormulario();
    var b = S.borrador;
    var m = L.crearMovimiento({
      tipo: b.tipo,
      estado: b.estado,
      fecha: b.fecha,
      monto: b.monto,
      cuentaId: b.cuentaId,
      cuentaDestinoId: b.cuentaDestinoId,
      categoriaId: b.categoriaId,
      nota: b.nota
    });
    if (S.editandoId) {
      var errs = L.actualizarMovimiento(S.estado, S.editandoId, {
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
        A.avisarError(errs.join(' '));
        return;
      }
      S.editandoId = null;
      S.borrador = A.borradorNuevo();
      S.vista = 'movimientos';
      if (A.guardar()) S.aviso = { tipo: 'ok', texto: 'Cambios guardados.' };
      A.render();
      return;
    }

    var errores = L.validarMovimiento(m, S.estado);
    if (errores.length) {
      A.avisarError(errores.join(' '));
      return;
    }
    S.estado.movimientos.push(m);
    if (A.guardar()) {
      // La próxima vez se propone la misma cuenta para este tipo.
      S.prefs.ultimaCuenta[m.tipo] = m.cuentaId;
      A.guardarPrefs();
      b.monto = '';
      b.nota = '';
      S.aviso = {
        tipo: 'ok',
        texto: 'Guardado: ' + A.etiquetaTipo(m.tipo).toLowerCase() + ' de ' + fmt(m.monto) +
          (m.estado === 'pendiente' ? ' (pendiente).' : '.')
      };
      S.enfocarMonto = true;
    }
    A.render();
  }

  // Formulario "Pagado / Cobrado / Hecha": clave "mov|<id>" para un pendiente cargado, o
  // "rec|<pago fijo>|<mes>" para un mes de un pago fijo. La fecha de pago se puede cambiar.
  function confirmarPago(f) {
    var partes = String(f.getAttribute('data-clave')).split('|');
    var fecha = f.elements.fecha.value;
    var errores;
    var texto;
    if (partes[0] === 'mov') {
      var m = A.buscar(S.estado.movimientos, partes[1]);
      if (!m) return;
      errores = L.marcarPagado(S.estado, partes[1], fecha);
      texto = A.palabraPago(m.tipo) + ': ' + fmt(m.monto) + ' el ' + A.fechaCorta(fecha) + '.';
    } else {
      var monto = f.elements.monto ? f.elements.monto.value : null;
      errores = L.pagarOcurrencia(S.estado, partes[1], partes[2], fecha, monto);
      texto = 'Pagado: ' + fmt(L.parseMonto(monto)) + ' el ' + A.fechaCorta(fecha) + '.';
    }
    if (errores.length) return A.avisarError(errores.join(' '));
    S.pagando = null;
    if (A.guardar()) S.aviso = { tipo: 'ok', texto: texto };
    A.render();
  }

  // ---------- Pagos fijos ----------

  function leerRecurrente(f) {
    var e = f.elements;
    return {
      nombre: e.nombre.value,
      categoriaId: e.categoriaId.value,
      cuentaId: e.cuentaId.value,
      monto: e.monto ? e.monto.value : null,
      diaVencimiento: e.dia.value,
      cadaMeses: e.cada.value,
      desde: e.desde ? e.desde.value : null
    };
  }

  function nuevoRecurrente(f) {
    var errores = L.crearRecurrente(S.estado, leerRecurrente(f), L.hoyISO());
    if (errores.length) return A.avisarError(errores.join(' '));
    if (A.guardar()) S.aviso = { tipo: 'ok', texto: 'Pago fijo agregado. Ya aparece en Próximos pagos y en el calendario.' };
    A.render();
  }

  function aplicarRecurrente(errores, textoOk) {
    if (errores.length) return A.avisarError(errores.join(' '));
    S.recAccion = null;
    if (A.guardar()) S.aviso = { tipo: 'ok', texto: textoOk };
    A.render();
  }

  function editarRecurrenteForm(f) {
    aplicarRecurrente(L.editarRecurrente(S.estado, f.getAttribute('data-id'), leerRecurrente(f)), 'Pago fijo actualizado.');
  }

  function importeRecurrenteForm(f) {
    aplicarRecurrente(
      L.cambiarImporte(S.estado, f.getAttribute('data-id'), f.elements.desde.value, f.elements.monto.value),
      'Importe cambiado desde ' + (f.elements.desde.value ? A.mesCorto(f.elements.desde.value) : 'ese mes') + '.'
    );
  }

  function finalizarRecurrenteForm(f) {
    aplicarRecurrente(L.finalizarRecurrente(S.estado, f.getAttribute('data-id'), f.elements.hasta.value),
      'Pago fijo finalizado. Sus pagos quedan guardados.');
  }

  function borrarRecurrenteUI(id) {
    var idx = A.indiceDe(S.estado.recurrentes, id);
    if (idx === -1) return;
    var item = S.estado.recurrentes[idx];
    var errores = L.borrarRecurrente(S.estado, id);
    if (errores.length) return A.avisarError(errores.join(' '));
    S.recAccion = null;
    if (A.guardar()) registrarBorrado('recurrentes', item, idx, 'Pago fijo borrado.');
    A.render();
  }

  // "Este mes no se paga" y "Este mes es otro monto", desde el menú de cada ocurrencia.
  function omitirMes(id, mes) {
    var errores = L.ponerExcepcion(S.estado, id, mes, 'omitir');
    if (errores.length) return A.avisarError(errores.join(' '));
    S.menuOcurrencia = null;
    if (A.guardar()) S.aviso = { tipo: 'ok', texto: 'Listo: ' + A.mesCorto(mes) + ' no se paga. Lo podés deshacer en Ajustes › Pagos fijos.' };
    A.render();
  }

  function montoMesForm(f) {
    var id = f.getAttribute('data-id');
    var mes = f.getAttribute('data-mes');
    var errores = L.ponerExcepcion(S.estado, id, mes, 'monto', f.elements.monto.value);
    if (errores.length) return A.avisarError(errores.join(' '));
    S.menuOcurrencia = null;
    if (A.guardar()) S.aviso = { tipo: 'ok', texto: 'En ' + A.mesCorto(mes) + ' el monto es ' + fmt(L.parseMonto(f.elements.monto.value)) + '.' };
    A.render();
  }

  function quitarExcepcionUI(id, mes, tipo) {
    var errores = L.quitarExcepcion(S.estado, id, mes, tipo);
    if (errores.length) return A.avisarError(errores.join(' '));
    if (A.guardar()) S.aviso = { tipo: 'ok', texto: 'Cambio de ' + A.mesCorto(mes) + ' quitado.' };
    A.render();
  }

  // ---------- Renombrar y editar notas ----------

  function renombrarForm(f) {
    var errores = L.renombrar(S.estado, f.getAttribute('data-coleccion'), f.getAttribute('data-id'), f.elements.nombre.value);
    if (errores.length) return A.avisarError(errores.join(' '));
    S.renombrando = null;
    if (A.guardar()) S.aviso = { tipo: 'ok', texto: 'Nombre cambiado. Los movimientos siguen igual.' };
    A.render();
  }

  function editarNotaForm(f) {
    var errores = L.editarNota(S.estado, f.getAttribute('data-id'), f.elements.texto.value);
    if (errores.length) return A.avisarError(errores.join(' '));
    S.editandoNota = null;
    if (A.guardar()) S.aviso = { tipo: 'ok', texto: 'Nota actualizada.' };
    A.render();
  }

  function abrirEdicion(id) {
    var m = A.buscar(S.estado.movimientos, id);
    if (!m) return;
    S.editandoId = id;
    S.borrador = {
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
    S.vista = 'cargar';
    window.scrollTo(0, 0);
    A.render();
  }

  function cancelarEdicion() {
    S.editandoId = null;
    S.borrador = A.borradorNuevo();
    S.vista = 'movimientos';
    A.render();
  }

  // ---------- Deshacer ----------

  // Borrar sin pedir confirmación: se puede deshacer durante 6 segundos.
  function registrarBorrado(coleccion, item, indice, texto) {
    if (S.deshacer) clearTimeout(S.deshacer.timer);
    var timer = setTimeout(function () {
      S.deshacer = null;
      var barra = document.querySelector('.aviso.deshacer');
      if (barra) barra.remove();
    }, 6000);
    S.deshacer = { coleccion: coleccion, item: item, indice: indice, texto: texto, timer: timer };
  }

  function deshacerBorrado() {
    if (!S.deshacer) return;
    var d = S.deshacer;
    clearTimeout(d.timer);
    S.deshacer = null;
    var lista = S.estado[d.coleccion];
    lista.splice(Math.min(d.indice, lista.length), 0, d.item);
    if (A.guardar()) S.aviso = { tipo: 'ok', texto: 'Listo, volvió a su lugar.' };
    A.render();
  }

  function borrarMovimiento(id) {
    var idx = A.indiceDe(S.estado.movimientos, id);
    if (idx === -1) return;
    var item = S.estado.movimientos[idx];
    S.estado.movimientos.splice(idx, 1);
    if (A.guardar()) registrarBorrado('movimientos', item, idx, 'Movimiento borrado.');
    A.render();
  }

  function borrarNota(id) {
    var idx = A.indiceDe(S.estado.notas || [], id);
    if (idx === -1) return;
    var item = S.estado.notas[idx];
    S.estado.notas.splice(idx, 1);
    if (A.guardar()) registrarBorrado('notas', item, idx, 'Nota borrada.');
    A.render();
  }

  function borrarCuenta(id) {
    if (L.cuentaEnUso(S.estado, id)) return A.avisarError('No se puede borrar: tiene movimientos.');
    var idx = A.indiceDe(S.estado.cuentas, id);
    if (idx === -1) return;
    var item = S.estado.cuentas[idx];
    S.estado.cuentas.splice(idx, 1);
    if (A.guardar()) registrarBorrado('cuentas', item, idx, 'Cuenta eliminada.');
    A.render();
  }

  function borrarCategoria(id) {
    if (L.categoriaEnUso(S.estado, id)) return A.avisarError('No se puede borrar: tiene movimientos.');
    var idx = A.indiceDe(S.estado.categorias, id);
    if (idx === -1) return;
    var item = S.estado.categorias[idx];
    S.estado.categorias.splice(idx, 1);
    if (A.guardar()) registrarBorrado('categorias', item, idx, 'Categoría eliminada.');
    A.render();
  }

  // ---------- Cuentas, categorías, presupuestos y notas ----------

  function guardarCuenta(f) {
    var nombre = f.elements.nombre.value.trim();
    if (!nombre) return A.avisarError('Poné un nombre para la cuenta.');
    var repetida = S.estado.cuentas.some(function (c) {
      return c.nombre.toLowerCase() === nombre.toLowerCase();
    });
    if (repetida) return A.avisarError('Ya existe una cuenta con ese nombre.');
    S.estado.cuentas.push({
      id: L.uid(),
      nombre: nombre,
      saldoInicial: L.parseMonto(f.elements.saldo.value),
      ahorro: f.elements.ahorro.checked
    });
    if (A.guardar()) S.aviso = { tipo: 'ok', texto: 'Cuenta agregada.' };
    A.render();
  }

  function guardarSaldo(f) {
    var c = A.buscar(S.estado.cuentas, f.getAttribute('data-id'));
    if (!c) return;
    c.saldoInicial = L.parseMonto(f.elements.saldo.value);
    if (A.guardar()) S.aviso = { tipo: 'ok', texto: 'Saldo inicial de ' + c.nombre + ' actualizado.' };
    A.render();
  }

  function guardarCategoria(f) {
    var nombre = f.elements.nombre.value.trim();
    var tipo = f.elements.tipo.value;
    var area = f.elements.area.value;
    if (!nombre) return A.avisarError('Poné un nombre para la categoría.');
    var repetida = S.estado.categorias.some(function (c) {
      return c.tipo === tipo && c.nombre.toLowerCase() === nombre.toLowerCase();
    });
    if (repetida) return A.avisarError('Ya existe una categoría con ese nombre.');
    S.estado.categorias.push({
      id: L.uid(),
      nombre: nombre,
      tipo: tipo,
      area: L.AREAS.indexOf(area) === -1 ? 'personal' : area,
      presupuestos: []
    });
    if (A.guardar()) S.aviso = { tipo: 'ok', texto: 'Categoría agregada.' };
    A.render();
  }

  function guardarPresupuesto(f) {
    var c = A.buscar(S.estado.categorias, f.getAttribute('data-id'));
    if (!c) return;
    // El cambio vale desde este mes: los meses anteriores conservan su presupuesto.
    var mes = L.hoyISO().slice(0, 7);
    var errores = L.fijarPresupuesto(S.estado, c.id, mes, f.elements.presupuesto.value);
    if (errores.length) return A.avisarError(errores.join(' '));
    var monto = L.presupuestoVigente(c, mes);
    if (A.guardar()) {
      S.aviso = {
        tipo: 'ok',
        texto: monto
          ? 'Presupuesto de ' + c.nombre + ': ' + fmt(monto) + ' por mes, desde ' + A.mesCorto(mes) + '.'
          : 'Sin presupuesto para ' + c.nombre + ' desde ' + A.mesCorto(mes) + '.'
      };
    }
    A.render();
  }

  function guardarNota(f) {
    var fecha = f.getAttribute('data-fecha');
    var errores = L.crearNota(S.estado, fecha, f.elements.texto.value);
    if (errores.length) return A.avisarError(errores.join(' '));
    S.diaSel = fecha;
    if (A.guardar()) S.aviso = { tipo: 'ok', texto: 'Nota agregada.' };
    A.render();
  }

  // ---------- Feriados ----------

  // Cada cambio se guarda como ajuste y se aplica con la ley (ver logica.js).
  function aplicarAjustesFeriados(r, textoOk) {
    if (r.errores.length) return A.avisarError(r.errores.join(' '));
    S.estado.feriadosAjustes = r.ajustes;
    if (A.guardar()) S.aviso = { tipo: 'ok', texto: textoOk };
    A.render();
  }

  function moverFeriadoForm(f) {
    aplicarAjustesFeriados(
      L.moverFeriado(S.estado.feriadosAjustes, S.anioFeriados, f.getAttribute('data-nombre'), f.elements.nueva.value),
      'Feriado movido.'
    );
  }

  function agregarFeriadoForm(f) {
    aplicarAjustesFeriados(
      L.agregarFeriado(S.estado.feriadosAjustes, f.elements.fecha.value, f.elements.nombre.value),
      'Feriado agregado.'
    );
  }

  function restaurarFeriadoUI(nombre) {
    aplicarAjustesFeriados(
      L.restaurarFeriado(S.estado.feriadosAjustes, S.anioFeriados, nombre),
      'Feriado vuelto a su fecha original.'
    );
  }

  function quitarFeriadoUI(fecha, nombre) {
    aplicarAjustesFeriados(L.quitarFeriadoAgregado(S.estado.feriadosAjustes, fecha, nombre), 'Feriado quitado.');
  }

  // ---------- Respaldos ----------

  // Respaldo automático de lo que hay antes de importar o borrar.
  function descargarRespaldoPrevio(prefijo) {
    A.descargar(prefijo + L.hoyISO() + '.json', L.exportarJSON(S.estado), 'application/json');
  }

  function descargarCopiaDanada() {
    var copia = A.ultimaCopiaDanada();
    if (!copia) return A.avisarError('No hay ninguna copia dañada guardada.');
    A.descargar('finanzas-danado-' + copia.clave.slice(A.PREFIJO_DANADO.length) + '.json', copia.texto, 'application/json');
  }

  // Anota que hoy se descargó un respaldo: el recordatorio de Inicio vuelve a contar desde cero.
  function marcarRespaldo() {
    S.prefs.ultimoRespaldo = L.hoyISO();
    S.prefs.cambiosDesde = null;
    A.guardarPrefs();
  }

  function exportar(formato) {
    var hoy = L.hoyISO();
    if (formato === 'json') {
      A.descargar('finanzas-respaldo-' + hoy + '.json', L.exportarJSON(S.estado), 'application/json');
      marcarRespaldo();
      S.aviso = { tipo: 'ok', texto: 'Respaldo descargado. Guardalo fuera del celular, por ejemplo en OneDrive.' };
      A.render();
    } else {
      A.descargar('movimientos-' + hoy + '.csv', L.exportarCSV(S.estado), 'text/csv;charset=utf-8');
    }
  }

  // Respaldo cifrado: la contraseña se pide dos veces. Cifrar tarda uno o dos segundos en el celular.
  function descargarCifrado(f) {
    var clave = f.elements.clave.value;
    var errores = window.Cifrado.validarClave(clave, f.elements.repetida.value);
    if (errores.length) return A.avisarError(errores.join(' '));
    var boton = f.querySelector('button[type="submit"]');
    if (boton) {
      boton.disabled = true;
      boton.textContent = 'Cifrando…';
    }
    window.Cifrado.cifrarTexto(L.exportarJSON(S.estado), clave).then(function (archivo) {
      A.descargar('finanzas-respaldo-cifrado-' + L.hoyISO() + '.json', archivo, 'application/json');
      marcarRespaldo();
      S.aviso = { tipo: 'ok', texto: 'Respaldo cifrado descargado. Guardá la contraseña en un lugar seguro: sin ella no se puede abrir.' };
      A.render();
    }, function (e) {
      A.avisarError('No se pudo cifrar: ' + e.message);
    });
  }

  // Archivo .ics con los gastos pendientes de los próximos 60 días, para Google Calendar.
  function exportarICS() {
    var ics = L.exportarICS(S.estado, L.hoyISO(), 60);
    var cantidad = (ics.match(/BEGIN:VEVENT/g) || []).length;
    if (!cantidad) {
      S.aviso = { tipo: 'ok', texto: 'No hay pagos pendientes en los próximos 60 días.' };
      return A.render();
    }
    A.descargar('vencimientos-' + L.hoyISO() + '.ics', ics, 'text/calendar;charset=utf-8');
    S.aviso = {
      tipo: 'ok',
      texto: 'Se descargó el calendario con ' + cantidad + (cantidad === 1 ? ' pago' : ' pagos') +
        '. Abrilo desde la descarga y elegí Google Calendar (ver Ajustes, “Vencimientos al calendario”).'
    };
    A.render();
  }

  function reiniciar() {
    if (!confirm('Esto borra TODOS los datos de la app. Antes se descarga un respaldo de lo que hay. ¿Seguro?')) return;
    descargarRespaldoPrevio('finanzas-antes-de-borrar-');
    S.estado = L.nuevoEstado();
    S.deshacer = null;
    S.vista = 'cuentas';
    if (A.guardar()) S.aviso = { tipo: 'ok', texto: 'Datos borrados. Empezá cargando tus cuentas.' };
    A.render();
  }

  // Reemplaza los datos por los de un respaldo ya leído (y descifrado, si estaba cifrado).
  // Valida todo antes, pide confirmación y descarga un respaldo de lo que había.
  function aplicarImportacion(texto) {
    try {
      var nuevo = L.importarJSON(texto);
      if (!confirm('Esto reemplaza los datos actuales por los del respaldo. ¿Continuar?')) {
        A.render();
        return;
      }
      descargarRespaldoPrevio('finanzas-antes-de-importar-');
      S.estado = nuevo;
      S.deshacer = null;
      S.importacionCifrada = null;
      if (A.guardar()) S.aviso = { tipo: 'ok', texto: 'Respaldo importado.' };
    } catch (e) {
      S.aviso = { tipo: 'error', texto: 'No se pudo importar: ' + e.message };
    }
    A.render();
  }

  // Lee un archivo de respaldo elegido en Ajustes. Si está cifrado, primero pide la contraseña.
  function importarArchivo(input) {
    var archivo = input.files[0];
    var lector = new FileReader();
    lector.onload = function () {
      var texto = String(lector.result);
      input.value = '';
      if (window.Cifrado.esRespaldoCifrado(texto)) {
        S.importacionCifrada = { nombre: archivo.name, texto: texto };
        A.render();
        var campo = document.querySelector('[data-form="abrir-cifrado"] [name="clave"]');
        if (campo) campo.focus();
        return;
      }
      aplicarImportacion(texto);
    };
    lector.readAsText(archivo);
  }

  function abrirCifrado(f) {
    var pendiente = S.importacionCifrada;
    if (!pendiente) return;
    var boton = f.querySelector('button[type="submit"]');
    if (boton) {
      boton.disabled = true;
      boton.textContent = 'Abriendo…';
    }
    window.Cifrado.descifrarTexto(pendiente.texto, f.elements.clave.value).then(aplicarImportacion, function (e) {
      // Se deja el archivo a la espera, para probar otra contraseña.
      A.avisarError(e.message);
    });
  }

  function cancelarImportacion() {
    S.importacionCifrada = null;
    A.render();
  }

  A.guardarMovimiento = guardarMovimiento;
  A.confirmarPago = confirmarPago;
  A.nuevoRecurrente = nuevoRecurrente;
  A.editarRecurrenteForm = editarRecurrenteForm;
  A.importeRecurrenteForm = importeRecurrenteForm;
  A.finalizarRecurrenteForm = finalizarRecurrenteForm;
  A.borrarRecurrenteUI = borrarRecurrenteUI;
  A.omitirMes = omitirMes;
  A.montoMesForm = montoMesForm;
  A.quitarExcepcionUI = quitarExcepcionUI;
  A.renombrarForm = renombrarForm;
  A.editarNotaForm = editarNotaForm;
  A.abrirEdicion = abrirEdicion;
  A.cancelarEdicion = cancelarEdicion;
  A.deshacerBorrado = deshacerBorrado;
  A.borrarMovimiento = borrarMovimiento;
  A.borrarNota = borrarNota;
  A.borrarCuenta = borrarCuenta;
  A.borrarCategoria = borrarCategoria;
  A.guardarCuenta = guardarCuenta;
  A.guardarSaldo = guardarSaldo;
  A.guardarCategoria = guardarCategoria;
  A.guardarPresupuesto = guardarPresupuesto;
  A.guardarNota = guardarNota;
  A.moverFeriadoForm = moverFeriadoForm;
  A.agregarFeriadoForm = agregarFeriadoForm;
  A.restaurarFeriadoUI = restaurarFeriadoUI;
  A.quitarFeriadoUI = quitarFeriadoUI;
  A.descargarCopiaDanada = descargarCopiaDanada;
  A.exportar = exportar;
  A.reiniciar = reiniciar;
  A.importarArchivo = importarArchivo;
  A.abrirCifrado = abrirCifrado;
  A.cancelarImportacion = cancelarImportacion;
  A.descargarCifrado = descargarCifrado;
  A.exportarICS = exportarICS;
})();
