'use strict';

const { AppError } = require('../../domain/erros/AppErros');

/** Rota nao encontrada (404 em JSON, para facilitar leitura no Postman) */
function notFound(req, res) {
  res.status(404).json({ status: 'ERRO', mensagem: `Rota nao encontrada: ${req.method} ${req.originalUrl}` });
}

/** Erros de negocio (AppError) viram a resposta HTTP indicada por eles; o resto e 500 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      status: 'ERRO',
      mensagem: err.message,
      ...(err.detalhes && { detalhes: err.detalhes }),
    });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ status: 'ERRO', mensagem: 'JSON invalido no corpo da requisicao.' });
  }
  // eslint-disable-next-line no-console
  console.error(err);
  return res.status(500).json({ status: 'ERRO', mensagem: 'Erro interno do servidor.' });
}

module.exports = { errorHandler, notFound };
