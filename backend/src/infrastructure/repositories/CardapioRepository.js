'use strict';

const { query, transacao } = require('../db/pool');
const { REFEICAO_PADRAO } = require('../../domain/refeicoes');

/** camelCase da API -> coluna do banco (lista branca usada nos SQL dinamicos) */
const COLUNAS = {
  data: 'data',
  tipoRefeicao: 'tipo_refeicao',
  descricao: 'descricao',
  pratoPrincipal: 'prato_principal',
  acompanhamento: 'acompanhamento',
  bebida: 'bebida',
  opcaoVegetariana: 'opcao_vegetariana',
  temOpcaoVegetariana: 'tem_opcao_vegetariana',
  pratoVegetariano: 'prato_vegetariano',
};

/** Ordem das refeicoes dentro do dia */
const ORDEM_REFEICAO = "array_position(ARRAY['MERENDA_MANHA','ALMOCO','MERENDA_TARDE','JANTAR']::text[], tipo_refeicao::text)";

/** Colunas e valores das chaves presentes (undefined e ignorado) */
function presentes(dados) {
  const colunas = [];
  const params = [];
  for (const [chave, coluna] of Object.entries(COLUNAS)) {
    if (dados[chave] === undefined) continue;
    colunas.push(coluna);
    params.push(dados[chave]);
  }
  return { colunas, params };
}

class CardapioRepository {
  /** RF001 - cardapio de uma data e refeicao */
  async buscarPorDataTipo(data, tipoRefeicao = REFEICAO_PADRAO) {
    const r = await query('SELECT * FROM cardapios WHERE data = $1 AND tipo_refeicao = $2', [data, tipoRefeicao]);
    return r.rows[0] || null;
  }

  /** Todos os cardapios de um dia, na ordem das refeicoes */
  async listarPorData(data) {
    const r = await query(`SELECT * FROM cardapios WHERE data = $1 ORDER BY ${ORDEM_REFEICAO}`, [data]);
    return r.rows;
  }

  /** Grade semanal: todos os cardapios entre duas datas (inclusive) */
  async listarPorPeriodo(dataInicio, dataFim) {
    const r = await query(
      `SELECT * FROM cardapios WHERE data BETWEEN $1 AND $2 ORDER BY data, ${ORDEM_REFEICAO}`,
      [dataInicio, dataFim],
    );
    return r.rows;
  }

  async buscarPorId(id) {
    const r = await query('SELECT * FROM cardapios WHERE id = $1', [id]);
    return r.rows[0] || null;
  }

  /**
   * Lista com filtro de periodo (inclusivo) e de refeicoes, ordem por data e paginacao.
   * `ordem` so pode ser 'asc' ou 'desc' (validado no service; aqui e
   * reforcado porque entra no SQL como texto, nao como parametro).
   */
  async listar({ de, ate, tipos, ordem = 'asc', limite, deslocamento }) {
    const dir = ordem === 'desc' ? 'DESC' : 'ASC';
    const condicoes = [];
    const params = [];
    if (de) { params.push(de); condicoes.push(`data >= $${params.length}`); }
    if (ate) { params.push(ate); condicoes.push(`data <= $${params.length}`); }
    if (tipos) { params.push(tipos); condicoes.push(`tipo_refeicao = ANY($${params.length}::text[])`); }
    const where = condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : '';

    const total = await query(`SELECT COUNT(*) AS total FROM cardapios ${where}`, params);
    const itens = await query(
      `SELECT * FROM cardapios ${where} ORDER BY data ${dir}, ${ORDEM_REFEICAO}
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limite, deslocamento],
    );
    return { itens: itens.rows, total: Number(total.rows[0].total) };
  }

  /** CREATE - lanca erro 23505 (unique_violation) se (data, refeicao) ja tiver cardapio */
  async criar(dados) {
    const { colunas, params } = presentes(dados);
    const r = await query(
      `INSERT INTO cardapios (${colunas.join(', ')}) VALUES (${colunas.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
      params,
    );
    return r.rows[0];
  }

  /**
   * UPDATE - altera SO as chaves presentes em `mudancas` (undefined e ignorado;
   * null limpa a coluna). Devolve a linha atualizada ou null se o id nao existe.
   */
  async atualizar(id, mudancas) {
    const { colunas, params } = presentes(mudancas);
    if (colunas.length === 0) return this.buscarPorId(id);
    params.push(id);
    const r = await query(
      `UPDATE cardapios SET ${colunas.map((c, i) => `${c} = $${i + 1}`).join(', ')} WHERE id = $${params.length} RETURNING *`,
      params,
    );
    return r.rows[0] || null;
  }

  /**
   * Salvar por data e refeicao (endpoint legado RF020): cria ou atualiza.
   * Na atualizacao, campo nao enviado (null/undefined) mantem o valor atual.
   *
   * Detalhe: o Postgres valida NOT NULL na linha do INSERT ANTES de resolver
   * o ON CONFLICT. Como descricao e NOT NULL, ela vai como '' no VALUES
   * quando nao enviada; no caminho de atualizacao o COALESCE($2, ...) abaixo
   * continua usando o parametro original (nulo) e preserva o valor atual.
   */
  async upsert({
    data, tipoRefeicao = REFEICAO_PADRAO, descricao, pratoPrincipal, acompanhamento, bebida,
    opcaoVegetariana, temOpcaoVegetariana, pratoVegetariano,
  }) {
    const r = await query(
      `INSERT INTO cardapios (data, descricao, prato_principal, acompanhamento, bebida, opcao_vegetariana,
                              tipo_refeicao, tem_opcao_vegetariana, prato_vegetariano)
       VALUES ($1, COALESCE($2::text, ''), $3, $4, $5, $6, $7, COALESCE($8::boolean, false), $9)
       ON CONFLICT (data, tipo_refeicao) DO UPDATE SET
         descricao             = COALESCE($2, cardapios.descricao),
         prato_principal       = COALESCE($3, cardapios.prato_principal),
         acompanhamento        = COALESCE($4, cardapios.acompanhamento),
         bebida                = COALESCE($5, cardapios.bebida),
         opcao_vegetariana     = COALESCE($6, cardapios.opcao_vegetariana),
         tem_opcao_vegetariana = COALESCE($8::boolean, cardapios.tem_opcao_vegetariana),
         prato_vegetariano     = COALESCE($9, cardapios.prato_vegetariano)
       RETURNING *`,
      [data, descricao ?? null, pratoPrincipal ?? null, acompanhamento ?? null, bebida ?? null,
        opcaoVegetariana ?? null, tipoRefeicao, temOpcaoVegetariana ?? null, pratoVegetariano ?? null],
    );
    return r.rows[0];
  }

  /**
   * Grade semanal: cria ou atualiza varios cardapios numa unica transacao (tudo ou nada).
   * Cada item traz `data`, `tipoRefeicao`, `descricao` e os campos a gravar; chave ausente
   * mantem o valor atual e null apaga.
   * @returns {{criados: number, atualizados: number, cardapios: object[]}}
   */
  async upsertLote(itens) {
    return transacao(async (q) => {
      const resultado = { criados: 0, atualizados: 0, cardapios: [] };
      for (const item of itens) {
        const { colunas, params } = presentes(item);
        const mudancas = colunas.filter((c) => c !== 'data' && c !== 'tipo_refeicao');
        const r = await q(
          `INSERT INTO cardapios (${colunas.join(', ')}) VALUES (${colunas.map((_, i) => `$${i + 1}`).join(', ')})
           ON CONFLICT (data, tipo_refeicao) DO UPDATE SET ${mudancas.map((c) => `${c} = EXCLUDED.${c}`).join(', ')}
           RETURNING *, (xmax = 0) AS inserido`,
          params,
        );
        const { inserido, ...cardapio } = r.rows[0];
        resultado[inserido ? 'criados' : 'atualizados'] += 1;
        resultado.cardapios.push(cardapio);
      }
      return resultado;
    });
  }

  /** Quantas reservas dependem deste cardapio (exclusao apaga em cascata) */
  async contarReservas(id) {
    const r = await query('SELECT COUNT(*) AS total FROM reservas WHERE cardapio_id = $1', [id]);
    return Number(r.rows[0].total);
  }

  /** DELETE - remove o cardapio (cascateia para reservas e controle_fluxo) */
  async remover(id) {
    await query('DELETE FROM cardapios WHERE id = $1', [id]);
  }

  /** RF022 - remove todas as refeicoes de um dia */
  async removerPorData(data) {
    await query('DELETE FROM cardapios WHERE data = $1', [data]);
  }
}

module.exports = { CardapioRepository };
