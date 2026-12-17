// Arranque: carga los datos y las preferencias, dibuja la primera pantalla y registra el modo sin conexión.
(function () {
  'use strict';

  var A = window.App = window.App || {};
  var S = A.S;

  S.estado = A.cargarEstado();
  S.prefs = A.cargarPrefs();
  S.borrador = A.borradorNuevo();

  A.render();

  // Se pide al navegador que no borre los datos de la app cuando le falte espacio.
  // El resultado se muestra en Ajustes, en la sección Respaldo.
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persisted()
      .then(function (ya) { return ya || navigator.storage.persist(); })
      .then(function (ok) { S.persistente = !!ok; })
      .catch(function () { S.persistente = null; });
  }

  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(function (e) {
      console.warn('Sin modo sin conexión:', e);
    });
  }
})();
