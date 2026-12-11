'use strict';

const { ConfiguracaoService } = require('../../application/ConfiguracaoService');

const { ConfiguracaoRefeicaoService } = require('../../application/ConfiguracaoRefeicaoService');

const service = new ConfiguracaoService();
const refeicaoService = new ConfiguracaoRefeicaoService();

/** Configuracoes da cozinha (somente perfil COZINHA, aplicado nas rotas) */
class ConfiguracaoController {
  constructor() {
    this.obterAntecedenciaReserva = this.obterAntecedenciaReserva.bind(this);
    this.definirAntecedenciaReserva = this.definirAntecedenciaReserva.bind(this);
    this.obterRefeicoes = this.obterRefeicoes.bind(this);
    this.definirRefeicoes = this.definirRefeicoes.bind(this);
  }

  /** Quais refeicoes o RU serve e se a opcao vegetariana esta habilitada */
  async obterRefeicoes(req, res, next) {
    try {
      res.json({ status: 'OK', ...(await refeicaoService.obter()) });
    } catch (err) { next(err); }
  }

  async definirRefeicoes(req, res, next) {
    try {
      const configuracao = await refeicaoService.salvar(req.body ?? {});
      res.json({ status: 'OK', mensagem: 'Configuracao das refeicoes salva.', ...configuracao });
    } catch (err) { next(err); }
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
