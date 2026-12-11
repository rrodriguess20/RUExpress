'use strict';

const { BlocoRepository } = require('../../infrastructure/repositories/BlocoRepository');
const { CardapioRepository } = require('../../infrastructure/repositories/CardapioRepository');
const { ReservaRepository } = require('../../infrastructure/repositories/ReservaRepository');
const { ConfiguracaoService } = require('../../application/ConfiguracaoService');
const { janelaDoBloco } = require('../../domain/janelaReserva');
const { validarRefeicao, REFEICAO_PADRAO } = require('../../domain/refeicoes');

const blocoRepository = new BlocoRepository();
const cardapioRepository = new CardapioRepository();
const reservaRepository = new ReservaRepository();
const configuracaoService = new ConfiguracaoService();

class BlocoController {
  constructor() {
    this.configurar = this.configurar.bind(this);
    this.grade = this.grade.bind(this);
    this.estimarEspera = this.estimarEspera.bind(this);
    this.encaixesDisponiveis = this.encaixesDisponiveis.bind(this);
    this.zerarDia = this.zerarDia.bind(this);
    this.indicadores = this.indicadores.bind(this);
  }

  /**
   * RF021 - REINTERPRETADO para este schema: blocos_horario sao templates
   * reutilizaveis todo dia (nao existem "por data"), entao este endpoint
   * cria um NOVO bloco de horario (ex.: "11h-11h15", 40 vagas), em vez de
   * configurar blocos so para uma data especifica.
   */
  async configurar(req, res, next) {
    try {
      const { titulo, horarioInicio, horarioFim, capacidadeMaxima } = req.body;
      const refeicao = req.body.refeicao === undefined ? REFEICAO_PADRAO : validarRefeicao(req.body.refeicao);
      const bloco = await blocoRepository.criar({ titulo, horarioInicio, horarioFim, capacidadeMaxima, refeicao });
      res.status(201).json({ status: 'OK', mensagem: 'Bloco de horario criado.', bloco });
    } catch (err) { next(err); }
  }

  /**
   * RF002/RF003/RF017 - grade de blocos com ocupacao calculada para a data informada.
   * O aluno (rota publica) so ve as refeicoes ativas; a cozinha ve todas as que tem cardapio.
   */
  async grade(req, res, next) {
    try {
      const { data } = req.query;
      if ((await cardapioRepository.listarPorData(data)).length === 0) {
        return res.status(404).json({ status: 'ERRO', mensagem: 'Nao ha cardapio (dia) cadastrado para esta data. Cadastre o cardapio primeiro.' });
      }
      const antecedencia = await configuracaoService.obterAntecedenciaReservaMinutos();
      const cozinha = req.usuario?.tipo === 'COZINHA';
      const blocos = (await blocoRepository.listarComOcupacao(data))
        .filter((b) => cozinha || b.refeicao_ativa)
        .map((b) => {
          const janela = janelaDoBloco(b, data, antecedencia);
          return { ...b, janela: { estado: janela.estado, abreEm: janela.abreEm } };
        });
      res.json({ status: 'OK', data, blocos });
    } catch (err) { next(err); }
  }

  /** RF011 - estimativa simples de espera a partir da ocupacao atual do bloco */
  async estimarEspera(req, res, next) {
    try {
      const bloco = await blocoRepository.buscarPorId(req.query.blocoId);
      const cardapio = bloco && await cardapioRepository.buscarPorDataTipo(req.query.data, bloco.refeicao);
      if (!cardapio) return res.status(404).json({ status: 'ERRO', mensagem: 'Cardapio (dia) nao encontrado.' });
      const ocupadas = await reservaRepository.contarOcupacao(req.query.blocoId, cardapio.id);
      res.json({ status: 'OK', blocoId: Number(req.query.blocoId), minutosEstimados: Math.ceil(ocupadas * 1.5) });
    } catch (err) { next(err); }
  }

  /** RF018 - vagas sobrando em blocos ja encerrados (candidatas a encaixe) */
  async encaixesDisponiveis(req, res, next) {
    try {
      if ((await cardapioRepository.listarPorData(req.query.data)).length === 0) {
        return res.status(404).json({ status: 'ERRO', mensagem: 'Cardapio (dia) nao encontrado.' });
      }
      const antecedencia = await configuracaoService.obterAntecedenciaReservaMinutos();
      const blocos = await blocoRepository.listarComOcupacao(req.query.data);
      const total = blocos
        .filter((b) => janelaDoBloco(b, req.query.data, antecedencia).estado === 'ENCERRADA')
        .reduce((soma, b) => soma + Math.max(b.vagas_restantes, 0), 0);
      res.json({ status: 'OK', data: req.query.data, encaixesDisponiveis: total });
    } catch (err) { next(err); }
  }

  /** RF022 - zera o dia: remove os cardapios de todas as refeicoes (cascateia reservas e controle_fluxo) */
  async zerarDia(req, res, next) {
    try {
      await cardapioRepository.removerPorData(req.body.data);
      res.json({ status: 'OK', mensagem: 'Dia zerado (cardapio, reservas e check-ins removidos).' });
    } catch (err) { next(err); }
  }

  /** RF023 - indicadores agregados do dia */
  async indicadores(req, res, next) {
    try {
      if ((await cardapioRepository.listarPorData(req.query.data)).length === 0) {
        return res.status(404).json({ status: 'ERRO', mensagem: 'Cardapio (dia) nao encontrado.' });
      }
      const indicadores = await reservaRepository.indicadores(req.query.data);
      res.json({ status: 'OK', data: req.query.data, ...indicadores });
    } catch (err) { next(err); }
  }
}

module.exports = { BlocoController };
