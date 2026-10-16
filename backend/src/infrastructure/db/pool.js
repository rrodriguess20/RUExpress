'use strict';

const { Pool } = require('pg');
const { config } = require('../../config');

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
