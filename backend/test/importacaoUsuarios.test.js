'use strict';

/**
 * Testes da importacao de usuarios por arquivo .txt (formato em src/domain/importacaoUsuarios.js).
 * Rode com: npm test
 * Se o formato do arquivo mudar, atualize estes testes e o exemplo em test/exemplo-usuarios.txt.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { interpretarArquivo, nomeDoEmail, SENHA_PADRAO, MAX_ITENS } = require('../src/domain/importacaoUsuarios');
const { UsuarioService } = require('../src/application/UsuarioService');
const { RequisicaoInvalidaError, ConflitoError } = require('../src/domain/erros/AppErros');

/** Repositorio falso: guarda os usuarios em memoria e recusa e-mails repetidos (como o indice unico) */
function repositorioFalso(jaCadastrados = []) {
  const usuarios = [...jaCadastrados];
  return {
    usuarios,
    async criar({ nome, email, senhaHash, tipo }) {
      if (usuarios.some((u) => u.email === email)) {
        const err = new Error('duplicate key value violates unique constraint');
        err.code = '23505';
        throw err;
      }
      const novo = { id: usuarios.length + 1, nome, email, senha_hash: senhaHash, tipo, criado_em: new Date() };
      usuarios.push(novo);
      return { id: novo.id, nome, email, tipo, criado_em: novo.criado_em };
    },
  };
}

test('formato com senha: email - senha separados por ponto e virgula', () => {
  const itens = interpretarArquivo('teste@aluno.ifce.edu.br - ru123456; teste2@aluno.ifce.edu.br - outrasenha;');
  assert.equal(itens.length, 2);
  assert.deepEqual(
    itens.map(({ email, senha, senhaPadrao }) => ({ email, senha, senhaPadrao })),
    [
      { email: 'teste@aluno.ifce.edu.br', senha: 'ru123456', senhaPadrao: false },
      { email: 'teste2@aluno.ifce.edu.br', senha: 'outrasenha', senhaPadrao: false },
    ],
  );
});

test('formato sem senha: o sistema aplica a senha padrao ru123456', () => {
  const itens = interpretarArquivo('teste@aluno.ifce.edu.br; teste2@aluno.ifce.edu.br;');
  assert.equal(SENHA_PADRAO, 'ru123456');
  assert.equal(itens.length, 2);
  for (const item of itens) {
    assert.equal(item.senha, 'ru123456');
    assert.equal(item.senhaPadrao, true);
  }
});

test('itens separados por quebra de linha, com ou sem senha, e linhas vazias ignoradas', () => {
  const texto = '\r\n  a@x.com - segredo1 \r\n\r\nb@x.com\n\n c@x.com - segredo3 ;  ; \n';
  const itens = interpretarArquivo(texto);
  assert.deepEqual(itens.map((i) => i.email), ['a@x.com', 'b@x.com', 'c@x.com']);
  assert.deepEqual(itens.map((i) => i.senha), ['segredo1', 'ru123456', 'segredo3']);
  assert.deepEqual(itens.map((i) => i.item), [1, 2, 3]);
});

test('traco dentro do email nao e confundido com o separador', () => {
  const itens = interpretarArquivo('joao-silva@aluno.ifce.edu.br - ru123456');
  assert.equal(itens[0].email, 'joao-silva@aluno.ifce.edu.br');
  assert.equal(itens[0].senha, 'ru123456');
});

test('arquivo vazio ou so com separadores e recusado', () => {
  assert.throws(() => interpretarArquivo('  ;;\n  '), RequisicaoInvalidaError);
  assert.throws(() => interpretarArquivo(''), RequisicaoInvalidaError);
});

test('conteudo que nao e texto e recusado', () => {
  assert.throws(() => interpretarArquivo(null), RequisicaoInvalidaError);
  assert.throws(() => interpretarArquivo(['a@x.com']), RequisicaoInvalidaError);
});

test(`limite de ${MAX_ITENS} usuarios por arquivo`, () => {
  const ok = Array.from({ length: MAX_ITENS }, (_, i) => `aluno${i}@aluno.ifce.edu.br`).join(';');
  assert.equal(interpretarArquivo(ok).length, MAX_ITENS);
  const muitos = Array.from({ length: MAX_ITENS + 1 }, (_, i) => `aluno${i}@aluno.ifce.edu.br`).join(';');
  assert.throws(() => interpretarArquivo(muitos), RequisicaoInvalidaError);
});

test('nome provisorio sai do email', () => {
  assert.equal(nomeDoEmail('joao.silva@aluno.ifce.edu.br'), 'Joao Silva');
  assert.equal(nomeDoEmail('maria_lima-2@x.com'), 'Maria Lima 2');
  assert.equal(nomeDoEmail('teste@aluno.ifce.edu.br'), 'Teste');
});

test('importacao cria todos os usuarios validos com a senha padrao quando nao informada', async () => {
  const repo = repositorioFalso();
  const service = new UsuarioService(repo);
  const relatorio = await service.importar('teste@aluno.ifce.edu.br; teste2@aluno.ifce.edu.br - outrasenha;', 'ALUNO');

  assert.equal(relatorio.total, 2);
  assert.equal(relatorio.criados.length, 2);
  assert.equal(relatorio.erros.length, 0);
  assert.equal(relatorio.senhaPadraoAplicada, 1);
  assert.deepEqual(relatorio.criados.map((u) => u.email), ['teste@aluno.ifce.edu.br', 'teste2@aluno.ifce.edu.br']);
  assert.equal(repo.usuarios.every((u) => u.tipo === 'ALUNO'), true);
});

test('a senha informada no arquivo e a que fica gravada (com hash, nunca em texto puro)', async () => {
  const repo = repositorioFalso();
  const service = new UsuarioService(repo);
  await service.importar('teste@aluno.ifce.edu.br - ru123456');
  const gravado = repo.usuarios[0];
  assert.ok(gravado.senha_hash && gravado.senha_hash !== 'ru123456');
  assert.ok(gravado.senha_hash.startsWith('$2'));
});

test('erros sao reportados por item sem cancelar os demais', async () => {
  const repo = repositorioFalso([{ id: 9, nome: 'Ja Existe', email: 'repetido@x.com', tipo: 'ALUNO' }]);
  const service = new UsuarioService(repo);
  const relatorio = await service.importar(
    'ok@aluno.ifce.edu.br; email-invalido; repetido@x.com; curta@x.com - 123; ok2@aluno.ifce.edu.br - ru123456; teste@x.c',
  );

  assert.deepEqual(relatorio.criados.map((u) => u.email), ['ok@aluno.ifce.edu.br', 'ok2@aluno.ifce.edu.br']);
  assert.deepEqual(relatorio.erros.map((e) => e.item), [2, 3, 4, 6]);
  assert.match(relatorio.erros.find((e) => e.item === 2).motivo, /email/i);
  assert.match(relatorio.erros.find((e) => e.item === 3).motivo, /email com este|Ja existe/i);
  assert.match(relatorio.erros.find((e) => e.item === 4).motivo, /senha/i);
});

test('email em maiusculas e salvo em minusculas', async () => {
  const repo = repositorioFalso();
  const service = new UsuarioService(repo);
  const relatorio = await service.importar('Teste@ALUNO.ifce.edu.br - ru123456');
  assert.equal(relatorio.criados[0].email, 'teste@aluno.ifce.edu.br');
});

test('tipo invalido na importacao e recusado antes de criar qualquer usuario', async () => {
  const repo = repositorioFalso();
  const service = new UsuarioService(repo);
  await assert.rejects(() => service.importar('a@x.com', 'ADMIN'), RequisicaoInvalidaError);
  assert.equal(repo.usuarios.length, 0);
});

test('o arquivo de exemplo do repositorio e interpretado nos dois formatos', () => {
  const caminho = path.join(__dirname, 'exemplo-usuarios.txt');
  const itens = interpretarArquivo(fs.readFileSync(caminho, 'utf8'));
  assert.ok(itens.some((i) => i.senhaPadrao === false), 'deve ter itens com senha');
  assert.ok(itens.some((i) => i.senhaPadrao === true), 'deve ter itens sem senha');
});

test('ConflitoError e exportado para o tratamento de duplicados', () => {
  assert.equal(typeof ConflitoError, 'function');
});
