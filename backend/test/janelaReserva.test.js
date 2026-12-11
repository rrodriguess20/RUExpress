'use strict';

/**
 * Regras de horario das reservas: entrada so durante o bloco e expiracao depois que ele termina.
 * Rode com: npm test
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { estadoEntrada, agoraLocalSQL } = require('../src/domain/janelaReserva');

const bloco = { horario_inicio: '18:00:00', horario_fim: '18:30:00' };
const DIA = '2026-11-24';
const em = (hora) => new Date(`${DIA}T${hora}`);

test('antes do inicio do bloco a entrada ainda nao e liberada', () => {
  assert.equal(estadoEntrada(bloco, DIA, em('17:59:59')).estado, 'NAO_INICIOU');
});

test('no inicio e durante o bloco a entrada e valida', () => {
  assert.equal(estadoEntrada(bloco, DIA, em('18:00:00')).estado, 'DENTRO');
  assert.equal(estadoEntrada(bloco, DIA, em('18:15:00')).estado, 'DENTRO');
  assert.equal(estadoEntrada(bloco, DIA, em('18:29:59')).estado, 'DENTRO');
});

test('ao terminar o bloco (18:30) a reserva fica encerrada, sem entrada', () => {
  assert.equal(estadoEntrada(bloco, DIA, em('18:30:00')).estado, 'ENCERRADO');
  assert.equal(estadoEntrada(bloco, DIA, em('19:05:00')).estado, 'ENCERRADO');
  assert.equal(estadoEntrada(bloco, DIA, em('23:59:00')).estado, 'ENCERRADO');
});

test('a data de servico define o dia: no dia seguinte o mesmo horario ja passou', () => {
  const proximoDia = new Date('2026-11-25T18:10:00');
  assert.equal(estadoEntrada(bloco, DIA, proximoDia).estado, 'ENCERRADO');
});

test('agoraLocalSQL usa o horario local no formato aceito pelo banco', () => {
  assert.equal(agoraLocalSQL(new Date(2026, 10, 24, 9, 5, 7)), '2026-11-24 09:05:07');
  assert.match(agoraLocalSQL(), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
});
