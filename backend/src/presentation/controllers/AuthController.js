'use strict';

const bcrypt = require('bcryptjs');
const { UsuarioRepository } = require('../../infrastructure/repositories/UsuarioRepository');

const usuarioRepository = new UsuarioRepository();

class AuthController {
  constructor() {
    this.login = this.login.bind(this);
    this.registrar = this.registrar.bind(this);
  }

  /** RF012 - login real contra a tabela usuarios (email + senha) */
  async login(req, res, next) {
    try {
      const { email, senha } = req.body;
      const usuario = await usuarioRepository.buscarPorEmail(email);
      if (!usuario) return res.status(401).json({ status: 'ERRO', mensagem: 'Usuario nao encontrado.' });

      const senhaOk = await bcrypt.compare(senha, usuario.senha_hash);
      if (!senhaOk) return res.status(401).json({ status: 'ERRO', mensagem: 'Senha incorreta.' });

      res.json({
        status: 'OK',
        mensagem: 'Autenticado com sucesso.',
        usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, tipo: usuario.tipo },
      });
    } catch (err) { next(err); }
  }

  /**
   * Endpoint de apoio (nao e um RF do documento original) para criar um
   * usuario de teste no Postman, ja que reservas.usuario_id e obrigatorio
   * (FK NOT NULL) e nao ha tela de cadastro ainda.
   */
  async registrar(req, res, next) {
    try {
      const { nome, email, senha, tipo } = req.body;
      const senhaHash = await bcrypt.hash(senha, 10);
      const usuario = await usuarioRepository.criar({ nome, email, senhaHash, tipo });
      res.status(201).json({ status: 'OK', mensagem: 'Usuario criado.', usuario });
    } catch (err) {
      if (err.code === '23505') { // unique_violation (email duplicado)
        return res.status(409).json({ status: 'ERRO', mensagem: 'Ja existe um usuario com este email.' });
      }
      next(err);
    }
  }
}

module.exports = { AuthController };
