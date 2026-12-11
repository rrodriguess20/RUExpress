'use strict';

/**
 * Calculos do dashboard administrativo (RF017, RF018, RF023), com repositorios falsos.
 * Rode com: npm test
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { DashboardService } = require('../src/application/DashboardService');

const linhaDia = (data, campos) => ({
  data, reservas: 0, reservas_planejadas: 0, canceladas: 0, atendidos: 0, faltas: 0, pendentes: 0, encaixes: 0, ...campos,
});

function criarServico(linhasDia = [], linhasBloco = []) {
  const chamadas = { expirar: 0 };
  const servico = new DashboardService({
    repositorio: { porDia: async () => linhasDia, porBloco: async () => linhasBloco },
    reservaRepositorio: { expirarVencidas: async () => { chamadas.expirar += 1; } },
    opcoes: { pesoMedioRefeicaoG: 450, limiteDesperdicioCriticoPct: 10 },
    relogio: () => new Date('2026-12-07T12:00:00'),
  });
  return { servico, chamadas };
}

test('sem datas o periodo e o dia de hoje', () => {
  const { servico } = criarServico();
  assert.deepEqual(servico.resolverPeriodo({}), { dataInicio: '2026-12-07', dataFim: '2026-12-07', dias: 1 });
});

test('periodo invertido, data inexistente ou maior que 366 dias e recusado com 400', () => {
  const { servico } = criarServico();
  for (const filtros of [
    { dataInicio: '2026-12-07', dataFim: '2026-12-01' },
    { dataInicio: '2026-02-31' },
    { dataInicio: '2025-01-01', dataFim: '2026-12-31' },
  ]) {
    assert.throws(() => servico.resolverPeriodo(filtros), (err) => err.status === 400);
  }
});

test('expira as reservas vencidas antes de contar as faltas', async () => {
  const { servico, chamadas } = criarServico();
  await servico.obterDashboard({});
  assert.equal(chamadas.expirar, 1);
});

test('desperdicio estimado = faltas nao cobertas por encaixe, dia a dia', async () => {
  const { servico } = criarServico([
    // dia 1: 2 faltas, 1 encaixe -> 1 refeicao desperdicada
    linhaDia('2026-12-01', { reservas: 10, reservas_planejadas: 9, atendidos: 8, faltas: 2, encaixes: 1 }),
    // dia 2: 0 faltas, 3 encaixes -> encaixe de um dia nao compensa falta de outro
    linhaDia('2026-12-02', { reservas: 5, reservas_planejadas: 2, atendidos: 5, faltas: 0, encaixes: 3 }),
  ]);
  const r = await servico.obterDashboard({ dataInicio: '2026-12-01', dataFim: '2026-12-02' });

  assert.equal(r.desperdicioEstimado.refeicoes, 1);
  assert.equal(r.desperdicioEstimado.percentual, 9.1); // 1 de 11 reservas planejadas
  assert.equal(r.desperdicioEstimado.pesoKg, 0.5); // 1 x 450 g
  assert.equal(r.desperdicioEstimado.critico, false);
  assert.equal(r.totais.faltasCobertasPorEncaixe, 1);
  assert.equal(r.totais.taxaComparecimentoPct, 86.7); // 13 atendidos / (13 + 2)
  assert.deepEqual(r.serieDiaria.map((d) => d.desperdicioEstimado), [1, 0]);
});

test('alerta critico quando o desperdicio passa do limite', async () => {
  const { servico } = criarServico([linhaDia('2026-12-07', { reservas: 10, reservas_planejadas: 10, atendidos: 8, faltas: 2 })]);
  const r = await servico.obterDashboard({});
  assert.equal(r.desperdicioEstimado.percentual, 20);
  assert.equal(r.desperdicioEstimado.critico, true);
});

test('por bloco calcula ocupacao e comparecimento', async () => {
  const { servico } = criarServico([], [{
    bloco_id: 1, titulo: 'Bloco 1', horario_inicio: '11:00:00', horario_fim: '11:30:00', ativo: true,
    capacidade_total: 80, reservas: 40, atendidos: 30, faltas: 10, pendentes: 0, encaixes: 2,
  }]);
  const [bloco] = (await servico.obterDashboard({})).porBloco;
  assert.equal(bloco.horarioInicio, '11:00');
  assert.equal(bloco.ocupacaoPct, 50);
  assert.equal(bloco.comparecimentoPct, 75);
});
