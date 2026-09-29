'use strict';

const { config } = require('../../config');

class AuthController {
  constructor() {
    this.login = this.login.bind(this);
  }

  /** RF012 - autenticacao da cozinha/portaria (comparacao simples, sem hash ainda) */
  login(req, res) {
    const { senha } = req.body;
    if (senha !== config.cozinhaSenha) {
      return res.status(401).json({ status: 'ERRO', mensagem: 'Senha incorreta.' });
    }
    res.json({ status: 'OK', mensagem: 'Autenticado com sucesso.', autenticado: true });
  }
}

module.exports = { AuthController };
