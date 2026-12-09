'use strict';

const { BlocoRepository } = require('../infrastructure/repositories/BlocoRepository');
const { validarId } = require('./CardapioService');
const { RequisicaoInvalidaError, NaoEncontradoError, ConflitoError } = require('../domain/erros/AppErros');
const { validarRefeicao, REFEICAO_PADRAO, tituloRefeicao } = require('../domain/refeicoes');

const TITULO_MAX = 100;
const CAPACIDADE_MAX = 10000;
const REGEX_HORA = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const CAMPOS = ['titulo', 'horarioInicio', 'horarioFim', 'capacidadeMaxima', 'ativo', 'refeicao'];

/** Aceita HH:MM ou HH:MM:SS e devolve sempre HH:MM:SS */
function validarHora(valor, campo) {
  if (typeof valor !== 'string' || !REGEX_HORA.test(valor.trim())) {
    throw new RequisicaoInvalidaError(`${campo} deve estar no formato HH:MM (00:00 a 23:59)`);
  }
  const v = valor.trim();
  return v.length === 5 ? `${v}:00` : v;
}

/** Valida e normaliza so as chaves que vieram no corpo (ausente = nao mexer) */
function normalizar(body) {
  const s = {};
  if (body.titulo !== undefined) {
    if (typeof body.titulo !== 'string') throw new RequisicaoInvalidaError('titulo deve ser texto');
    const t = body.titulo.trim();
    if (!t) throw new RequisicaoInvalidaError('titulo nao pode ser vazio');
    if (t.length > TITULO_MAX) throw new RequisicaoInvalidaError(`titulo deve ter no maximo ${TITULO_MAX} caracteres`);
    s.titulo = t;
  }
  if (body.horarioInicio !== undefined) s.horarioInicio = validarHora(body.horarioInicio, 'horarioInicio');
  if (body.horarioFim !== undefined) s.horarioFim = validarHora(body.horarioFim, 'horarioFim');
  if (body.capacidadeMaxima !== undefined) {
    const n = body.capacidadeMaxima;
    if (!Number.isInteger(n) || n <= 0 || n > CAPACIDADE_MAX) {
      throw new RequisicaoInvalidaError(`capacidadeMaxima deve ser um inteiro entre 1 e ${CAPACIDADE_MAX}`);
    }
    s.capacidadeMaxima = n;
  }
  if (body.ativo !== undefined) {
    if (typeof body.ativo !== 'boolean') throw new RequisicaoInvalidaError('ativo deve ser true ou false');
    s.ativo = body.ativo;
  }
  if (body.refeicao !== undefined) s.refeicao = validarRefeicao(body.refeicao);
  return s;
}

function inteiroEntre(valor, min, max, campo) {
  if (!Number.isInteger(valor) || valor < min || valor > max) {
    throw new RequisicaoInvalidaError(`${campo} deve ser um inteiro entre ${min} e ${max}`);
  }
  return valor;
}

function exigirIntervaloValido(inicio, fim) {
  if (fim <= inicio) throw new RequisicaoInvalidaError('horarioFim deve ser depois de horarioInicio');
}

/** Casos de uso do CRUD de blocos de horario (templates de turno reutilizados todo dia). */
class BlocoHorarioService {
  constructor(repositorio = new BlocoRepository()) {
    this.repo = repositorio;
  }

  async listar({ ativo, refeicao } = {}) {
    let filtro;
    if (ativo !== undefined) {
      if (ativo !== 'true' && ativo !== 'false') throw new RequisicaoInvalidaError('ativo deve ser true ou false');
      filtro = ativo === 'true';
    }
    const refeicaoN = refeicao === undefined || refeicao === '' ? undefined : validarRefeicao(refeicao);
    const blocos = await this.repo.listar({ ativo: filtro, refeicao: refeicaoN });
    return { total: blocos.length, blocos };
  }

  async obterPorId(id) {
    const bloco = await this.repo.buscarPorId(validarId(id));
    if (!bloco) throw new NaoEncontradoError('Bloco de horario nao encontrado.');
    return bloco;
  }

  async criar(body) {
    const campos = normalizar(body);
    for (const c of ['titulo', 'horarioInicio', 'horarioFim', 'capacidadeMaxima']) {
      if (campos[c] === undefined) throw new RequisicaoInvalidaError(`${c} e obrigatorio`);
    }
    exigirIntervaloValido(campos.horarioInicio, campos.horarioFim);
    return this.repo.criar({ ...campos, refeicao: campos.refeicao ?? REFEICAO_PADRAO });
  }

  /** PUT: troca todos os campos; `ativo` ausente volta para true */
  async substituir(id, body) {
    const idValido = validarId(id);
    const campos = normalizar(body);
    for (const c of ['titulo', 'horarioInicio', 'horarioFim', 'capacidadeMaxima']) {
      if (campos[c] === undefined) throw new RequisicaoInvalidaError(`${c} e obrigatorio no PUT (use PATCH para edicao parcial)`);
    }
    exigirIntervaloValido(campos.horarioInicio, campos.horarioFim);
    if (campos.ativo === undefined) campos.ativo = true;
    // refeicao ausente no PUT mantem a atual (nao vira almoco sem querer)
    await this._exigirTrocaDeRefeicaoPermitida(idValido, campos.refeicao);
    const bloco = await this.repo.atualizar(idValido, campos);
    if (!bloco) throw new NaoEncontradoError('Bloco de horario nao encontrado.');
    return bloco;
  }

  /** PATCH: so o que vier; o intervalo e revalidado contra os valores atuais */
  async atualizar(id, body) {
    const idValido = validarId(id);
    const campos = normalizar(body);
    if (!CAMPOS.some((c) => campos[c] !== undefined)) {
      throw new RequisicaoInvalidaError(`Informe ao menos um campo para alterar: ${CAMPOS.join(', ')}`);
    }
    const atual = await this.repo.buscarPorId(idValido);
    if (!atual) throw new NaoEncontradoError('Bloco de horario nao encontrado.');
    exigirIntervaloValido(campos.horarioInicio ?? atual.horario_inicio, campos.horarioFim ?? atual.horario_fim);
    await this._exigirTrocaDeRefeicaoPermitida(idValido, campos.refeicao, atual);
    return this.repo.atualizar(idValido, campos);
  }

  /**
   * Um bloco com reservas nao muda de refeicao: as reservas guardam a refeicao do bloco,
   * e mudar so o bloco quebraria a regra de uma reserva por refeicao.
   */
  async _exigirTrocaDeRefeicaoPermitida(id, novaRefeicao, atual) {
    if (novaRefeicao === undefined) return;
    const bloco = atual ?? (await this.repo.buscarPorId(id));
    if (!bloco || bloco.refeicao === novaRefeicao) return;
    const reservas = await this.repo.contarReservas(id);
    if (reservas > 0) {
      throw new ConflitoError(
        'Este bloco possui reservas e nao pode mudar de refeicao. Desative-o e crie um bloco novo.',
        { reservasVinculadas: reservas },
      );
    }
  }

  /**
   * RF021 - gera a grade do dia de uma vez: abertura, duracao de cada bloco,
   * quantidade de blocos e vagas por bloco. Por padrao desativa a grade atual
   * (blocos antigos continuam no historico das reservas).
   */
  async gerarGrade(body = {}) {
    const abertura = validarHora(body.horarioAbertura, 'horarioAbertura');
    const duracao = inteiroEntre(body.duracaoMinutos, 5, 480, 'duracaoMinutos');
    const quantidade = inteiroEntre(body.quantidade, 1, 50, 'quantidade');
    const capacidade = inteiroEntre(body.capacidadeMaxima, 1, CAPACIDADE_MAX, 'capacidadeMaxima');
    if (body.substituirGrade !== undefined && typeof body.substituirGrade !== 'boolean') {
      throw new RequisicaoInvalidaError('substituirGrade deve ser true ou false');
    }
    const substituir = body.substituirGrade !== false;
    const refeicao = body.refeicao === undefined ? REFEICAO_PADRAO : validarRefeicao(body.refeicao);

    const [h, m] = abertura.split(':').map(Number);
    if (h * 60 + m + duracao * quantidade > 24 * 60 - 1) {
      throw new RequisicaoInvalidaError('A grade passa da meia-noite. Reduza a quantidade ou a duracao.');
    }
    return this.repo.gerarGrade({
      abertura, duracao, quantidade, capacidade, substituir, refeicao, prefixoTitulo: tituloRefeicao(refeicao),
    });
  }

  /** DELETE: bloqueia se ja houve reservas (historico); nesse caso o caminho e PATCH { ativo: false } */
  async excluir(id) {
    const idValido = validarId(id);
    const bloco = await this.repo.buscarPorId(idValido);
    if (!bloco) throw new NaoEncontradoError('Bloco de horario nao encontrado.');
    const reservas = await this.repo.contarReservas(idValido);
    if (reservas > 0) {
      throw new ConflitoError(
        'Este bloco possui reservas vinculadas e nao pode ser excluido. Desative-o com PATCH { "ativo": false }.',
        { reservasVinculadas: reservas },
      );
    }
    await this.repo.remover(idValido);
    return bloco;
  }
}

module.exports = { BlocoHorarioService };
