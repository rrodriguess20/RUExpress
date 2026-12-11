'use strict';

const express = require('express');
const cors = require('cors');
const { rateLimit } = require('express-rate-limit');

const { config } = require('./config');

const { CardapioController } = require('./presentation/controllers/CardapioController');
const { BlocoController } = require('./presentation/controllers/BlocoController');
const { BlocoHorarioController } = require('./presentation/controllers/BlocoHorarioController');
const { UsuarioController } = require('./presentation/controllers/UsuarioController');
const { ReservaController } = require('./presentation/controllers/ReservaController');
const { ValidacaoController } = require('./presentation/controllers/ValidacaoController');
const { AuthController } = require('./presentation/controllers/AuthController');
const { ConfiguracaoController } = require('./presentation/controllers/ConfiguracaoController');
const { DashboardController } = require('./presentation/controllers/DashboardController');
const { errorHandler, notFound } = require('./presentation/middlewares/errorHandler');
const { buildRoutes } = require('./presentation/routes');
const { testarConexao } = require('./infrastructure/db/pool');

/**
 * Monta a aplicacao Express.
 *
 * Fase atual do projeto: os controllers ja fazem consultas reais ao
 * Postgres (Supabase) atraves dos repositorios em
 * src/infrastructure/repositories/. Ainda nao ha uma camada de Dominio ou
 * Aplicacao separada (as regras de negocio estao dentro dos controllers por
 * enquanto) - isso pode ser extraido depois sem mudar o contrato da API.
 */
function createApp() {
  const app = express();
  const origens = config.corsOrigin === '*' ? '*' : config.corsOrigin.split(',').map((o) => o.trim());
  app.use(cors({ origin: origens }));
  app.use(express.json({ limit: '1mb' }));

  // Limita tentativas de login e de cadastro por IP (protecao contra forca bruta e cadastro em massa)
  const limiteAuth = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { status: 'ERRO', mensagem: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' },
  });
  app.use('/api/auth/login', limiteAuth);
  app.use('/api/auth/registrar', limiteAuth);

  const cardapioController = new CardapioController();
  const blocoController = new BlocoController();
  const blocoHorarioController = new BlocoHorarioController();
  const usuarioController = new UsuarioController();
  const reservaController = new ReservaController();
  const validacaoController = new ValidacaoController();
  const authController = new AuthController();
  const configuracaoController = new ConfiguracaoController();
  const dashboardController = new DashboardController();

  app.use('/api', buildRoutes({
    cardapioController,
    blocoController,
    blocoHorarioController,
    usuarioController,
    reservaController,
    validacaoController,
    authController,
    configuracaoController,
    dashboardController,
  }));

  app.get('/health', (req, res) => res.json({ status: 'OK', mensagem: 'Servidor no ar.' }));

  /** Checa se a conexao com o Postgres (Supabase) esta funcionando */
  app.get('/health/db', async (req, res) => {
    try {
      const agora = await testarConexao();
      res.json({ status: 'OK', mensagem: 'Conexao com o banco esta funcionando.', horaDoBanco: agora });
    } catch (err) {
      res.status(503).json({ status: 'ERRO', mensagem: 'Nao foi possivel conectar ao banco.', detalhe: err.message });
    }
  });

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
