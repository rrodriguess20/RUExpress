'use strict';

// Entrada do backend na Vercel (funcao serverless). Localmente continua valendo `backend/src/server.js`.

// As regras de janela de reserva usam o horario local do servidor, e a Vercel roda em UTC.
process.env.TZ = process.env.APP_TZ || 'America/Fortaleza';

// Frontend e API ficam no mesmo dominio; em producao o backend exige uma origem explicita no CORS.
if (!process.env.CORS_ORIGIN && process.env.VERCEL_PROJECT_PRODUCTION_URL) {
  process.env.CORS_ORIGIN = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
}

const { createApp } = require('../backend/src/app');

const app = createApp();
// Atras do proxy da Vercel: sem isto o limite de tentativas de login seria um so para todos os usuarios
app.set('trust proxy', 1);

module.exports = app;
