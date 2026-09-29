'use strict';

const { config } = require('./config');
const { createApp } = require('./app');

const app = createApp();

app.listen(config.port, () => {
  // eslint-disable-next-line no-console
  console.log(`Servidor RU Express (esqueleto da API) rodando em http://localhost:${config.port}`);
  // eslint-disable-next-line no-console
  console.log('Nenhuma regra de negocio implementada ainda - os endpoints respondem "OK" para validar o contrato da API.');
});
