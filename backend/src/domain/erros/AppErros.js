'use strict';

/**
 * Erros de negocio/requisicao. Carregam o status HTTP que o errorHandler
 * deve devolver, para que a camada de Aplicacao possa sinalizar "o que deu
 * errado" sem conhecer detalhes do Express.
 */
class AppError extends Error {
  constructor(mensagem, status, detalhes) {
    super(mensagem);
    this.name = this.constructor.name;
    this.status = status;
    this.detalhes = detalhes;
  }
}

/** 400 - dado enviado pelo cliente e invalido */
class RequisicaoInvalidaError extends AppError {
  constructor(mensagem, detalhes) { super(mensagem, 400, detalhes); }
}

/** 401 - nao autenticado (sem token, token invalido/expirado, credenciais erradas) */
class NaoAutorizadoError extends AppError {
  constructor(mensagem, detalhes) { super(mensagem, 401, detalhes); }
}

/** 403 - autenticado, mas o perfil nao pode fazer isso */
class AcessoNegadoError extends AppError {
  constructor(mensagem, detalhes) { super(mensagem, 403, detalhes); }
}

/** 404 - recurso nao existe */
class NaoEncontradoError extends AppError {
  constructor(mensagem, detalhes) { super(mensagem, 404, detalhes); }
}

/** 409 - conflito com o estado atual (duplicidade, dependencias, ...) */
class ConflitoError extends AppError {
  constructor(mensagem, detalhes) { super(mensagem, 409, detalhes); }
}

module.exports = {
  AppError, RequisicaoInvalidaError, NaoAutorizadoError, AcessoNegadoError, NaoEncontradoError, ConflitoError,
};
