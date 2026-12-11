'use strict';

const { CardapioService } = require('../../application/CardapioService');

const service = new CardapioService();

/**
 * Controller do cardapio: traduz HTTP <-> CardapioService. Nao tem regra de
 * negocio nem SQL; erros do service (AppError) sobem para o errorHandler.
 */
class CardapioController {
  constructor() {
    for (const m of ['obter', 'editar', 'listar', 'obterSemana', 'salvarSemana', 'obterPorId', 'criar', 'substituir', 'atualizar', 'excluir']) {
      this[m] = this[m].bind(this);
    }
  }

  /** RF001 - cardapios de uma data (aluno): ?data=[&tipoRefeicao=] */
  async obter(req, res, next) {
    try {
      res.json({ status: 'OK', ...(await service.obterPorData(req.query.data, req.query.tipoRefeicao)) });
    } catch (err) { next(err); }
  }

  /** RF020 (legado) - cria ou atualiza o cardapio de uma data */
  async editar(req, res, next) {
    try {
      const cardapio = await service.salvarPorData(req.body ?? {});
      res.json({ status: 'OK', mensagem: 'Cardapio salvo com sucesso.', cardapio });
    } catch (err) { next(err); }
  }

  /** READ lista: GET /cardapios?dataInicio=&dataFim= (periodo, max. 31 dias) ou ?de=&ate=&pagina=&limite=&ordem= (antigo) */
  async listar(req, res, next) {
    try {
      // Consulta por periodo (dataInicio/dataFim, ou nada = semana atual): so refeicoes ativas
      const legado = ['de', 'ate', 'pagina', 'limite', 'ordem', 'tipoRefeicao'].some((c) => req.query[c] !== undefined);
      const porPeriodo = req.query.dataInicio !== undefined || req.query.dataFim !== undefined;
      // Sem nenhum filtro, a rota do aluno traz a semana atual; a da cozinha mantem a lista completa de antes
      if (!legado && (porPeriodo || req.usuario?.tipo !== 'COZINHA')) return res.json({ status: 'OK', ...(await service.obterPeriodo(req.query)) });

      // Formato antigo (de/ate/paginacao). Sem usuario = rota do aluno: so as refeicoes ativas.
      const resultado = await service.listar(req.query, { somenteAtivas: req.usuario?.tipo !== 'COZINHA' });
      res.json({ status: 'OK', ...resultado });
    } catch (err) { next(err); }
  }

  /** Grade semanal: GET /cardapios/semana?dataInicio= */
  async obterSemana(req, res, next) {
    try {
      res.json({ status: 'OK', ...(await service.obterSemana(req.query.dataInicio)) });
    } catch (err) { next(err); }
  }

  /** Salva a semana inteira: POST /cardapios/semana */
  async salvarSemana(req, res, next) {
    try {
      const resultado = await service.salvarSemana(req.body ?? {});
      res.json({ status: 'OK', mensagem: 'Cardapio da semana salvo.', ...resultado });
    } catch (err) { next(err); }
  }

  /** READ um: GET /cardapios/:id */
  async obterPorId(req, res, next) {
    try {
      res.json({ status: 'OK', cardapio: await service.obterPorId(req.params.id) });
    } catch (err) { next(err); }
  }

  /** CREATE: POST /cardapios */
  async criar(req, res, next) {
    try {
      const cardapio = await service.criar(req.body ?? {});
      res.status(201).json({ status: 'OK', mensagem: 'Cardapio criado com sucesso.', cardapio });
    } catch (err) { next(err); }
  }

  /** UPDATE total: PUT /cardapios/:id */
  async substituir(req, res, next) {
    try {
      const cardapio = await service.substituir(req.params.id, req.body ?? {});
      res.json({ status: 'OK', mensagem: 'Cardapio substituido com sucesso.', cardapio });
    } catch (err) { next(err); }
  }

  /** UPDATE parcial: PATCH /cardapios/:id */
  async atualizar(req, res, next) {
    try {
      const cardapio = await service.atualizar(req.params.id, req.body ?? {});
      res.json({ status: 'OK', mensagem: 'Cardapio atualizado com sucesso.', cardapio });
    } catch (err) { next(err); }
  }

  /** DELETE: DELETE /cardapios/:id[?forcar=true] */
  async excluir(req, res, next) {
    try {
      const forcar = String(req.query.forcar ?? '').toLowerCase() === 'true';
      const { cardapio, reservasRemovidas } = await service.excluir(req.params.id, { forcar });
      res.json({ status: 'OK', mensagem: 'Cardapio excluido com sucesso.', cardapio, reservasRemovidas });
    } catch (err) { next(err); }
  }
}

module.exports = { CardapioController };
