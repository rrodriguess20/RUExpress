'use strict';

const { query } = require('../db/pool');

/** camelCase da API -> coluna do banco (lista branca usada no UPDATE dinamico) */
const COLUNAS = {
  data: 'data',
  descricao: 'descricao',
  pratoPrincipal: 'prato_principal',
  acompanhamento: 'acompanhamento',
  bebida: 'bebida',
  opcaoVegetariana: 'opcao_vegetariana',
};

class CardapioRepository {
  /** RF001 */
  async buscarPorData(data) {
    const r = await query('SELECT * FROM cardapios WHERE data = $1', [data]);
    return r.rows[0] || null;
  }

  async buscarPorId(id) {
    const r = await query('SELECT * FROM cardapios WHERE id = $1', [id]);
    return r.rows[0] || null;
  }

  /**
   * Lista com filtro de periodo (inclusivo), ordem por data e paginacao.
   * `ordem` so pode ser 'asc' ou 'desc' (validado no service; aqui e
   * reforcado porque entra no SQL como texto, nao como parametro).
   */
  async listar({ de, ate, ordem = 'asc', limite, deslocamento }) {
    const dir = ordem === 'desc' ? 'DESC' : 'ASC';
    const condicoes = [];
    const params = [];
    if (de) { params.push(de); condicoes.push(`data >= $${params.length}`); }
    if (ate) { params.push(ate); condicoes.push(`data <= $${params.length}`); }
    const where = condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : '';

    const total = await query(`SELECT COUNT(*) AS total FROM cardapios ${where}`, params);
    const itens = await query(
      `SELECT * FROM cardapios ${where} ORDER BY data ${dir} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limite, deslocamento],
    );
    return { itens: itens.rows, total: Number(total.rows[0].total) };
  }

  /** CREATE - lanca erro 23505 (unique_violation) se a data ja tiver cardapio */
  async criar({ data, descricao, pratoPrincipal, acompanhamento, bebida, opcaoVegetariana }) {
    const r = await query(
      `INSERT INTO cardapios (data, descricao, prato_principal, acompanhamento, bebida, opcao_vegetariana)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [data, descricao, pratoPrincipal ?? null, acompanhamento ?? null, bebida ?? null, opcaoVegetariana ?? null],
    );
    return r.rows[0];
  }

  /**
   * UPDATE - altera SO as chaves presentes em `mudancas` (undefined e ignorado;
   * null limpa a coluna). Devolve a linha atualizada ou null se o id nao existe.
   */
  async atualizar(id, mudancas) {
    const sets = [];
    const params = [];
    for (const [chave, coluna] of Object.entries(COLUNAS)) {
      if (mudancas[chave] === undefined) continue;
      params.push(mudancas[chave]);
      sets.push(`${coluna} = $${params.length}`);
    }
    if (sets.length === 0) return this.buscarPorId(id);
    params.push(id);
    const r = await query(`UPDATE cardapios SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`, params);
    return r.rows[0] || null;
  }

  /**
   * Salvar por data (endpoint legado RF020): cria ou atualiza.
   * Na atualizacao, campo nao enviado (null/undefined) mantem o valor atual.
   *
   * Detalhe: o Postgres valida NOT NULL na linha do INSERT ANTES de resolver
   * o ON CONFLICT. Como descricao e NOT NULL, ela vai como '' no VALUES
   * quando nao enviada; no caminho de atualizacao o COALESCE($2, ...) abaixo
   * continua usando o parametro original (nulo) e preserva o valor atual.
   */
  async upsert({ data, descricao, pratoPrincipal, acompanhamento, bebida, opcaoVegetariana }) {
    const r = await query(
      `INSERT INTO cardapios (data, descricao, prato_principal, acompanhamento, bebida, opcao_vegetariana)
       VALUES ($1, COALESCE($2::text, ''), $3, $4, $5, $6)
       ON CONFLICT (data) DO UPDATE SET
         descricao          = COALESCE($2, cardapios.descricao),
         prato_principal    = COALESCE($3, cardapios.prato_principal),
         acompanhamento     = COALESCE($4, cardapios.acompanhamento),
         bebida             = COALESCE($5, cardapios.bebida),
         opcao_vegetariana  = COALESCE($6, cardapios.opcao_vegetariana)
       RETURNING *`,
      [data, descricao ?? null, pratoPrincipal ?? null, acompanhamento ?? null, bebida ?? null, opcaoVegetariana ?? null],
    );
    return r.rows[0];
  }

  /** Quantas reservas dependem deste cardapio (exclusao apaga em cascata) */
  async contarReservas(id) {
    const r = await query('SELECT COUNT(*) AS total FROM reservas WHERE cardapio_id = $1', [id]);
    return Number(r.rows[0].total);
  }

  /** DELETE / RF022 - remove o cardapio (cascateia para reservas e controle_fluxo) */
  async remover(id) {
    await query('DELETE FROM cardapios WHERE id = $1', [id]);
  }
}

module.exports = { CardapioRepository };
