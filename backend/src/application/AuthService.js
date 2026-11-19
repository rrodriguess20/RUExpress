'use strict';

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { config } = require('../config');
const { UsuarioRepository } = require('../infrastructure/repositories/UsuarioRepository');
const { TokenRevogadoRepository } = require('../infrastructure/repositories/TokenRevogadoRepository');
const { UsuarioService } = require('./UsuarioService');
const { RequisicaoInvalidaError, NaoAutorizadoError, AcessoNegadoError } = require('../domain/erros/AppErros');

// Hash de mentira: quando o e-mail nao existe, ainda fazemos um bcrypt.compare para
// que "e-mail inexistente" e "senha errada" demorem o mesmo tempo (nao revela quais e-mails existem).
const HASH_FALSO = bcrypt.hashSync('senha-que-ninguem-usa', 10);
const MENSAGEM_CREDENCIAIS = 'Email ou senha invalidos.';
const MENSAGEM_SESSAO_ENCERRADA = 'Sessao encerrada. Faca login novamente.';

/** Login por e-mail e senha para todos os perfis (ALUNO, COZINHA, PORTARIA), emissao e revogacao do token. */
class AuthService {
  constructor(
    repositorio = new UsuarioRepository(),
    usuarios = new UsuarioService(),
    tokens = new TokenRevogadoRepository(),
  ) {
    this.repo = repositorio;
    this.usuarios = usuarios;
    this.tokens = tokens;
  }

  async login(body = {}) {
    const { email, senha } = body;
    if (typeof email !== 'string' || !email.trim()) throw new RequisicaoInvalidaError('email e obrigatorio');
    if (typeof senha !== 'string' || !senha) throw new RequisicaoInvalidaError('senha e obrigatoria');

    const usuario = await this.repo.buscarPorEmail(email.trim().toLowerCase());
    const senhaOk = await bcrypt.compare(senha, usuario ? usuario.senha_hash : HASH_FALSO);
    if (!usuario || !senhaOk) throw new NaoAutorizadoError(MENSAGEM_CREDENCIAIS);

    // jti: identificador unico do token, usado para revogar a sessao no logout
    const token = jwt.sign({ tipo: usuario.tipo }, config.jwtSecret, {
      algorithm: 'HS256', subject: String(usuario.id), expiresIn: config.jwtExpira, jwtid: crypto.randomUUID(),
    });
    const { exp } = jwt.decode(token);
    return {
      token,
      tipoToken: 'Bearer',
      expiraEm: new Date(exp * 1000).toISOString(),
      usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, tipo: usuario.tipo },
    };
  }

  /** Confere assinatura, validade e revogacao; devolve o payload do token ja verificado. */
  async _verificarToken(token) {
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    } catch (err) {
      throw new NaoAutorizadoError(err.name === 'TokenExpiredError' ? 'Token expirado. Faca login novamente.' : 'Token invalido.');
    }
    // Tokens sem jti nao podem ser revogados, entao nao sao aceitos
    if (!payload.jti) throw new NaoAutorizadoError(MENSAGEM_SESSAO_ENCERRADA);
    if (await this.tokens.estaRevogado(payload.jti)) throw new NaoAutorizadoError(MENSAGEM_SESSAO_ENCERRADA);
    return payload;
  }

  /** Valida o token e devolve o usuario ATUAL do banco (perfil alterado ou conta excluida valem na hora). */
  async autenticarToken(token) {
    const payload = await this._verificarToken(token);
    const id = Number(payload.sub);
    const usuario = Number.isSafeInteger(id) ? await this.repo.buscarPorId(id) : null;
    if (!usuario) throw new NaoAutorizadoError('Usuario do token nao existe mais. Faca login novamente.');
    return usuario;
  }

  /** Logout: revoga o token (guardado em tokens_revogados ate a data de expiracao). */
  async revogarToken(token) {
    const payload = await this._verificarToken(token);
    await this.tokens.revogar(payload.jti, new Date(payload.exp * 1000));
  }

  /** Auto-cadastro publico: so cria ALUNO. Contas COZINHA/PORTARIA sao criadas pela cozinha (CRUD de usuarios). */
  async registrar(body = {}) {
    if (body.tipo !== undefined && String(body.tipo).toUpperCase() !== 'ALUNO') {
      throw new AcessoNegadoError('Somente a cozinha pode criar usuarios COZINHA ou PORTARIA (POST /api/cozinha/usuarios).');
    }
    return this.usuarios.criar({ nome: body.nome, email: body.email, senha: body.senha, tipo: 'ALUNO' });
  }

  /**
   * Cria a conta inicial da cozinha (SEED_COZINHA_EMAIL / SEED_COZINHA_SENHA) se ainda nao existir
   * nenhum usuario COZINHA. Sem isso ninguem conseguiria criar os demais usuarios.
   * Devolve true se criou, false se nao precisava (ou se nao ha variaveis configuradas).
   */
  async garantirCozinhaInicial() {
    const { nome, email, senha } = config.seedCozinha;
    if (!email || !senha) return false;
    if (await this.repo.existeTipo('COZINHA')) return false;
    await this.usuarios.criar({ nome, email, senha, tipo: 'COZINHA' });
    return true;
  }
}

module.exports = { AuthService };
