'use strict';

const { AuthService } = require('../../application/AuthService');

const service = new AuthService();

/** Controller de autenticacao: so traduz HTTP <-> AuthService. */
class AuthController {
  constructor() {
    for (const m of ['login', 'registrar', 'me', 'logout']) this[m] = this[m].bind(this);
  }

  /** RF012 - login por e-mail e senha (todos os perfis); devolve o token Bearer */
  async login(req, res, next) {
    try {
      const resultado = await service.login(req.body ?? {});
      res.json({ status: 'OK', mensagem: 'Autenticado com sucesso.', ...resultado });
    } catch (err) { next(err); }
  }

  /** Auto-cadastro de aluno (COZINHA/PORTARIA sao criados em POST /api/cozinha/usuarios) */
  async registrar(req, res, next) {
    try {
      const usuario = await service.registrar(req.body ?? {});
      res.status(201).json({ status: 'OK', mensagem: 'Usuario criado.', usuario });
    } catch (err) { next(err); }
  }

  /** Logout: revoga o token usado nesta requisicao */
  async logout(req, res, next) {
    try {
      await service.revogarToken(req.token);
      res.json({ status: 'OK', mensagem: 'Sessao encerrada.' });
    } catch (err) { next(err); }
  }

  /** Quem sou eu: dados do usuario do token */
  async me(req, res) {
    res.json({ status: 'OK', usuario: req.usuario });
  }
}

module.exports = { AuthController };
