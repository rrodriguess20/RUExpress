'use strict';

const { AuthService } = require('../../application/AuthService');
const { NaoAutorizadoError, AcessoNegadoError } = require('../../domain/erros/AppErros');

const auth = new AuthService();

/**
 * Exige login: header `Authorization: Bearer <token>` (token vindo de POST /api/auth/login).
 * Em caso de sucesso, `req.usuario` = { id, nome, email, tipo, criado_em } (lido do banco a cada requisicao).
 */
async function autenticar(req, res, next) {
  try {
    const cabecalho = req.header('authorization');
    if (!cabecalho) throw new NaoAutorizadoError('Token nao informado. Envie o header Authorization: Bearer <token>.');
    const partes = cabecalho.trim().split(/\s+/);
    if (partes.length !== 2 || partes[0].toLowerCase() !== 'bearer') {
      throw new NaoAutorizadoError('Header Authorization deve estar no formato: Bearer <token>.');
    }
    req.token = partes[1];
    req.usuario = await auth.autenticarToken(partes[1]);
    next();
  } catch (err) { next(err); }
}

/** Exige que o usuario logado tenha um dos perfis informados (usar depois de `autenticar`). */
function exigirTipo(...tipos) {
  return (req, res, next) => {
    if (!req.usuario || !tipos.includes(req.usuario.tipo)) {
      return next(new AcessoNegadoError(
        `Acesso negado: esta rota exige perfil ${tipos.join(' ou ')} (seu perfil: ${req.usuario ? req.usuario.tipo : 'nenhum'}).`,
      ));
    }
    next();
  };
}

module.exports = { autenticar, exigirTipo };
