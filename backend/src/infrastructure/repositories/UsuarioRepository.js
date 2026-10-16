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

  async buscarPorEmail(email) {
    const r = await query('SELECT * FROM usuarios WHERE email = $1', [email]);
    return r.rows[0] || null;
  }

  async buscarPorId(id) {
    const r = await query('SELECT id, nome, email, tipo, criado_em FROM usuarios WHERE id = $1', [id]);
    return r.rows[0] || null;
  }

  async listar() {
    const r = await query('SELECT id, nome, email, tipo, criado_em FROM usuarios ORDER BY id');
    return r.rows;
  }
}

module.exports = { UsuarioRepository };
