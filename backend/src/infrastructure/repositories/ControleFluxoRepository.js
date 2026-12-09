'use strict';

const { query } = require('../db/pool');

class ControleFluxoRepository {
  async buscarPorReserva(reservaId) {
    const r = await query('SELECT * FROM controle_fluxo WHERE reserva_id = $1', [reservaId]);
    return r.rows[0] || null;
  }

  /** RF016 - registra o check-in (confirmacao de entrada) de uma reserva */
  async confirmarCheckIn(reservaId, validadoPor, q = query) {
    const r = await q(
      `INSERT INTO controle_fluxo (reserva_id, check_in, validado_por)
       VALUES ($1, CURRENT_TIMESTAMP, $2)
       ON CONFLICT (reserva_id) DO UPDATE SET check_in = CURRENT_TIMESTAMP, validado_por = EXCLUDED.validado_por
       RETURNING *`,
      [reservaId, validadoPor || null]
    );
    return r.rows[0];
  }
}

module.exports = { ControleFluxoRepository };
