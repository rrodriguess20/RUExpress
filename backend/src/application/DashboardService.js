'use strict';

const { DashboardRepository } = require('../infrastructure/repositories/DashboardRepository');
const { ReservaRepository } = require('../infrastructure/repositories/ReservaRepository');
const { dataLocalISO, agoraLocalSQL } = require('../domain/janelaReserva');
const { RequisicaoInvalidaError } = require('../domain/erros/AppErros');
const { config } = require('../config');

const REGEX_DATA = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DIAS_PERIODO = 366;

/** Valida YYYY-MM-DD e se a data existe de fato (rejeita 2026-02-31) */
function validarData(valor, campo) {
  if (typeof valor !== 'string' || !REGEX_DATA.test(valor)) {
    throw new RequisicaoInvalidaError(`${campo} deve estar no formato YYYY-MM-DD`);
  }
  const [a, m, d] = valor.split('-').map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    throw new RequisicaoInvalidaError(`${campo} nao e uma data valida: ${valor}`);
  }
  return dt;
}

const percentual = (parte, total) => (total > 0 ? Math.round((parte / total) * 1000) / 10 : 0);

/**
 * Desperdicio estimado (RF023/RF032): nao ha pesagem de sobras no banco, entao e uma ESTIMATIVA.
 * Por dia: faltas que nao foram compensadas por encaixe (o encaixe reaproveita a refeicao de uma falta).
 * O peso usa uma media configuravel por refeicao (PESO_MEDIO_REFEICAO_G, padrao 450 g).
 */
const desperdicioDoDia = (linha) => Math.max(linha.faltas - linha.encaixes, 0);

class DashboardService {
  constructor({
    repositorio = new DashboardRepository(),
    reservaRepositorio = new ReservaRepository(),
    opcoes = config.dashboard,
    relogio = () => new Date(),
  } = {}) {
    this.repositorio = repositorio;
    this.reservaRepositorio = reservaRepositorio;
    this.opcoes = opcoes;
    this.relogio = relogio;
  }

  /** Resolve e valida o periodo. Sem datas = hoje (horario do servidor); so uma delas = periodo de um dia. */
  resolverPeriodo({ dataInicio, dataFim } = {}) {
    const hoje = dataLocalISO(this.relogio());
    const inicio = dataInicio || dataFim || hoje;
    const fim = dataFim || dataInicio || hoje;
    const dtInicio = validarData(inicio, 'dataInicio');
    const dtFim = validarData(fim, 'dataFim');
    if (dtInicio > dtFim) throw new RequisicaoInvalidaError('dataInicio deve ser anterior ou igual a dataFim.');
    const dias = Math.round((dtFim - dtInicio) / 86400000) + 1;
    if (dias > MAX_DIAS_PERIODO) {
      throw new RequisicaoInvalidaError(`O periodo pode ter no maximo ${MAX_DIAS_PERIODO} dias (pedido: ${dias}).`);
    }
    return { dataInicio: inicio, dataFim: fim, dias };
  }

  /** RF017, RF018, RF023 - indicadores consolidados, serie diaria e distribuicao por bloco */
  async obterDashboard(filtros) {
    const periodo = this.resolverPeriodo(filtros);
    const { pesoMedioRefeicaoG, limiteDesperdicioCriticoPct } = this.opcoes;

    // Reservas cujo bloco ja terminou sem entrada passam a EXPIRADA (falta) antes de contar
    await this.reservaRepositorio.expirarVencidas(agoraLocalSQL(this.relogio()));

    const [linhasDia, linhasBloco] = await Promise.all([
      this.repositorio.porDia(periodo.dataInicio, periodo.dataFim),
      this.repositorio.porBloco(periodo.dataInicio, periodo.dataFim),
    ]);

    const serieDiaria = linhasDia.map((l) => ({
      data: l.data,
      reservas: l.reservas,
      atendidos: l.atendidos,
      faltas: l.faltas,
      pendentes: l.pendentes,
      canceladas: l.canceladas,
      encaixes: l.encaixes,
      desperdicioEstimado: desperdicioDoDia(l),
    }));

    const soma = (campo) => serieDiaria.reduce((total, d) => total + d[campo], 0);
    const reservasPlanejadas = linhasDia.reduce((total, l) => total + l.reservas_planejadas, 0);
    const totais = {
      reservas: soma('reservas'),
      reservasPlanejadas,
      atendidos: soma('atendidos'),
      faltas: soma('faltas'),
      pendentes: soma('pendentes'),
      canceladas: soma('canceladas'),
      encaixes: soma('encaixes'),
      // Um encaixe so compensa falta do mesmo dia
      faltasCobertasPorEncaixe: linhasDia.reduce((t, l) => t + Math.min(l.faltas, l.encaixes), 0),
    };
    // Comparecimento: das reservas cujo bloco ja terminou (atendidos + faltas), quantas vieram
    totais.taxaComparecimentoPct = percentual(totais.atendidos, totais.atendidos + totais.faltas);

    const refeicoes = soma('desperdicioEstimado');
    const desperdicioPct = percentual(refeicoes, reservasPlanejadas);
    const desperdicioEstimado = {
      refeicoes,
      percentual: desperdicioPct,
      pesoKg: Math.round((refeicoes * pesoMedioRefeicaoG) / 100) / 10,
      pesoMedioRefeicaoG,
      limiteCriticoPct: limiteDesperdicioCriticoPct,
      critico: desperdicioPct > limiteDesperdicioCriticoPct,
      observacao: 'Estimativa: faltas nao compensadas por encaixe x peso medio por refeicao. Nao e pesagem real de sobras.',
    };

    const porBloco = linhasBloco.map((l) => ({
      blocoId: l.bloco_id,
      titulo: l.titulo,
      horarioInicio: l.horario_inicio.slice(0, 5),
      horarioFim: l.horario_fim.slice(0, 5),
      ativo: l.ativo,
      capacidadeTotal: l.capacidade_total,
      reservas: l.reservas,
      atendidos: l.atendidos,
      faltas: l.faltas,
      pendentes: l.pendentes,
      encaixes: l.encaixes,
      ocupacaoPct: percentual(l.reservas, l.capacidade_total),
      comparecimentoPct: percentual(l.atendidos, l.atendidos + l.faltas),
    }));

    return {
      periodo: { ...periodo, diasComCardapio: linhasDia.length },
      geradoEm: this.relogio().toISOString(),
      totais,
      desperdicioEstimado,
      serieDiaria,
      porBloco,
    };
  }
}

module.exports = { DashboardService };
