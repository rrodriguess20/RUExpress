'use strict';

const bcrypt = require('bcryptjs');
const { UsuarioRepository } = require('../infrastructure/repositories/UsuarioRepository');
const { validarId } = require('./CardapioService');
const { RequisicaoInvalidaError, NaoEncontradoError, ConflitoError } = require('../domain/erros/AppErros');
const { interpretarArquivo, nomeDoEmail } = require('../domain/importacaoUsuarios');

const TIPOS = ['ALUNO', 'COZINHA', 'PORTARIA'];
const NOME_MAX = 255;
const EMAIL_MAX = 255;
const SENHA_MIN = 6;
const SENHA_MAX = 72; // limite do bcrypt: acima disso o hash ignora o resto da senha
const BUSCA_MAX = 100;
const LIMITE_PADRAO = 30;
const LIMITE_MAXIMO = 100;
const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
const CAMPOS = ['nome', 'email', 'senha', 'tipo'];

/** Valida e normaliza so as chaves presentes no corpo (ausente = nao mexer). `senha` sai como `senhaHash`. */
async function normalizar(body) {
  const s = {};
  if (body.nome !== undefined) {
    if (typeof body.nome !== 'string') throw new RequisicaoInvalidaError('nome deve ser texto');
    const n = body.nome.trim();
    if (!n) throw new RequisicaoInvalidaError('nome nao pode ser vazio');
    if (/[<>]/.test(n)) throw new RequisicaoInvalidaError('nome nao pode conter os caracteres < ou >');
    if (n.length > NOME_MAX) throw new RequisicaoInvalidaError(`nome deve ter no maximo ${NOME_MAX} caracteres`);
    s.nome = n;
  }
  if (body.email !== undefined) {
    if (typeof body.email !== 'string') throw new RequisicaoInvalidaError('email deve ser texto');
    const e = body.email.trim().toLowerCase();
    if (!REGEX_EMAIL.test(e) || e.length > EMAIL_MAX) throw new RequisicaoInvalidaError('email invalido');
    s.email = e;
  }
  if (body.senha !== undefined) {
    if (typeof body.senha !== 'string') throw new RequisicaoInvalidaError('senha deve ser texto');
    if (body.senha.trim() === '') throw new RequisicaoInvalidaError('senha nao pode ser so espacos');
    if (body.senha.length < SENHA_MIN || body.senha.length > SENHA_MAX) {
      throw new RequisicaoInvalidaError(`senha deve ter entre ${SENHA_MIN} e ${SENHA_MAX} caracteres`);
    }
    s.senhaHash = await bcrypt.hash(body.senha, 10);
  }
  if (body.tipo !== undefined) {
    if (typeof body.tipo !== 'string' || !TIPOS.includes(body.tipo.toUpperCase())) {
      throw new RequisicaoInvalidaError(`tipo deve ser um de: ${TIPOS.join(', ')}`);
    }
    s.tipo = body.tipo.toUpperCase();
  }
  return s;
}

/** Casos de uso do CRUD de usuarios (gestao pela cozinha). A senha nunca e devolvida. */
class UsuarioService {
  constructor(repositorio = new UsuarioRepository()) {
    this.repo = repositorio;
  }

  async listar({ tipo, busca, pagina, limite } = {}) {
    let tipoN;
    if (tipo !== undefined) {
      tipoN = String(tipo).toUpperCase();
      if (!TIPOS.includes(tipoN)) throw new RequisicaoInvalidaError(`tipo deve ser um de: ${TIPOS.join(', ')}`);
    }
    let buscaN;
    if (busca !== undefined) {
      if (typeof busca !== 'string') throw new RequisicaoInvalidaError('busca deve ser texto');
      buscaN = busca.trim() || undefined;
      if (buscaN && buscaN.length > BUSCA_MAX) throw new RequisicaoInvalidaError(`busca deve ter no maximo ${BUSCA_MAX} caracteres`);
    }
    const paginaN = pagina === undefined ? 1 : validarId(pagina);
    let limiteN = LIMITE_PADRAO;
    if (limite !== undefined) {
      limiteN = validarId(limite);
      if (limiteN > LIMITE_MAXIMO) throw new RequisicaoInvalidaError(`limite deve ser no maximo ${LIMITE_MAXIMO}`);
    }
    const { itens, total } = await this.repo.listarPaginado({
      tipo: tipoN, busca: buscaN, limite: limiteN, deslocamento: (paginaN - 1) * limiteN,
    });
    return { total, pagina: paginaN, limite: limiteN, totalPaginas: Math.ceil(total / limiteN), usuarios: itens };
  }

  async obterPorId(id) {
    const usuario = await this.repo.buscarPorId(validarId(id));
    if (!usuario) throw new NaoEncontradoError('Usuario nao encontrado.');
    return usuario;
  }

  async criar(body) {
    const campos = await normalizar(body);
    for (const c of ['nome', 'email']) {
      if (campos[c] === undefined) throw new RequisicaoInvalidaError(`${c} e obrigatorio`);
    }
    if (campos.senhaHash === undefined) throw new RequisicaoInvalidaError('senha e obrigatoria');
    try {
      return await this.repo.criar({ ...campos, tipo: campos.tipo ?? 'ALUNO' });
    } catch (err) { throw this._traduzirErro(err); }
  }

  /** PUT: troca nome, email e tipo (obrigatorios); `senha` so e alterada se for enviada */
  async substituir(id, body, { solicitanteId } = {}) {
    const idValido = validarId(id);
    const campos = await normalizar(body);
    for (const c of ['nome', 'email', 'tipo']) {
      if (campos[c] === undefined) throw new RequisicaoInvalidaError(`${c} e obrigatorio no PUT (use PATCH para edicao parcial)`);
    }
    await this._protegerCozinha(idValido, campos.tipo, solicitanteId);
    return this._gravar(idValido, campos);
  }

  /** PATCH: so o que vier */
  async atualizar(id, body, { solicitanteId } = {}) {
    const idValido = validarId(id);
    const campos = await normalizar(body);
    if (!CAMPOS.some((c) => body[c] !== undefined)) {
      throw new RequisicaoInvalidaError(`Informe ao menos um campo para alterar: ${CAMPOS.join(', ')}`);
    }
    await this._protegerCozinha(idValido, campos.tipo, solicitanteId);
    return this._gravar(idValido, campos);
  }

  /** DELETE: bloqueado enquanto houver reservas do usuario ou check-ins validados por ele */
  async excluir(id, { solicitanteId } = {}) {
    const idValido = validarId(id);
    if (solicitanteId !== undefined && idValido === solicitanteId) {
      throw new ConflitoError('Voce nao pode excluir o proprio usuario.');
    }
    const usuario = await this.repo.buscarPorId(idValido);
    if (!usuario) throw new NaoEncontradoError('Usuario nao encontrado.');
    const { reservas, validacoes } = await this.repo.contarVinculos(idValido);
    if (reservas > 0 || validacoes > 0) {
      throw new ConflitoError(
        'Este usuario possui historico (reservas ou check-ins validados) e nao pode ser excluido.',
        { reservasVinculadas: reservas, validacoesVinculadas: validacoes },
      );
    }
    try {
      await this.repo.remover(idValido);
    } catch (err) { throw this._traduzirErro(err); }
    return usuario;
  }

  /**
   * Impede que o sistema fique sem administrador: a cozinha logada nao muda o proprio
   * perfil, e a ultima conta COZINHA nao pode ser rebaixada.
   */
  async _protegerCozinha(id, novoTipo, solicitanteId) {
    if (novoTipo === undefined || novoTipo === 'COZINHA') return;
    if (solicitanteId !== undefined && id === solicitanteId) {
      throw new ConflitoError('Voce nao pode alterar o perfil do proprio usuario.');
    }
    const atual = await this.repo.buscarPorId(id);
    if (atual && atual.tipo === 'COZINHA' && (await this.repo.contarTipo('COZINHA')) <= 1) {
      throw new ConflitoError('Esta e a ultima conta COZINHA e nao pode mudar de perfil. Crie outra conta COZINHA antes.');
    }
  }

  async _gravar(id, campos) {
    let usuario;
    try {
      usuario = await this.repo.atualizar(id, campos);
    } catch (err) { throw this._traduzirErro(err); }
    if (!usuario) throw new NaoEncontradoError('Usuario nao encontrado.');
    return usuario;
  }

  /**
   * Importacao em lote a partir do texto do arquivo (ver domain/importacaoUsuarios.js).
   * Cada item e criado separadamente: um erro (email invalido, ja cadastrado...)
   * nao impede os outros. Devolve o relatorio com criados e erros.
   */
  async importar(texto, tipo = 'ALUNO') {
    const tipoN = String(tipo).toUpperCase();
    if (!TIPOS.includes(tipoN)) throw new RequisicaoInvalidaError(`tipo deve ser um de: ${TIPOS.join(', ')}`);

    const itens = interpretarArquivo(texto);
    const criados = [];
    const erros = [];
    let senhaPadraoAplicada = 0;

    for (const item of itens) {
      try {
        const usuario = await this.criar({
          nome: nomeDoEmail(item.email), email: item.email, senha: item.senha, tipo: tipoN,
        });
        criados.push({ item: item.item, id: usuario.id, nome: usuario.nome, email: usuario.email, tipo: usuario.tipo });
        if (item.senhaPadrao) senhaPadraoAplicada += 1;
      } catch (err) {
        if (!(err instanceof RequisicaoInvalidaError) && !(err instanceof ConflitoError)) throw err;
        erros.push({ item: item.item, texto: item.texto, motivo: err.message });
      }
    }

    return { total: itens.length, criados, erros, senhaPadraoAplicada };
  }

  /** 23505 (email repetido) e 23503 (FK, corrida com uma reserva nova) viram 409 amigavel */
  _traduzirErro(err) {
    if (err && err.code === '23505') return new ConflitoError('Ja existe um usuario com este email.');
    if (err && err.code === '23503') return new ConflitoError('Este usuario possui historico e nao pode ser excluido.');
    return err;
  }
}

module.exports = { UsuarioService };
