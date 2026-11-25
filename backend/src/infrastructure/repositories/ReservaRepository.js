'use strict';

const { query } = require('../db/pool');

class ReservaRepository {
  /**
   * Historico do aluno: reservas de dias anteriores a `antesDe` (YYYY-MM-DD),
   * mais recentes primeiro, com o cardapio do dia, o bloco e a entrada (check-in).
   */
  async listarHistoricoDoUsuario(usuarioId, antesDe, { limite, deslocamento }) {
    const total = await query(
      `SELECT COUNT(*) AS total FROM reservas r JOIN cardapios c ON c.id = r.cardapio_id
        WHERE r.usuario_id = $1 AND c.data < $2`,
      [usuarioId, antesDe]
    );
    const itens = await query(
      `SELECT r.id, r.codigo_qr, r.status, r.tipo_refeicao, r.via_encaixe,
              c.data AS data_servico, c.descricao, c.prato_principal, c.acompanhamento,
              c.bebida, c.opcao_vegetariana,
              b.titulo AS bloco_titulo, b.horario_inicio, b.horario_fim,
              cf.check_in
         FROM reservas r
         JOIN cardapios c ON c.id = r.cardapio_id
         JOIN blocos_horario b ON b.id = r.bloco_id
         LEFT JOIN controle_fluxo cf ON cf.reserva_id = r.id
        WHERE r.usuario_id = $1 AND c.data < $2
        ORDER BY c.data DESC, b.horario_inicio DESC
        LIMIT $3 OFFSET $4`,
      [usuarioId, antesDe, limite, deslocamento]
    );
    return { itens: itens.rows, total: Number(total.rows[0].total) };
  }

  /**
   * Cozinha: reservas com filtros opcionais (periodo por dia de servico, aluno, bloco, status).
   * Os valores entram na consulta como parametros; so as clausulas sao montadas aqui.
   */
  async listarParaCozinha({ de, ate, usuarioId, blocoId, status, limite, deslocamento }) {
    const condicoes = [];
    const params = [];
    if (de) { params.push(de); condicoes.push(`c.data >= $${params.length}`); }
    if (ate) { params.push(ate); condicoes.push(`c.data <= $${params.length}`); }
    if (usuarioId) { params.push(usuarioId); condicoes.push(`r.usuario_id = $${params.length}`); }
    if (blocoId) { params.push(blocoId); condicoes.push(`r.bloco_id = $${params.length}`); }
    if (status) { params.push(status); condicoes.push(`r.status = $${params.length}`); }
    const where = condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : '';
    const base = `FROM reservas r
         JOIN cardapios c ON c.id = r.cardapio_id
         JOIN usuarios u ON u.id = r.usuario_id
         JOIN blocos_horario b ON b.id = r.bloco_id
         LEFT JOIN controle_fluxo cf ON cf.reserva_id = r.id
         ${where}`;
    const total = await query(`SELECT COUNT(*) AS total ${base}`, params);
    const itens = await query(
      `SELECT r.id, r.codigo_qr, r.status, r.tipo_refeicao, r.via_encaixe,
              c.data AS data_servico, u.id AS usuario_id, u.nome AS aluno_nome, u.email AS aluno_email,
              b.id AS bloco_id, b.titulo AS bloco_titulo, b.horario_inicio, b.horario_fim,
              cf.check_in
       ${base}
       ORDER BY r.criado_em DESC NULLS LAST, r.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limite, deslocamento]
    );
    return { itens: itens.rows, total: Number(total.rows[0].total) };
  }

  /** Entrada liberada na portaria: a reserva passa a UTILIZADA */
  async marcarUtilizada(id) {
    await query(`UPDATE reservas SET status = 'UTILIZADA' WHERE id = $1`, [id]);
  }

  /**
   * Marca como EXPIRADA toda reserva ainda CONFIRMADA cujo bloco ja terminou
   * (dia de servico + horario_fim <= agora). `agoraLocal` = 'YYYY-MM-DD HH:MM:SS' no horario do servidor.
   */
  async expirarVencidas(agoraLocal) {
    await query(
      `UPDATE reservas r SET status = 'EXPIRADA'
         FROM cardapios c, blocos_horario b
        WHERE r.cardapio_id = c.id AND r.bloco_id = b.id
          AND r.status = 'CONFIRMADA'
          AND (c.data + b.horario_fim) <= $1::timestamp`,
      [agoraLocal]
    );
  }

  /** RF006 - reserva ativa do usuario para um cardapio (dia) especifico */
  async buscarAtivaDoUsuarioNoDia(usuarioId, cardapioId) {
    const r = await query(
      `SELECT * FROM reservas WHERE usuario_id = $1 AND cardapio_id = $2 AND status IN ('CONFIRMADA', 'UTILIZADA')`,
      [usuarioId, cardapioId]
    );
    return r.rows[0] || null;
  }

  /** RF005 - quantas vagas confirmadas um bloco tem num cardapio (dia) especifico */
  async contarOcupacao(blocoId, cardapioId) {
    const r = await query(
      `SELECT COUNT(*) AS total FROM reservas WHERE bloco_id = $1 AND cardapio_id = $2 AND status IN ('CONFIRMADA', 'UTILIZADA')`,
      [blocoId, cardapioId]
    );
    return Number(r.rows[0].total);
  }

  /** RF004/RF007/RF019 */
  async criar({ usuarioId, blocoId, cardapioId, tipoRefeicao, codigoQr, viaEncaixe = false }) {
    const r = await query(
      `INSERT INTO reservas (usuario_id, bloco_id, cardapio_id, tipo_refeicao, codigo_qr, via_encaixe)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [usuarioId, blocoId, cardapioId, tipoRefeicao, codigoQr, viaEncaixe]
    );
    return r.rows[0];
  }

  async buscarPorCodigo(codigoQr) {
    const r = await query('SELECT * FROM reservas WHERE codigo_qr = $1', [codigoQr]);
    return r.rows[0] || null;
  }

  /** RF013-RF015 - reserva com dados de exibicao (aluno, bloco, dia de servico) para a portaria */
  async buscarDetalhadaPorCodigo(codigoQr) {
    const r = await query(
      `SELECT r.*, c.data AS data_servico, u.nome AS aluno_nome,
              b.titulo AS bloco_titulo, b.horario_inicio, b.horario_fim
         FROM reservas r
         JOIN cardapios c ON c.id = r.cardapio_id
         JOIN usuarios u ON u.id = r.usuario_id
         JOIN blocos_horario b ON b.id = r.bloco_id
        WHERE r.codigo_qr = $1`,
      [codigoQr]
    );
    return r.rows[0] || null;
  }

  async buscarPorId(id) {
    const r = await query('SELECT * FROM reservas WHERE id = $1', [id]);
    return r.rows[0] || null;
  }

  /** RF009 */
  async trocarBloco(id, novoBlocoId) {
    const r = await query('UPDATE reservas SET bloco_id = $1 WHERE id = $2 RETURNING *', [novoBlocoId, id]);
    return r.rows[0];
  }

  /** RF010 */
  async cancelar(id) {
    const r = await query(`UPDATE reservas SET status = 'CANCELADA' WHERE id = $1 RETURNING *`, [id]);
    return r.rows[0];
  }

  /** RF023 - indicadores agregados de um cardapio (dia) */
  async indicadores(cardapioId) {
    const r = await query(
      `SELECT
          COUNT(*) FILTER (WHERE status IN ('CONFIRMADA', 'UTILIZADA')) AS total_reservado,
          COUNT(*) FILTER (WHERE via_encaixe = true AND status IN ('CONFIRMADA', 'UTILIZADA')) AS total_encaixes
       FROM reservas WHERE cardapio_id = $1`,
      [cardapioId]
    );
    const checkins = await query(
      `SELECT COUNT(*) AS total FROM controle_fluxo cf
         JOIN reservas r ON r.id = cf.reserva_id
        WHERE r.cardapio_id = $1 AND cf.check_in IS NOT NULL`,
      [cardapioId]
    );
    return {
      totalReservado: Number(r.rows[0].total_reservado),
      totalEncaixes: Number(r.rows[0].total_encaixes),
      totalConfirmadoEntrada: Number(checkins.rows[0].total),
    };
  }
}

module.exports = { ReservaRepository };
