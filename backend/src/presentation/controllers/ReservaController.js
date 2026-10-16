'use strict';

const { respostaOk } = require('../utils/respostaPadrao');

/**
 * Controller de reservas do aluno.
 * Ainda sem a camada de Aplicacao/Dominio: cada metodo so confirma que
 * recebeu a requisicao corretamente.
 */
class ReservaController {
  constructor() {
    this.reservar = this.reservar.bind(this);
    this.trocar = this.trocar.bind(this);
    this.cancelar = this.cancelar.bind(this);
  }

  /** RF004-RF007 - reservar um bloco (gera codigo e QR Code na versao final) */
  reservar(req, res) {
    respostaOk(res, {
      status: 201,
      rf: 'RF004-RF007',
      mensagem: 'Endpoint de reserva de bloco esta funcionando.',
      entrada: req.body,
    });
  }

  /** RF009 - trocar de bloco */
  trocar(req, res) {
    respostaOk(res, {
      rf: 'RF009',
      mensagem: 'Endpoint de troca de bloco esta funcionando.',
      entrada: req.body,
    });
  }

  /** RF010 - cancelar a reserva */
  cancelar(req, res) {
    respostaOk(res, {
      rf: 'RF010',
      mensagem: 'Endpoint de cancelamento de reserva esta funcionando.',
      entrada: req.body,
    });
  }
}

module.exports = { ReservaController };
