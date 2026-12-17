// @ts-check
/*
 * Respaldo cifrado con contraseña. No toca la pantalla.
 * Sirve en el navegador (window.Cifrado) y en Node 18+ (para las pruebas), sin librerías:
 * PBKDF2 con SHA-256 deriva la clave desde la contraseña, y AES-GCM cifra.
 * Si la contraseña se olvida, el respaldo no se puede abrir: no hay forma de recuperarlo.
 */
(function (raiz) {
  'use strict';

  var FORMATO = 'finanzas-cifrado';
  var VERSION = 1;
  var ITERACIONES = 600000;
  // Límites al leer un archivo: evitan que un archivo raro deje la app trabada.
  var ITER_MIN = 100000;
  var ITER_MAX = 10000000;
  var CLAVE_MINIMA = 8;

  function sutil() {
    var c = raiz.crypto;
    if (!c || !c.subtle) {
      throw new Error('Este navegador no permite cifrar. Usá el respaldo sin cifrar o actualizá el navegador.');
    }
    return c;
  }

  /** @param {Uint8Array} bytes */
  function aBase64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }

  /** @param {string} b64 */
  function deBase64(b64) {
    var s = atob(b64);
    var bytes = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
    return bytes;
  }

  /**
   * @param {string} clave
   * @param {Uint8Array} sal
   * @param {number} iteraciones
   */
  function derivarClave(clave, sal, iteraciones) {
    var c = sutil();
    return c.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return c.subtle.deriveKey(
          { name: 'PBKDF2', salt: sal, iterations: iteraciones, hash: 'SHA-256' },
          base,
          { name: 'AES-GCM', length: 256 },
          false,
          ['encrypt', 'decrypt']
        );
      });
  }

  // Errores de la contraseña elegida (vacía si sirve). Se pide dos veces para evitar un error de tipeo.
  /** @param {string} clave @param {string} repetida */
  function validarClave(clave, repetida) {
    var errores = [];
    if (typeof clave !== 'string' || clave.length < CLAVE_MINIMA) {
      errores.push('La contraseña tiene que tener al menos ' + CLAVE_MINIMA + ' caracteres.');
    }
    if (clave !== repetida) errores.push('Las dos contraseñas no coinciden.');
    return errores;
  }

  // Cifra un texto (el respaldo JSON) y devuelve el contenido del archivo cifrado.
  /** @param {string} texto @param {string} clave @returns {Promise<string>} */
  function cifrarTexto(texto, clave) {
    var c;
    try { c = sutil(); } catch (e) { return Promise.reject(e); }
    var sal = c.getRandomValues(new Uint8Array(16));
    var iv = c.getRandomValues(new Uint8Array(12));
    return derivarClave(clave, sal, ITERACIONES).then(function (llave) {
      return c.subtle.encrypt({ name: 'AES-GCM', iv: iv }, llave, new TextEncoder().encode(texto));
    }).then(function (cifrado) {
      return JSON.stringify({
        formato: FORMATO,
        version: VERSION,
        sal: aBase64(sal),
        iv: aBase64(iv),
        iteraciones: ITERACIONES,
        datos: aBase64(new Uint8Array(cifrado))
      }, null, 2);
    });
  }

  // true si el texto de un archivo es un respaldo cifrado de esta app.
  /** @param {string} texto */
  function esRespaldoCifrado(texto) {
    try {
      var o = JSON.parse(texto);
      return !!o && o.formato === FORMATO;
    } catch (e) {
      return false;
    }
  }

  // Descifra el contenido de un archivo cifrado. Rechaza si la contraseña no es la correcta
  // o si el archivo fue modificado (AES-GCM lo detecta).
  /** @param {string} textoArchivo @param {string} clave @returns {Promise<string>} */
  function descifrarTexto(textoArchivo, clave) {
    var o, sal, iv, datos;
    try {
      o = JSON.parse(textoArchivo);
      if (!o || o.formato !== FORMATO) throw new Error('El archivo no es un respaldo cifrado de esta app.');
      if (Number(o.version) > VERSION) {
        throw new Error('Este respaldo cifrado es de una versión más nueva de la app. Actualizá la app para abrirlo.');
      }
      var it = Number(o.iteraciones);
      if (!Number.isInteger(it) || it < ITER_MIN || it > ITER_MAX) throw new Error('El archivo cifrado está dañado.');
      sal = deBase64(String(o.sal));
      iv = deBase64(String(o.iv));
      datos = deBase64(String(o.datos));
      if (sal.length < 8 || iv.length !== 12 || !datos.length) throw new Error('El archivo cifrado está dañado.');
      var iteraciones = it;
    } catch (e) {
      var msg = e instanceof Error && /respaldo|dañado|versión/.test(e.message) ? e.message : 'El archivo cifrado está dañado.';
      return Promise.reject(new Error(msg));
    }
    return derivarClave(clave, sal, iteraciones).then(function (llave) {
      return sutil().subtle.decrypt({ name: 'AES-GCM', iv: iv }, llave, datos);
    }).then(function (plano) {
      return new TextDecoder().decode(plano);
    }, function () {
      throw new Error('La contraseña no es correcta, o el archivo fue modificado.');
    });
  }

  var API = {
    FORMATO: FORMATO,
    ITERACIONES: ITERACIONES,
    CLAVE_MINIMA: CLAVE_MINIMA,
    validarClave: validarClave,
    cifrarTexto: cifrarTexto,
    descifrarTexto: descifrarTexto,
    esRespaldoCifrado: esRespaldoCifrado
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  raiz.Cifrado = API;
})(typeof window !== 'undefined' ? window : globalThis);
