'use strict';

/**
 * Refeicoes (turnos) servidas pelo RU. Cada bloco de horario pertence a uma delas,
 * e o aluno pode ter UMA reserva ativa por refeicao por dia (RF006 por turno).
 * A ordem da lista e a ordem do dia.
 */
const { RequisicaoInvalidaError } = require('./erros/AppErros');

const REFEICOES = [
  // titulo: prefixo dos blocos gerados pela grade (aparece nas telas)
  { id: 'MERENDA_MANHA', nome: 'Merenda da manha', titulo: 'Merenda da manhã' },
  { id: 'ALMOCO', nome: 'Almoco', titulo: 'Almoço' },
  { id: 'MERENDA_TARDE', nome: 'Merenda da tarde', titulo: 'Merenda da tarde' },
  { id: 'JANTAR', nome: 'Janta', titulo: 'Janta' },
];
const IDS_REFEICAO = REFEICOES.map((r) => r.id);
/** Blocos criados sem informar a refeicao (e todos os blocos antigos) sao de almoco */
const REFEICAO_PADRAO = 'ALMOCO';

/** Valida e normaliza (aceita minusculas); `campo` aparece na mensagem de erro */
function validarRefeicao(valor, campo = 'refeicao') {
  const v = typeof valor === 'string' ? valor.trim().toUpperCase() : valor;
  if (!IDS_REFEICAO.includes(v)) {
    throw new RequisicaoInvalidaError(`${campo} deve ser um de: ${IDS_REFEICAO.join(', ')}`);
  }
  return v;
}

function nomeRefeicao(id) {
  const r = REFEICOES.find((x) => x.id === id);
  return r ? r.nome : id;
}

function tituloRefeicao(id) {
  const r = REFEICOES.find((x) => x.id === id);
  return r ? r.titulo : id;
}

module.exports = { REFEICOES, IDS_REFEICAO, REFEICAO_PADRAO, validarRefeicao, nomeRefeicao, tituloRefeicao };
