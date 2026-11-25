'use strict';

const { query } = require('../db/pool');

class BlocoRepository {
  /** RF021 (reinterpretado) - cria um bloco de horario (template reutilizavel por dia) */
  async criar({ titulo, horarioInicio, horarioFim, capacidadeMaxima, ativo = true }) {
    const r = await query(
      `INSERT INTO blocos_horario (titulo, horario_inicio, horario_fim, capacidade_maxima, ativo)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [titulo, horarioInicio, horarioFim, capacidadeMaxima, ativo]
    );
    return r.rows[0];
  }

  /** CRUD - lista todos os blocos (ativos e inativos), com filtro opcional por `ativo` */
  async listar({ ativo } = {}) {
    const r = ativo === undefined
      ? await query('SELECT * FROM blocos_horario ORDER BY horario_inicio, id')
      : await query('SELECT * FROM blocos_horario WHERE ativo = $1 ORDER BY horario_inicio, id', [ativo]);
    return r.rows;
  }

  /** CRUD - altera so as chaves presentes em `mudancas`; devolve a linha ou null se o id nao existe */
  async atualizar(id, mudancas) {
    const colunas = {
      titulo: 'titulo', horarioInicio: 'horario_inicio', horarioFim: 'horario_fim',
      capacidadeMaxima: 'capacidade_maxima', ativo: 'ativo',
    };
    const sets = [];
    const params = [];
    for (const [chave, coluna] of Object.entries(colunas)) {
      if (mudancas[chave] === undefined) continue;
      params.push(mudancas[chave]);
      sets.push(`${coluna} = $${params.length}`);
    }
    if (sets.length === 0) return this.buscarPorId(id);
    params.push(id);
    const r = await query(`UPDATE blocos_horario SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`, params);
    return r.rows[0] || null;
  }

  /**
   * RF021 - cria a grade inteira numa unica instrucao SQL (atomica).
   * Com `substituir`, desativa os blocos ativos antes de criar os novos.
   */
  async gerarGrade({ abertura, duracao, quantidade, capacidade, substituir }) {
    const r = await query(
      `WITH desativados AS (
         UPDATE blocos_horario SET ativo = false WHERE ativo = true AND $5::boolean RETURNING id
       )
       INSERT INTO blocos_horario (titulo, horario_inicio, horario_fim, capacidade_maxima, ativo)
       SELECT 'Bloco ' || (i + 1),
              ($1::time + make_interval(mins => i * $2::int)),
              ($1::time + make_interval(mins => (i + 1) * $2::int)),
              $3::int,
              true
         FROM generate_series(0, $4::int - 1) AS i
       RETURNING *`,
      [abertura, duracao, capacidade, quantidade, substituir]
    );
    return r.rows;
  }

  /** Quantas reservas (de qualquer dia/status) apontam para o bloco */
  async contarReservas(id) {
    const r = await query('SELECT COUNT(*) AS total FROM reservas WHERE bloco_id = $1', [id]);
    return Number(r.rows[0].total);
  }

  async remover(id) {
    await query('DELETE FROM blocos_horario WHERE id = $1', [id]);
  }

  async buscarPorId(id) {
    const r = await query('SELECT * FROM blocos_horario WHERE id = $1', [id]);
    return r.rows[0] || null;
  }

  async listarAtivos() {
    const r = await query('SELECT * FROM blocos_horario WHERE ativo = true ORDER BY horario_inicio');
    return r.rows;
  }

  /** RF002/RF003/RF017 - blocos ativos com ocupacao calculada para um cardapio (dia) especifico */
  async listarComOcupacao(cardapioId) {
    const r = await query(
      `SELECT b.*,
              COUNT(res.id) FILTER (WHERE res.status IN ('CONFIRMADA', 'UTILIZADA')) AS vagas_ocupadas
         FROM blocos_horario b
         LEFT JOIN reservas res ON res.bloco_id = b.id AND res.cardapio_id = $1
        WHERE b.ativo = true
        GROUP BY b.id
        ORDER BY b.horario_inicio`,
      [cardapioId]
    );
    return r.rows.map((b) => ({
      ...b,
      vagas_ocupadas: Number(b.vagas_ocupadas),
      vagas_restantes: b.capacidade_maxima - Number(b.vagas_ocupadas),
    }));
  }
}

module.exports = { BlocoRepository };
