'use strict';

require('dotenv').config();

/**
 * Configuracao central da aplicacao.
 * Variaveis de ambiente: porta, CORS, banco de dados, segredo/validade do
 * token de login (JWT) e conta inicial da cozinha.
 */
const crypto = require('crypto');

// Segredo usado para assinar os tokens de login (JWT). Em producao e obrigatorio;
// em desenvolvimento, se faltar, gera um aleatorio (os tokens deixam de valer quando o servidor reinicia).
let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET e obrigatorio em producao.');
  jwtSecret = crypto.randomBytes(32).toString('hex');
  // eslint-disable-next-line no-console
  console.warn('[aviso] JWT_SECRET nao definido: usando um segredo temporario (logins expiram ao reiniciar o servidor).');
}

// CORS: em producao a origem precisa estar listada (nada de '*'); aceita varias separadas por virgula.
const corsOrigin = process.env.CORS_ORIGIN || '*';
if (process.env.NODE_ENV === 'production' && (corsOrigin === '*' || !corsOrigin)) {
  throw new Error('CORS_ORIGIN deve listar as origens permitidas em producao (nao use *).');
}

const config = {
  port: process.env.PORT || 3000,
  jwtSecret,
  jwtExpira: process.env.JWT_EXPIRA || '8h',
  // Conta inicial da cozinha, criada na subida do servidor se ainda nao existir nenhum usuario COZINHA.
  seedCozinha: {
    nome: process.env.SEED_COZINHA_NOME || 'Administrador da Cozinha',
    email: process.env.SEED_COZINHA_EMAIL,
    senha: process.env.SEED_COZINHA_SENHA,
  },
  corsOrigin,
  // Conexao com o Postgres (Supabase). Veja .env.example para o formato.
  databaseUrl: process.env.DATABASE_URL,
  // Supabase exige SSL; deixe true para Supabase e false para Postgres local.
  dbSsl: (process.env.DB_SSL || 'true') === 'true',
  // Dashboard administrativo (RF023/RF032)
  dashboard: {
    // Peso medio de uma refeicao, usado so para estimar desperdicio em kg
    pesoMedioRefeicaoG: Number(process.env.PESO_MEDIO_REFEICAO_G) || 450,
    // Acima deste % de desperdicio estimado o painel mostra alerta
    limiteDesperdicioCriticoPct: Number(process.env.LIMITE_DESPERDICIO_CRITICO_PCT) || 10,
  },
};

module.exports = { config };
