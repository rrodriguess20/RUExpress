'use strict';

const { query } = require('../db/pool');

class UsuarioRepository {
  async criar({ nome, email, senhaHash, tipo }) {
    const r = await query(
      `INSERT INTO usuarios (nome, email, senha_hash, tipo) VALUES ($1,$2,$3,$4) RETURNING id, nome, email, tipo, criado_em`,
      [nome, email, senhaHash, tipo || 'ALUNO']
    );
    return r.rows[0];
  }

  /** Busca por e-mail sem diferenciar maiusculas/minusculas (match exato tem prioridade) */
  async buscarPorEmail(email) {
    const r = await query(
      'SELECT * FROM usuarios WHERE lower(email) = lower($1) ORDER BY (email = $1) DESC, id LIMIT 1',
      [email],
    );
    return r.rows[0] || null;
  }

  async buscarPorId(id) {
    const r = await query('SELECT id, nome, email, tipo, criado_em FROM usuarios WHERE id = $1', [id]);
    return r.rows[0] || null;
  }

  async contarTipo(tipo) {
    const r = await query('SELECT COUNT(*) AS total FROM usuarios WHERE tipo = $1', [tipo]);
    return Number(r.rows[0].total);
  }

  async existeTipo(tipo) {
    const r = await query('SELECT 1 FROM usuarios WHERE tipo = $1 LIMIT 1', [tipo]);
    return r.rowCount > 0;
  }

  async listar() {
    const r = await query('SELECT id, nome, email, tipo, criado_em FROM usuarios ORDER BY id');
    return r.rows;
  }

  /** CRUD - lista paginada com filtros opcionais (tipo exato; busca em nome/email). Nunca devolve senha_hash. */
  async listarPaginado({ tipo, busca, limite, deslocamento }) {
    const condicoes = [];
    const params = [];
    if (tipo) { params.push(tipo); condicoes.push(`tipo = $${params.length}`); }
    if (busca) {
      // escapa curingas do LIKE para a busca ser por texto literal
      params.push(`%${busca.replace(/[\\%_]/g, '\\$&')}%`);
      condicoes.push(`(nome ILIKE $${params.length} OR email ILIKE $${params.length})`);
    }
    const where = condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : '';
    const total = await query(`SELECT COUNT(*) AS total FROM usuarios ${where}`, params);
    const itens = await query(
      `SELECT id, nome, email, tipo, criado_em FROM usuarios ${where}
        ORDER BY id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limite, deslocamento],
    );
    return { itens: itens.rows, total: Number(total.rows[0].total) };
  }

  /** CRUD - altera so as chaves presentes (senhaHash incluso); devolve a linha sem hash ou null se o id nao existe */
  async atualizar(id, mudancas) {
    const colunas = { nome: 'nome', email: 'email', senhaHash: 'senha_hash', tipo: 'tipo' };
    const sets = [];
    const params = [];
    for (const [chave, coluna] of Object.entries(colunas)) {
      if (mudancas[chave] === undefined) continue;
      params.push(mudancas[chave]);
      sets.push(`${coluna} = $${params.length}`);
    }
    if (sets.length === 0) return this.buscarPorId(id);
    params.push(id);
    const r = await query(
      `UPDATE usuarios SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id, nome, email, tipo, criado_em`,
      params,
    );
    return r.rows[0] || null;
  }

  /** Dependencias que impedem a exclusao: reservas do usuario e check-ins validados por ele (portaria) */
  async contarVinculos(id) {
    const r = await query(
      `SELECT (SELECT COUNT(*) FROM reservas WHERE usuario_id = $1) AS reservas,
              (SELECT COUNT(*) FROM controle_fluxo WHERE validado_por = $1) AS validacoes`,
      [id],
    );
    return { reservas: Number(r.rows[0].reservas), validacoes: Number(r.rows[0].validacoes) };
  }

  async remover(id) {
    await query('DELETE FROM usuarios WHERE id = $1', [id]);
  }
}

module.exports = { UsuarioRepository };
