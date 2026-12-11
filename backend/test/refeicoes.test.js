'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { REFEICOES, IDS_REFEICAO, REFEICAO_PADRAO, validarRefeicao, nomeRefeicao, tituloRefeicao } = require('../src/domain/refeicoes');
const { RequisicaoInvalidaError } = require('../src/domain/erros/AppErros');

test('quatro refeicoes na ordem do dia', () => {
  assert.deepEqual(IDS_REFEICAO, ['MERENDA_MANHA', 'ALMOCO', 'MERENDA_TARDE', 'JANTAR']);
  assert.equal(REFEICOES.length, 4);
});

test('refeicao padrao e o almoco (blocos antigos continuam sendo de almoco)', () => {
  assert.equal(REFEICAO_PADRAO, 'ALMOCO');
});

test('validarRefeicao aceita minusculas e espacos', () => {
  assert.equal(validarRefeicao(' merenda_tarde '), 'MERENDA_TARDE');
  assert.equal(validarRefeicao('ALMOCO'), 'ALMOCO');
});

test('validarRefeicao recusa valores fora da lista com 400', () => {
  for (const v of ['CEIA', '', null, 1, undefined, {}]) {
    assert.throws(() => validarRefeicao(v), RequisicaoInvalidaError);
  }
});

test('mensagem de erro cita o campo e as opcoes', () => {
  assert.throws(() => validarRefeicao('x', 'filtro'), /filtro deve ser um de: MERENDA_MANHA, ALMOCO, MERENDA_TARDE, JANTAR/);
});

test('nome e titulo de cada refeicao', () => {
  assert.equal(nomeRefeicao('MERENDA_MANHA'), 'Merenda da manha');
  assert.equal(tituloRefeicao('ALMOCO'), 'Almoço');
  assert.equal(nomeRefeicao('OUTRA'), 'OUTRA');
});
