'use strict';

const { query } = require('../db/pool');

class BlocoRepository {
  /** RF021 (reinterpretado) - cria um bloco de horario (template reutilizavel por dia) */
  async criar({ titulo, horarioInicio, horarioFim, capacidadeMaxima, ativo = true, refeicao = 'ALMOCO' }) {
    const r = await query(
      `INSERT INTO blocos_horario (titulo, horario_inicio, horario_fim, capacidade_maxima, ativo, refeicao)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [titulo, horarioInicio, horarioFim, capacidadeMaxima, ativo, refeicao]
    );
    return r.rows[0];
  }

  /** Janela de funcionamento de cada refeicao: do primeiro ao ultimo horario dos blocos ativos */
  async janelasPorRefeicao() {
    const r = await query(
      `SELECT refeicao,
              to_char(MIN(horario_inicio), 'HH24:MI') AS horario_inicio,
              to_char(MAX(horario_fim), 'HH24:MI') AS horario_fim
         FROM blocos_horario WHERE ativo = true GROUP BY refeicao`
    );
    return Object.fromEntries(r.rows.map((x) => [x.refeicao, { horario_inicio: x.horario_inicio, horario_fim: x.horario_fim }]));
  }

  /** CRUD - lista todos os blocos (ativos e inativos), com filtros opcionais por `ativo` e `refeicao` */
  async listar({ ativo, refeicao } = {}) {
    const condicoes = [];
    const params = [];
    if (ativo !== undefined) { params.push(ativo); condicoes.push(`ativo = $${params.length}`); }
    if (refeicao !== undefined) { params.push(refeicao); condicoes.push(`refeicao = $${params.length}`); }
    const where = condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : '';
    const r = await query(`SELECT * FROM blocos_horario ${where} ORDER BY horario_inicio, id`, params);
    return r.rows;
  }

  /** CRUD - altera so as chaves presentes em `mudancas`; devolve a linha ou null se o id nao existe */
  async atualizar(id, mudancas) {
    const colunas = {
      titulo: 'titulo', horarioInicio: 'horario_inicio', horarioFim: 'horario_fim',
      capacidadeMaxima: 'capacidade_maxima', ativo: 'ativo', refeicao: 'refeicao',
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
   * Com `substituir`, desativa os blocos ativos DA MESMA REFEICAO antes de criar os novos
   * (gerar a grade da merenda nao mexe na grade do almoco).
   */
  async gerarGrade({ abertura, duracao, quantidade, capacidade, substituir, refeicao, prefixoTitulo }) {
    const r = await query(
      `WITH desativados AS (
         UPDATE blocos_horario SET ativo = false
          WHERE ativo = true AND refeicao = $6 AND $5::boolean RETURNING id
       )
       INSERT INTO blocos_horario (titulo, horario_inicio, horario_fim, capacidade_maxima, ativo, refeicao)
       SELECT $7 || ' ' || (i + 1),
              ($1::time + make_interval(mins => i * $2::int)),
              ($1::time + make_interval(mins => (i + 1) * $2::int)),
              $3::int,
              true,
              $6
         FROM generate_series(0, $4::int - 1) AS i
       RETURNING *`,
      [abertura, duracao, capacidade, quantidade, substituir, refeicao, prefixoTitulo]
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

  /**
   * Blocos ativos de um dia, so das refeicoes que tem cardapio na data, com a ocupacao,
   * as porcoes vegetarianas pedidas e a opcao vegetariana do cardapio.
   */
  async listarComOcupacao(data) {
    const r = await query(
      `SELECT b.*, c.id AS cardapio_id,
              (c.tem_opcao_vegetariana AND cr.aceita_vegetariano) AS tem_opcao_vegetariana,
              CASE WHEN cr.aceita_vegetariano THEN c.prato_vegetariano END AS prato_vegetariano,
              cr.ativo AS refeicao_ativa,
              COUNT(res.id) FILTER (WHERE res.status IN ('CONFIRMADA', 'UTILIZADA')) AS vagas_ocupadas,
              COUNT(res.id) FILTER (WHERE res.status IN ('CONFIRMADA', 'UTILIZADA') AND res.opcao_vegetariana) AS vegetarianas
         FROM blocos_horario b
         JOIN cardapios c ON c.data = $1 AND c.tipo_refeicao = b.refeicao
         JOIN configuracao_refeicoes cr ON cr.tipo_refeicao = b.refeicao
         LEFT JOIN reservas res ON res.bloco_id = b.id AND res.cardapio_id = c.id
        WHERE b.ativo = true
        GROUP BY b.id, c.id, cr.tipo_refeicao
        ORDER BY b.horario_inicio`,
      [data]
    );
    return r.rows.map((b) => ({
      ...b,
      vagas_ocupadas: Number(b.vagas_ocupadas),
      vagas_restantes: b.capacidade_maxima - Number(b.vagas_ocupadas),
      vegetarianas: Number(b.vegetarianas),
    }));
  }
}

module.exports = { BlocoRepository };
