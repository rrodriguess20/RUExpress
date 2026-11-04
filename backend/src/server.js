'use strict';

const { config } = require('./config');
const { createApp } = require('./app');
const { AuthService } = require('./application/AuthService');

const app = createApp();

app.listen(config.port, async () => {
  // eslint-disable-next-line no-console
  console.log(`Servidor RU Express rodando em http://localhost:${config.port}`);
  try {
    if (await new AuthService().garantirCozinhaInicial()) {
      // eslint-disable-next-line no-console
      console.log(`Conta inicial da cozinha criada: ${config.seedCozinha.email}`);
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Nao foi possivel criar a conta inicial da cozinha:', err.message);
  }
});
