'use strict';

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { config } = require('../config');
const { UsuarioRepository } = require('../infrastructure/repositories/UsuarioRepository');
const { UsuarioService } = require('./UsuarioService');
const { RequisicaoInvalidaError, NaoAutorizadoError, AcessoNegadoError } = require('../domain/erros/AppErros');

// Hash de mentira: quando o e-mail nao existe, ainda fazemos um bcrypt.compare para
// que "e-mail inexistente" e "senha errada" demorem o mesmo tempo (nao revela quais e-mails existem).
const HASH_FALSO = bcrypt.hashSync('senha-que-ninguem-usa', 10);
const MENSAGEM_CREDENCIAIS = 'Email ou senha invalidos.';

/** Login por e-mail e senha para todos os perfis (ALUNO, COZINHA, PORTARIA) e emissao do token. */
class AuthService {
  constructor(repositorio = new UsuarioRepository(), usuarios = new UsuarioService()) {
    this.repo = repositorio;
    this.usuarios = usuarios;
  }

  async login(body = {}) {
    const { email, senha } = body;
    if (typeof email !== 'string' || !email.trim()) throw new RequisicaoInvalidaError('email e obrigatorio');
    if (typeof senha !== 'string' || !senha) throw new RequisicaoInvalidaError('senha e obrigatoria');

    const usuario = await this.repo.buscarPorEmail(email.trim());
    const senhaOk = await bcrypt.compare(senha, usuario ? usuario.senha_hash : HASH_FALSO);
    if (!usuario || !senhaOk) throw new NaoAutorizadoError(MENSAGEM_CREDENCIAIS);

    const token = jwt.sign({ tipo: usuario.tipo }, config.jwtSecret, {
      algorithm: 'HS256', subject: String(usuario.id), expiresIn: config.jwtExpira,
    });
    const { exp } = jwt.decode(token);
    return {
      token,
      tipoToken: 'Bearer',
      expiraEm: new Date(exp * 1000).toISOString(),
      usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, tipo: usuario.tipo },
    };
  }

  /** Valida o token e devolve o usuario ATUAL do banco (perfil alterado ou conta excluida valem na hora). */
  async autenticarToken(token) {
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    } catch (err) {
      throw new NaoAutorizadoError(err.name === 'TokenExpiredError' ? 'Token expirado. Faca login novamente.' : 'Token invalido.');
    }
    const id = Number(payload.sub);
    const usuario = Number.isSafeInteger(id) ? await this.repo.buscarPorId(id) : null;
    if (!usuario) throw new NaoAutorizadoError('Usuario do token nao existe mais. Faca login novamente.');
    return usuario;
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
