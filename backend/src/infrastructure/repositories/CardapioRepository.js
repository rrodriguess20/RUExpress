'use strict';

const { query } = require('../db/pool');

class CardapioRepository {
  /** RF001 */
  async buscarPorData(data) {
    const r = await query('SELECT * FROM cardapios WHERE data = $1', [data]);
    return r.rows[0] || null;
  }

  /** RF020 - cria ou atualiza o cardapio do dia (um registro por data) */
  async upsert({ data, descricao }) {
    const r = await query(
      `INSERT INTO cardapios (data, descricao) VALUES ($1,$2)
       ON CONFLICT (data) DO UPDATE SET descricao = EXCLUDED.descricao
       RETURNING *`,
      [data, descricao]
    );
    return r.rows[0];
  }

  /** RF022 - remove o cardapio do dia (cascateia para reservas/controle_fluxo) */
  async remover(id) {
    await query('DELETE FROM cardapios WHERE id = $1', [id]);
  }
}

module.exports = { CardapioRepository };
