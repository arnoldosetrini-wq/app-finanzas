// Pantalla Cuentas: saldos, saldo inicial y alta de cuentas.
(function () {
  'use strict';

  var A = window.App = window.App || {};
  var L = window.Logica;
  var S = A.S;
  var esc = A.esc, fmt = A.fmt;

  function vistaCuentas() {
    var r = L.resumenCuentas(S.estado);

    var filas = S.estado.cuentas.map(function (c) {
      var saldoActual = A.buscar(r.cuentas, c.id).saldo;
      var enUso = L.cuentaEnUso(S.estado, c.id);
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

  A.vistaCuentas = vistaCuentas;
})();
