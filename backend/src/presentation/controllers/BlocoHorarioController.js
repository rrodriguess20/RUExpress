'use strict';

const { BlocoHorarioService } = require('../../application/BlocoHorarioService');

const service = new BlocoHorarioService();

/** Controller do CRUD de blocos de horario: so traduz HTTP <-> service. */
class BlocoHorarioController {
  constructor() {
    for (const m of ['listar', 'obterPorId', 'criar', 'gerarGrade', 'substituir', 'atualizar', 'excluir']) {
      this[m] = this[m].bind(this);
    }
  }

  async listar(req, res, next) {
    try { res.json({ status: 'OK', ...(await service.listar(req.query)) }); } catch (err) { next(err); }
  }

  async obterPorId(req, res, next) {
    try { res.json({ status: 'OK', bloco: await service.obterPorId(req.params.id) }); } catch (err) { next(err); }
  }

  async criar(req, res, next) {
    try {
      const bloco = await service.criar(req.body ?? {});
      res.status(201).json({ status: 'OK', mensagem: 'Bloco de horario criado.', bloco });
    } catch (err) { next(err); }
  }

  /** RF021 - gera a grade do dia (abertura, duracao, quantidade e vagas) */
  async gerarGrade(req, res, next) {
    try {
      const blocos = await service.gerarGrade(req.body ?? {});
      res.status(201).json({ status: 'OK', mensagem: 'Grade de blocos gerada.', blocos });
    } catch (err) { next(err); }
  }

  async substituir(req, res, next) {
    try {
      const bloco = await service.substituir(req.params.id, req.body ?? {});
      res.json({ status: 'OK', mensagem: 'Bloco de horario substituido.', bloco });
    } catch (err) { next(err); }
  }

  async atualizar(req, res, next) {
    try {
      const bloco = await service.atualizar(req.params.id, req.body ?? {});
      res.json({ status: 'OK', mensagem: 'Bloco de horario atualizado.', bloco });
    } catch (err) { next(err); }
  }

  async excluir(req, res, next) {
    try {
      const bloco = await service.excluir(req.params.id);
      res.json({ status: 'OK', mensagem: 'Bloco de horario excluido.', bloco });
    } catch (err) { next(err); }
  }
}

module.exports = { BlocoHorarioController };
