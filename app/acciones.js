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

  function marcarRealizado(id) {
    var m = A.buscar(S.estado.movimientos, id);
    if (!m) return;
    m.estado = 'realizado';
    m.fecha = L.hoyISO(); // la fecha real de pago o cobro es hoy
    if (A.guardar()) {
      S.aviso = { tipo: 'ok', texto: fmt(m.monto) + ' marcado como realizado hoy.' };
    }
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
      area: L.AREAS.indexOf(area) === -1 ? 'personal' : area
    });
    if (A.guardar()) S.aviso = { tipo: 'ok', texto: 'Categoría agregada.' };
    A.render();
  }

  function guardarPresupuesto(f) {
    var c = A.buscar(S.estado.categorias, f.getAttribute('data-id'));
    if (!c) return;
    c.presupuesto = L.parseMonto(f.elements.presupuesto.value);
    if (A.guardar()) {
      S.aviso = {
        tipo: 'ok',
        texto: c.presupuesto
          ? 'Presupuesto de ' + c.nombre + ': ' + fmt(c.presupuesto) + ' por mes.'
          : 'Quitado el presupuesto de ' + c.nombre + '.'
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

  function exportar(formato) {
    var hoy = L.hoyISO();
    if (formato === 'json') {
      A.descargar('finanzas-respaldo-' + hoy + '.json', L.exportarJSON(S.estado), 'application/json');
    } else {
      A.descargar('movimientos-' + hoy + '.csv', L.exportarCSV(S.estado), 'text/csv;charset=utf-8');
    }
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

  // Lee un archivo de respaldo elegido en Ajustes. Pide confirmación antes de reemplazar los datos.
  function importarArchivo(input) {
    var lector = new FileReader();
    lector.onload = function () {
      try {
        var nuevo = L.importarJSON(String(lector.result));
        if (!confirm('Esto reemplaza los datos actuales por los del respaldo. ¿Continuar?')) {
          input.value = '';
          return;
        }
        descargarRespaldoPrevio('finanzas-antes-de-importar-');
        S.estado = nuevo;
        S.deshacer = null;
        if (A.guardar()) S.aviso = { tipo: 'ok', texto: 'Respaldo importado.' };
      } catch (e) {
        S.aviso = { tipo: 'error', texto: 'No se pudo importar: ' + e.message };
      }
      A.render();
    };
    lector.readAsText(input.files[0]);
  }

  A.guardarMovimiento = guardarMovimiento;
  A.marcarRealizado = marcarRealizado;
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
})();
