'use strict';

require('dotenv').config();

/**
 * Configuracao central da aplicacao.
 * Nesta etapa (esqueleto da API) so existem as variaveis minimas para o
 * servidor subir e para o middleware de autenticacao da cozinha funcionar.
 * Conforme as camadas de Dominio/Aplicacao/Infraestrutura forem
 * implementadas, novas variaveis (banco de dados, etc.) entram aqui.
 */
const config = {
  port: process.env.PORT || 3000,
  cozinhaSenha: process.env.COZINHA_SENHA || 'ru123',
  corsOrigin: process.env.CORS_ORIGIN || '*',
};

module.exports = { config };
