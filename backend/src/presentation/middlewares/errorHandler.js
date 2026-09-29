'use strict';

/** Rota nao encontrada (404 em JSON, para facilitar leitura no Postman) */
function notFound(req, res) {
  res.status(404).json({ status: 'ERRO', mensagem: `Rota nao encontrada: ${req.method} ${req.originalUrl}` });
}

/** Tratamento generico de erros nao esperados (ainda sem erros de dominio, pois ele nao existe nesta etapa) */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ status: 'ERRO', mensagem: 'JSON invalido no corpo da requisicao.' });
  }
  // eslint-disable-next-line no-console
  console.error(err);
  return res.status(500).json({ status: 'ERRO', mensagem: 'Erro interno do servidor.' });
}

module.exports = { errorHandler, notFound };
