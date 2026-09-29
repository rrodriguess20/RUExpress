'use strict';

const { respostaOk } = require('../utils/respostaPadrao');

/**
 * Controller de cardapio.
 * Endpoints ainda sem a camada de Aplicacao/Dominio: cada metodo so
 * confirma que recebeu a requisicao corretamente.
 */
class CardapioController {
  constructor() {
    this.obter = this.obter.bind(this);
    this.editar = this.editar.bind(this);
  }

  /** RF001 - exibir o cardapio do dia */
  obter(req, res) {
    respostaOk(res, {
      rf: 'RF001',
      mensagem: 'Endpoint de consulta do cardapio do dia esta funcionando.',
      entrada: { data: req.query.data },
    });
  }

  /** RF020 - editar o cardapio do dia (itens e opcao vegetariana) */
  editar(req, res) {
    respostaOk(res, {
      rf: 'RF020',
      mensagem: 'Endpoint de edicao do cardapio do dia esta funcionando.',
      entrada: req.body,
    });
  }
}

module.exports = { CardapioController };
