// Arranque: carga los datos y las preferencias, dibuja la primera pantalla y registra el modo sin conexión.
(function () {
  'use strict';

  var A = window.App = window.App || {};
  var S = A.S;

  S.estado = A.cargarEstado();
  S.prefs = A.cargarPrefs();
  S.borrador = A.borradorNuevo();

  A.render();

  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(function (e) {
      console.warn('Sin modo sin conexión:', e);
    });
  }
})();
