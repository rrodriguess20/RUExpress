'use strict';

const { CardapioRepository } = require('../../infrastructure/repositories/CardapioRepository');

const cardapioRepository = new CardapioRepository();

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

  /** RF020 - editar (ou criar) o cardapio do dia */
  async editar(req, res, next) {
    try {
      const { data, descricao } = req.body;
      const cardapio = await cardapioRepository.upsert({ data, descricao });
      res.json({ status: 'OK', mensagem: 'Cardapio salvo com sucesso.', cardapio });
    } catch (err) { next(err); }
  }
}

module.exports = { CardapioController };
