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
  // Conexao com o Postgres (Supabase). Veja .env.example para o formato.
  databaseUrl: process.env.DATABASE_URL,
  // Supabase exige SSL; deixe true para Supabase e false para Postgres local.
  dbSsl: (process.env.DB_SSL || 'true') === 'true',
};

module.exports = { config };
