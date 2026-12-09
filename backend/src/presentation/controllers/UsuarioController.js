'use strict';

const { UsuarioService } = require('../../application/UsuarioService');

const service = new UsuarioService();

/** Controller do CRUD de usuarios: so traduz HTTP <-> service. */
class UsuarioController {
  constructor() {
    for (const m of ['listar', 'obterPorId', 'criar', 'importar', 'substituir', 'atualizar', 'excluir']) {
      this[m] = this[m].bind(this);
    }
  }

  /** Importacao em lote: body { conteudo: "<texto do .txt>", tipo?: "ALUNO" } */
  async importar(req, res, next) {
    try {
      const relatorio = await service.importar(req.body.conteudo, req.body.tipo ?? 'ALUNO');
      res.json({ status: 'OK', mensagem: `${relatorio.criados.length} de ${relatorio.total} usuario(s) criado(s).`, ...relatorio });
    } catch (err) { next(err); }
  }

  async listar(req, res, next) {
    try { res.json({ status: 'OK', ...(await service.listar(req.query)) }); } catch (err) { next(err); }
  }

  async obterPorId(req, res, next) {
    try { res.json({ status: 'OK', usuario: await service.obterPorId(req.params.id) }); } catch (err) { next(err); }
  }

  async criar(req, res, next) {
    try {
      const usuario = await service.criar(req.body ?? {});
      res.status(201).json({ status: 'OK', mensagem: 'Usuario criado.', usuario });
    } catch (err) { next(err); }
  }

  async substituir(req, res, next) {
    try {
      const usuario = await service.substituir(req.params.id, req.body ?? {}, { solicitanteId: req.usuario.id });
      res.json({ status: 'OK', mensagem: 'Usuario substituido.', usuario });
    } catch (err) { next(err); }
  }

  async atualizar(req, res, next) {
    try {
      const usuario = await service.atualizar(req.params.id, req.body ?? {}, { solicitanteId: req.usuario.id });
      res.json({ status: 'OK', mensagem: 'Usuario atualizado.', usuario });
    } catch (err) { next(err); }
  }

  async excluir(req, res, next) {
    try {
      const usuario = await service.excluir(req.params.id, { solicitanteId: req.usuario.id });
      res.json({ status: 'OK', mensagem: 'Usuario excluido.', usuario });
    } catch (err) { next(err); }
  }
}

module.exports = { UsuarioController };
