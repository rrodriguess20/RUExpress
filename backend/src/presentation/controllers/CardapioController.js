'use strict';

const { CardapioRepository } = require('../../infrastructure/repositories/CardapioRepository');

const cardapioRepository = new CardapioRepository();

/** Texto de resumo gerado a partir dos campos estruturados (usado so quando descricao nao e enviada na criacao) */
function comporDescricao({ pratoPrincipal, acompanhamento, bebida }) {
  return [
    pratoPrincipal && `Prato principal: ${pratoPrincipal}`,
    acompanhamento && `Acompanhamento: ${acompanhamento}`,
    bebida && `Bebida: ${bebida}`,
  ].filter(Boolean).join('. ');
}

class CardapioController {
  constructor() {
    this.obter = this.obter.bind(this);
    this.editar = this.editar.bind(this);
  }

  /** RF001 - exibir o cardapio do dia */
  async obter(req, res, next) {
    try {
      const cardapio = await cardapioRepository.buscarPorData(req.query.data);
      if (!cardapio) {
        return res.status(404).json({ status: 'ERRO', mensagem: 'Nao ha cardapio cadastrado para esta data.' });
      }
      res.json({ status: 'OK', cardapio });
    } catch (err) { next(err); }
  }

  /**
   * RF020 - editar (ou criar) o cardapio do dia.
   * Corpo: { data, descricao?, pratoPrincipal?, acompanhamento?, bebida? }
   *  - ao menos um dos quatro campos de texto deve vir (garantido pela validacao da rota);
   *  - na CRIACAO, se descricao nao vier, ela e montada a partir dos demais campos;
   *  - na ATUALIZACAO, campo ausente mantem o valor atual (inclusive a descricao).
   */
  async editar(req, res, next) {
    try {
      const { data, descricao, pratoPrincipal, acompanhamento, bebida } = req.body;

      let descricaoFinal = descricao;
      if (descricaoFinal === undefined || descricaoFinal === null) {
        const existente = await cardapioRepository.buscarPorData(data);
        if (!existente) descricaoFinal = comporDescricao({ pratoPrincipal, acompanhamento, bebida });
      }

      const cardapio = await cardapioRepository.upsert({
        data, descricao: descricaoFinal, pratoPrincipal, acompanhamento, bebida,
      });
      res.json({ status: 'OK', mensagem: 'Cardapio salvo com sucesso.', cardapio });
    } catch (err) { next(err); }
  }
}

module.exports = { CardapioController };
