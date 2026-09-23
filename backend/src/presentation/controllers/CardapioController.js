'use strict';

class CardapioController {
  /** @param {import('../../application/CardapioService').CardapioService} cardapioService */
  constructor(cardapioService) {
    this.cardapioService = cardapioService;

    this.obter = this.obter.bind(this);
    this.editar = this.editar.bind(this);
  }

  async obter(req, res, next) {
    try {
      const data = req.query.data;
      const cardapio = await this.cardapioService.obterCardapioDoDia(data);
      if (!cardapio) return res.status(404).json({ erro: 'Cardapio do dia ainda nao definido' });
      res.json(cardapio);
    } catch (err) { next(err); }
  }

  async editar(req, res, next) {
    try {
      const { data, itens, opcaoVegetariana } = req.body;
      const cardapio = await this.cardapioService.editarCardapio(data, { itens, opcaoVegetariana });
      res.json(cardapio);
    } catch (err) { next(err); }
  }
}

module.exports = { CardapioController };
