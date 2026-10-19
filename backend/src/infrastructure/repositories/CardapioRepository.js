'use strict';

const { query } = require('../db/pool');

class CardapioRepository {
  /** RF001 */
  async buscarPorData(data) {
    const r = await query('SELECT * FROM cardapios WHERE data = $1', [data]);
    return r.rows[0] || null;
  }

  /**
   * RF020 - cria ou atualiza o cardapio do dia (um registro por data).
   * Na ATUALIZACAO, campo nao enviado (undefined) mantem o valor que ja
   * estava no banco - assim da para editar so a bebida, por exemplo, sem
   * apagar o prato principal. Na CRIACAO, campo nao enviado fica NULL.
   *
   * Detalhe: o Postgres valida NOT NULL na linha do INSERT ANTES de resolver
   * o ON CONFLICT. Como descricao e NOT NULL, ela vai como '' no VALUES
   * quando nao enviada; no caminho de atualizacao o COALESCE($2, ...) abaixo
   * continua usando o parametro original (nulo) e preserva o valor atual.
   */
  async upsert({ data, descricao, pratoPrincipal, acompanhamento, bebida }) {
    const r = await query(
      `INSERT INTO cardapios (data, descricao, prato_principal, acompanhamento, bebida)
       VALUES ($1, COALESCE($2::text, ''), $3, $4, $5)
       ON CONFLICT (data) DO UPDATE SET
         descricao       = COALESCE($2, cardapios.descricao),
         prato_principal = COALESCE($3, cardapios.prato_principal),
         acompanhamento  = COALESCE($4, cardapios.acompanhamento),
         bebida          = COALESCE($5, cardapios.bebida)
       RETURNING *`,
      [data, descricao ?? null, pratoPrincipal ?? null, acompanhamento ?? null, bebida ?? null]
    );
    return r.rows[0];
  }

  /** RF022 - remove o cardapio do dia (cascateia para reservas/controle_fluxo) */
  async remover(id) {
    await query('DELETE FROM cardapios WHERE id = $1', [id]);
  }
}

module.exports = { CardapioRepository };
