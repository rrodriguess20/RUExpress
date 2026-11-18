'use strict';

const { query } = require('../db/pool');

/** Tokens de login encerrados pelo logout (jti). Cada linha vale ate a expiracao original do token. */
class TokenRevogadoRepository {
  async revogar(jti, expiraEm) {
    await query(
      `INSERT INTO tokens_revogados (jti, expira_em) VALUES ($1, $2) ON CONFLICT (jti) DO NOTHING`,
      [jti, expiraEm]
    );
  }

  async estaRevogado(jti) {
    const r = await query('SELECT 1 FROM tokens_revogados WHERE jti = $1', [jti]);
    return r.rowCount > 0;
  }
}

module.exports = { TokenRevogadoRepository };
