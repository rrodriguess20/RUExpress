'use strict';

const express = require('express');
const cors = require('cors');

const { config } = require('./config');

const { CardapioController } = require('./presentation/controllers/CardapioController');
const { BlocoController } = require('./presentation/controllers/BlocoController');
const { ReservaController } = require('./presentation/controllers/ReservaController');
const { ValidacaoController } = require('./presentation/controllers/ValidacaoController');
const { AuthController } = require('./presentation/controllers/AuthController');
const { errorHandler, notFound } = require('./presentation/middlewares/errorHandler');
const { buildRoutes } = require('./presentation/routes');

/**
 * Monta a aplicacao Express.
 *
 * ATENCAO - fase atual do projeto ("esqueleto da API"): os controllers
 * ainda NAO chamam nenhuma camada de Aplicacao, Dominio ou Infraestrutura
 * (essas pastas serao criadas nas proximas etapas). Cada endpoint apenas
 * confirma que recebeu a requisicao e devolve um "OK", para validar rotas,
 * middlewares e o contrato de entrada/saida de cada RF no Postman antes de
 * implementar a logica de negocio de fato.
 */
function createApp() {
  const app = express();
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json());

  const cardapioController = new CardapioController();
  const blocoController = new BlocoController();
  const reservaController = new ReservaController();
  const validacaoController = new ValidacaoController();
  const authController = new AuthController();

  app.use('/api', buildRoutes({
    cardapioController,
    blocoController,
    reservaController,
    validacaoController,
    authController,
  }));

  app.get('/health', (req, res) => res.json({ status: 'OK', mensagem: 'Servidor no ar.' }));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
