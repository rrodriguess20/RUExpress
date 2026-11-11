'use strict';

const { ConfiguracaoService } = require('../../application/ConfiguracaoService');

const service = new ConfiguracaoService();

/** Configuracoes da cozinha (somente perfil COZINHA, aplicado nas rotas) */
class ConfiguracaoController {
  constructor() {
    this.obterAntecedenciaReserva = this.obterAntecedenciaReserva.bind(this);
    this.definirAntecedenciaReserva = this.definirAntecedenciaReserva.bind(this);
  }

  /** Quanto tempo antes do bloco o aluno ja pode reservar */
  async obterAntecedenciaReserva(req, res, next) {
    try {
      const minutos = await service.obterAntecedenciaReservaMinutos();
      res.json({ status: 'OK', minutos });
    } catch (err) { next(err); }
  }

  /** Altera a antecedencia das reservas (0 = aceita a qualquer momento antes do fim do bloco) */
  async definirAntecedenciaReserva(req, res, next) {
    try {
      const minutos = await service.definirAntecedenciaReservaMinutos(req.body.minutos);
      res.json({ status: 'OK', mensagem: 'Antecedencia das reservas atualizada.', minutos });
    } catch (err) { next(err); }
  }
}

module.exports = { ConfiguracaoController };
