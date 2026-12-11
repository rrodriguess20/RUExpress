'use strict';

const { query } = require('../db/pool');

/** Tabela chave/valor com as configuracoes da cozinha (ex.: antecedencia das reservas) */
class ConfiguracaoRepository {
  async buscar(chave) {
    const r = await query('SELECT valor FROM configuracoes WHERE chave = $1', [chave]);
    return r.rows[0] ? r.rows[0].valor : null;
  }

  async salvar(chave, valor) {
    await query(
      `INSERT INTO configuracoes (chave, valor, atualizado_em)
       VALUES ($1, $2, CURRENT_TIMESTAMP)
       ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor, atualizado_em = CURRENT_TIMESTAMP`,
      [chave, String(valor)]
    );
  }
}

module.exports = { ConfiguracaoRepository };
