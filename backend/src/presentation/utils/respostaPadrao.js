'use strict';

/**
 * Resposta padrao usada por todos os controllers nesta fase do projeto
 * (esqueleto da API). Cada endpoint ainda NAO tem nenhuma regra de negocio
 * implementada - o objetivo aqui e so provar que a rota, o middleware de
 * autenticacao (quando existir) e o contrato de entrada/saida funcionam,
 * para que o time possa testar tudo no Postman antes de implementar as
 * camadas de Aplicacao, Dominio e Infraestrutura.
 *
 * @param {import('express').Response} res
 * @param {{status?: number, rf?: string, mensagem?: string, entrada?: object}} opcoes
 */
function respostaOk(res, { status = 200, rf, mensagem, entrada } = {}) {
  return res.status(status).json({
    status: 'OK',
    rf: rf || null,
    mensagem: mensagem || 'Endpoint recebido e processado com sucesso (stub - implementacao pendente).',
    entradaRecebida: entrada || null,
  });
}

module.exports = { respostaOk };
