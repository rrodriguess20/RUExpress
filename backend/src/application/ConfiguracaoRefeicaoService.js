'use strict';

const { ConfiguracaoRefeicaoRepository } = require('../infrastructure/repositories/ConfiguracaoRefeicaoRepository');
const { RequisicaoInvalidaError } = require('../domain/erros/AppErros');
const { validarRefeicao, IDS_REFEICAO } = require('../domain/refeicoes');

function exigirBooleano(valor, campo) {
  if (valor !== undefined && typeof valor !== 'boolean') throw new RequisicaoInvalidaError(`${campo} deve ser true ou false`);
  return valor;
}

/** Configuracao das refeicoes servidas pelo RU e da opcao vegetariana */
class ConfiguracaoRefeicaoService {
  constructor(repositorio = new ConfiguracaoRefeicaoRepository()) {
    this.repo = repositorio;
  }

  /** @returns {{refeicoes: object[], vegetarianoHabilitado: boolean}} */
  async obter() {
    const refeicoes = await this.repo.listar();
    return { refeicoes, vegetarianoHabilitado: refeicoes.some((r) => r.aceita_vegetariano) };
  }

  /** Ids das refeicoes ativas, na ordem do dia */
  async idsAtivas() {
    return (await this.repo.listar()).filter((r) => r.ativo).map((r) => r.tipo_refeicao);
  }

  /** Mapa { tipo_refeicao: { ativo, aceitaVegetariano } } para consultas rapidas */
  async mapa() {
    return Object.fromEntries((await this.repo.listar()).map(
      (r) => [r.tipo_refeicao, { ativo: r.ativo, aceitaVegetariano: r.aceita_vegetariano }]
    ));
  }

  /**
   * Body: { refeicoes: [{ tipoRefeicao, ativo?, aceitaVegetariano? }], vegetarianoHabilitado? }
   * `vegetarianoHabilitado` e o interruptor geral: vale para as quatro refeicoes.
   */
  async salvar(body = {}) {
    const lista = body.refeicoes ?? [];
    if (!Array.isArray(lista)) throw new RequisicaoInvalidaError('refeicoes deve ser uma lista');
    const geral = exigirBooleano(body.vegetarianoHabilitado, 'vegetarianoHabilitado');
    if (lista.length === 0 && geral === undefined) {
      throw new RequisicaoInvalidaError('Informe refeicoes e/ou vegetarianoHabilitado');
    }

    const mudancas = new Map();
    for (const item of lista) {
      const tipoRefeicao = validarRefeicao(item?.tipoRefeicao, 'tipoRefeicao');
      mudancas.set(tipoRefeicao, {
        tipoRefeicao,
        ativo: exigirBooleano(item.ativo, 'ativo'),
        aceitaVegetariano: exigirBooleano(item.aceitaVegetariano, 'aceitaVegetariano'),
      });
    }
    if (geral !== undefined) {
      for (const tipoRefeicao of IDS_REFEICAO) {
        mudancas.set(tipoRefeicao, { ...mudancas.get(tipoRefeicao), tipoRefeicao, aceitaVegetariano: geral });
      }
    }

    const atual = await this.repo.listar();
    const algumaAtiva = atual.some((r) => mudancas.get(r.tipo_refeicao)?.ativo ?? r.ativo);
    if (!algumaAtiva) throw new RequisicaoInvalidaError('Deixe ao menos uma refeicao ativa.');

    await this.repo.salvar([...mudancas.values()]);
    return this.obter();
  }
}

module.exports = { ConfiguracaoRefeicaoService };
