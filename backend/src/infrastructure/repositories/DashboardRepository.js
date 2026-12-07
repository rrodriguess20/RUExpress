'use strict';

const { query } = require('../db/pool');

/**
 * Consultas agregadas do dashboard administrativo (RF017, RF018, RF023).
 *
 * Situacao de cada reserva, a partir do status (as CONFIRMADA vencidas viram EXPIRADA
 * antes da consulta, pelo `expirarVencidas` do ReservaRepository):
 *  - atendida:  UTILIZADA (ou com check-in registrado, para dados antigos).
 *  - falta:     EXPIRADA sem entrada (o bloco terminou e o aluno nao veio). Encaixe nunca e falta.
 *  - pendente:  CONFIRMADA sem entrada (bloco ainda nao terminou).
 *  - cancelada: CANCELADA (fica fora da base de reservas ativas).
 */
const ATENDIDA = `(r.status = 'UTILIZADA' OR cf.check_in IS NOT NULL)`;

const METRICAS = `
  COUNT(r.id) FILTER (WHERE r.status IN ('CONFIRMADA', 'UTILIZADA', 'EXPIRADA'))::int AS reservas,
  COUNT(r.id) FILTER (WHERE r.status IN ('CONFIRMADA', 'UTILIZADA', 'EXPIRADA') AND NOT r.via_encaixe)::int AS reservas_planejadas,
  COUNT(r.id) FILTER (WHERE r.status = 'CANCELADA')::int AS canceladas,
  COUNT(r.id) FILTER (WHERE r.status <> 'CANCELADA' AND ${ATENDIDA})::int AS atendidos,
  COUNT(r.id) FILTER (WHERE r.status = 'EXPIRADA' AND NOT r.via_encaixe AND NOT ${ATENDIDA})::int AS faltas,
  COUNT(r.id) FILTER (WHERE r.status = 'CONFIRMADA' AND NOT ${ATENDIDA})::int AS pendentes,
  COUNT(r.id) FILTER (WHERE r.status <> 'CANCELADA' AND r.via_encaixe AND ${ATENDIDA})::int AS encaixes`;

class DashboardRepository {
  /** RF023 - metricas agrupadas por dia (todo dia com cardapio no periodo aparece, mesmo sem reservas) */
  async porDia(dataInicio, dataFim) {
    const r = await query(
      `SELECT c.data::text AS data, ${METRICAS}
         FROM cardapios c
         LEFT JOIN reservas r ON r.cardapio_id = c.id
         LEFT JOIN controle_fluxo cf ON cf.reserva_id = r.id
        WHERE c.data BETWEEN $1 AND $2
        GROUP BY c.data
        ORDER BY c.data`,
      [dataInicio, dataFim]
    );
    return r.rows;
  }

  /**
   * RF017/RF018 - metricas por bloco de horario. Os blocos sao modelos que valem todo dia, entao a
   * capacidade do periodo = capacidade_maxima x dias com cardapio. Entram os blocos ativos e os
   * desativados que tiveram reservas no periodo.
   */
  async porBloco(dataInicio, dataFim) {
    const r = await query(
      `WITH dias AS (
         SELECT COUNT(*)::int AS total FROM cardapios WHERE data BETWEEN $1 AND $2
       )
       SELECT b.id AS bloco_id, b.titulo, b.horario_inicio::text, b.horario_fim::text, b.ativo,
              (b.capacidade_maxima * (SELECT total FROM dias))::int AS capacidade_total,
              ${METRICAS}
         FROM blocos_horario b
         LEFT JOIN (reservas r JOIN cardapios c ON c.id = r.cardapio_id AND c.data BETWEEN $1 AND $2)
                ON r.bloco_id = b.id
         LEFT JOIN controle_fluxo cf ON cf.reserva_id = r.id
        GROUP BY b.id
       HAVING b.ativo OR COUNT(r.id) > 0
        ORDER BY b.horario_inicio, b.id`,
      [dataInicio, dataFim]
    );
    return r.rows;
  }
}

module.exports = { DashboardRepository };
