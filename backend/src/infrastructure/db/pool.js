'use strict';

const { Pool, types } = require('pg');
const { config } = require('../../config');

// Colunas DATE (OID 1082) voltam como texto 'YYYY-MM-DD'. Por padrao o `pg`
// converte para Date no fuso do servidor, o que faz '2026-10-20' sair como
// '2026-10-20T03:00:00.000Z' no Brasil - confuso para uma API "por dia".
types.setTypeParser(1082, (valor) => valor);

/**
 * Pool de conexoes com o Postgres (Supabase).
 * O Supabase exige SSL; em desenvolvimento local (ex.: banco Postgres na
 * sua maquina) o SSL normalmente nao e usado, entao isso e controlado pela
 * variavel DB_SSL no .env (veja .env.example).
 */
const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: config.dbSsl ? { rejectUnauthorized: false } : false,
});

pool.on('error', (err) => {
  // eslint-disable-next-line no-console
  console.error('Erro inesperado no pool de conexoes do Postgres:', err.message);
});

/** Executa uma query usando o pool. Centralizado aqui para log/instrumentacao futura. */
async function query(texto, parametros) {
  return pool.query(texto, parametros);
}

/** Verifica se a conexao com o banco esta de pe (usado no /health). */
async function testarConexao() {
  const resultado = await pool.query('SELECT NOW() AS agora');
  return resultado.rows[0].agora;
}

module.exports = { pool, query, testarConexao };
