'use strict';

/**
 * Formato do arquivo de importacao de usuarios (.txt), usado pela cozinha.
 *
 * Cada usuario e um item. Os itens sao separados por ";" ou quebra de linha.
 * Dentro do item, e-mail e senha ficam separados por " - " (espaco, traco, espaco):
 *
 *   teste@aluno.ifce.edu.br - ru123456; teste2@aluno.ifce.edu.br - ru123456;
 *
 * Sem senha, o sistema usa a senha padrao:
 *
 *   teste@aluno.ifce.edu.br; teste2@aluno.ifce.edu.br;
 *
 * Mudancas nesse formato devem ser avisadas e refletidas em
 * test/importacaoUsuarios.test.js e na tela de usuarios da cozinha.
 */

const { RequisicaoInvalidaError } = require('./erros/AppErros');

/** Senha usada quando o item nao traz senha */
const SENHA_PADRAO = 'ru123456';
/** Maximo de usuarios por arquivo (evita importacoes enormes de uma vez) */
const MAX_ITENS = 500;

const SEPARADOR_ITENS = /[;\r\n]+/;
/** Email e senha separados por espaco, traco e espaco. O email nao tem espacos, entao o primeiro " - " separa. */
const SEPARADOR_EMAIL_SENHA = /^(.*?)\s+-\s+(.*)$/;

/**
 * Le o texto do arquivo e devolve a lista de itens, sem validar o email
 * (a validacao acontece na criacao, item a item, para reportar cada erro).
 * @returns {Array<{item: number, texto: string, email: string, senha: string, senhaPadrao: boolean}>}
 */
function interpretarArquivo(texto) {
  if (typeof texto !== 'string') throw new RequisicaoInvalidaError('O conteudo do arquivo deve ser texto.');

  const brutos = texto.split(SEPARADOR_ITENS).map((t) => t.trim()).filter(Boolean);
  if (brutos.length === 0) throw new RequisicaoInvalidaError('O arquivo nao tem nenhum usuario.');
  if (brutos.length > MAX_ITENS) {
    throw new RequisicaoInvalidaError(`O arquivo pode ter no maximo ${MAX_ITENS} usuarios por importacao (encontrados ${brutos.length}).`);
  }

  return brutos.map((bruto, indice) => {
    const item = indice + 1;
    const partes = bruto.match(SEPARADOR_EMAIL_SENHA);
    if (partes) {
      return { item, texto: bruto, email: partes[1].trim(), senha: partes[2].trim(), senhaPadrao: false };
    }
    return { item, texto: bruto, email: bruto, senha: SENHA_PADRAO, senhaPadrao: true };
  });
}

/** Nome provisorio tirado do email (parte antes do @), ex.: joao.silva@x.br -> "Joao Silva" */
function nomeDoEmail(email) {
  const parteLocal = String(email).split('@')[0] || 'Usuario';
  const palavras = parteLocal.split(/[._-]+/).filter(Boolean);
  const nome = palavras.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
  return nome || 'Usuario';
}

module.exports = { SENHA_PADRAO, MAX_ITENS, interpretarArquivo, nomeDoEmail };
