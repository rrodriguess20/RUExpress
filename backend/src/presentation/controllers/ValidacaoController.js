'use strict';

const { respostaOk } = require('../utils/respostaPadrao');

/**
 * Controller de validacao de QR Code / codigo e concessao de encaixe.
 * Ainda sem a camada de Aplicacao/Dominio: cada metodo so confirma que
 * recebeu a requisicao corretamente.
 */
class ValidacaoController {
  constructor() {
    this.validar = this.validar.bind(this);
    this.confirmar = this.confirmar.bind(this);
    this.conceder = this.conceder.bind(this);
  }

  /** RF013/RF014/RF015 - validar codigo lido por QR Code ou digitado manualmente */
  validar(req, res) {
    respostaOk(res, {
      rf: 'RF013/RF014/RF015',
      mensagem: 'Endpoint de validacao de codigo esta funcionando.',
      entrada: req.body,
    });
  }

  /** RF016 - confirmar a entrada do aluno (liberar na portaria) */
  confirmar(req, res) {
    respostaOk(res, {
      rf: 'RF016',
      mensagem: 'Endpoint de confirmacao de entrada esta funcionando.',
      entrada: req.body,
    });
  }

  /** RF019 - conceder um encaixe */
  conceder(req, res) {
    respostaOk(res, {
      status: 201,
      rf: 'RF019',
      mensagem: 'Endpoint de concessao de encaixe esta funcionando.',
      entrada: req.body,
    });
  }
}

module.exports = { ValidacaoController };
