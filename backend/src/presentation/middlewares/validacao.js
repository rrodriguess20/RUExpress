'use strict';

const REGEX_DATA = /^\d{4}-\d{2}-\d{2}$/;
const vazio = (v) => v === undefined || v === null || v === '';

/**
 * Confere se os campos minimos esperados (query/body) foram enviados na
 * requisicao, antes de chegar ao controller. Nao valida regra de negocio
 * (isso fica para a camada de Dominio, ainda nao implementada) - so
 * confirma que o cliente (Postman, por enquanto) esta mandando o que o
 * endpoint espera receber.
 * @param {{query?: string[], body?: string[], algumDe?: string[], textos?: string[]}} regras
 *   - algumDe: ao menos um destes campos do body precisa vir preenchido
 *   - textos: se vierem no body, precisam ser string
 */
function validar({ query = [], body = [], algumDe = [], textos = [] } = {}) {
  return (req, res, next) => {
    const faltando = [
      ...query.filter((c) => vazio(req.query[c])).map((c) => `query.${c}`),
      ...body.filter((c) => vazio((req.body || {})[c])),
    ];
    if (faltando.length) {
      return res.status(400).json({
        status: 'ERRO',
        mensagem: `Campos obrigatorios ausentes: ${faltando.join(', ')}`,
      });
    }
    if (algumDe.length && algumDe.every((c) => vazio((req.body || {})[c]))) {
      return res.status(400).json({
        status: 'ERRO',
        mensagem: `Informe ao menos um dos campos: ${algumDe.join(', ')}`,
      });
    }
    const naoTexto = textos.filter((c) => {
      const v = (req.body || {})[c];
      return v !== undefined && v !== null && typeof v !== 'string';
    });
    if (naoTexto.length) {
      return res.status(400).json({ status: 'ERRO', mensagem: `Campos devem ser texto: ${naoTexto.join(', ')}` });
    }
    const dataRecebida = req.query.data || (req.body || {}).data;
    if (dataRecebida && !REGEX_DATA.test(dataRecebida)) {
      return res.status(400).json({ status: 'ERRO', mensagem: 'data deve estar no formato YYYY-MM-DD' });
    }
    next();
  };
}

module.exports = { validar };
