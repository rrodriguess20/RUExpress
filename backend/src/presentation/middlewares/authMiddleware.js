'use strict';

const { config } = require('../../config');

/**
 * RF012 - exige senha (header x-cozinha-senha) para acessar as rotas da
 * cozinha e da portaria. Comparacao simples com a variavel de ambiente
 * COZINHA_SENHA - o hash/autenticacao definitiva fica para a camada de
 * Infraestrutura quando ela for implementada.
 */
function autenticacaoCozinha(req, res, next) {
  const senha = req.header('x-cozinha-senha');
  if (!senha) {
    return res.status(401).json({ status: 'ERRO', mensagem: 'Senha nao informada no header x-cozinha-senha.' });
  }
  if (senha !== config.cozinhaSenha) {
    return res.status(401).json({ status: 'ERRO', mensagem: 'Senha incorreta.' });
  }
  next();
}

module.exports = { autenticacaoCozinha };
