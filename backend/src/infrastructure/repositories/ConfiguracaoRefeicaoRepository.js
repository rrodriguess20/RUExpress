'use strict';

const { query, transacao } = require('../db/pool');

/** Quais refeicoes o RU serve e se cada uma aceita opcao vegetariana (migration 012) */
class ConfiguracaoRefeicaoRepository {
  async listar() {
    const r = await query(
      'SELECT tipo_refeicao, titulo, ativo, aceita_vegetariano, ordem FROM configuracao_refeicoes ORDER BY ordem'
    );
    return r.rows;
  }

  /** Grava todas as mudancas de uma vez (tudo ou nada). `ativo`/`aceitaVegetariano` ausentes nao mudam. */
  async salvar(itens) {
    await transacao(async (q) => {
      for (const { tipoRefeicao, ativo, aceitaVegetariano } of itens) {
        await q(
          `UPDATE configuracao_refeicoes
              SET ativo = COALESCE($2::boolean, ativo),
                  aceita_vegetariano = COALESCE($3::boolean, aceita_vegetariano),
                  atualizado_em = CURRENT_TIMESTAMP
            WHERE tipo_refeicao = $1`,
          [tipoRefeicao, ativo ?? null, aceitaVegetariano ?? null]
        );
      }
    });
  }
}

module.exports = { ConfiguracaoRefeicaoRepository };
