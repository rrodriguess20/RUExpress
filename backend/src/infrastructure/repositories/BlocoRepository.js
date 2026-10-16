'use strict';

const { query } = require('../db/pool');

class BlocoRepository {
  /** RF021 (reinterpretado) - cria um bloco de horario (template reutilizavel por dia) */
  async criar({ titulo, horarioInicio, horarioFim, capacidadeMaxima }) {
    const r = await query(
      `INSERT INTO blocos_horario (titulo, horario_inicio, horario_fim, capacidade_maxima, ativo)
       VALUES ($1,$2,$3,$4,true) RETURNING *`,
      [titulo, horarioInicio, horarioFim, capacidadeMaxima]
    );
    return r.rows[0];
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
              COUNT(res.id) FILTER (WHERE res.status = 'CONFIRMADA') AS vagas_ocupadas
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
