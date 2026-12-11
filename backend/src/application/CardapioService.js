'use strict';

const { CardapioRepository } = require('../infrastructure/repositories/CardapioRepository');
const {
  RequisicaoInvalidaError, NaoEncontradoError, ConflitoError,
} = require('../domain/erros/AppErros');

/** Campos de texto do cardapio e o tamanho maximo aceito em cada um */
const LIMITES = { descricao: 1000, pratoPrincipal: 255, acompanhamento: 255, bebida: 255, opcaoVegetariana: 255 };
const CAMPOS_TEXTO = Object.keys(LIMITES);
const CAMPOS_OPCIONAIS = ['pratoPrincipal', 'acompanhamento', 'bebida', 'opcaoVegetariana'];

const REGEX_DATA = /^\d{4}-\d{2}-\d{2}$/;
const LIMITE_PADRAO = 30;
const LIMITE_MAXIMO = 100;

/** Valida YYYY-MM-DD e se a data realmente existe (rejeita 2026-02-31, por exemplo) */
function validarData(valor, campo = 'data') {
  if (typeof valor !== 'string' || !REGEX_DATA.test(valor)) {
    throw new RequisicaoInvalidaError(`${campo} deve estar no formato YYYY-MM-DD`);
  }
  const [a, m, d] = valor.split('-').map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    throw new RequisicaoInvalidaError(`${campo} nao e uma data valida: ${valor}`);
  }
  return valor;
}

function validarId(valor) {
  const n = Number(valor);
  if (!/^\d+$/.test(String(valor)) || !Number.isSafeInteger(n) || n <= 0) {
    throw new RequisicaoInvalidaError('id deve ser um numero inteiro positivo');
  }
  return n;
}

/**
 * Le os campos de texto que VIERAM no corpo (ausente = nao mexer), aplicando:
 *  - tipo string (ou null, que limpa um campo opcional);
 *  - trim e limite de tamanho;
 *  - descricao nunca pode ficar vazia/nula;
 *  - texto vazio em campo opcional vira null (limpar o campo).
 * Devolve so as chaves presentes, ja normalizadas.
 */
function normalizarTextos(body) {
  const saida = {};
  for (const campo of CAMPOS_TEXTO) {
    let v = body[campo];
    if (v === undefined) continue;
    const opcional = CAMPOS_OPCIONAIS.includes(campo);
    if (v === null) {
      if (!opcional) throw new RequisicaoInvalidaError(`${campo} nao pode ser nulo`);
    } else if (typeof v !== 'string') {
      throw new RequisicaoInvalidaError(`${campo} deve ser texto`);
    } else {
      v = v.trim();
      if (v.length > LIMITES[campo]) {
        throw new RequisicaoInvalidaError(`${campo} deve ter no maximo ${LIMITES[campo]} caracteres`);
      }
      if (v === '') {
        if (!opcional) throw new RequisicaoInvalidaError(`${campo} nao pode ser vazio`);
        v = null;
      }
    }
    saida[campo] = v;
  }
  return saida;
}

function temTexto(campos) {
  return CAMPOS_TEXTO.some((c) => campos[c] !== undefined && campos[c] !== null);
}

/** Texto de resumo montado a partir dos campos estruturados (quando descricao nao e enviada na criacao) */
function comporDescricao({ pratoPrincipal, acompanhamento, bebida, opcaoVegetariana }) {
  return [
    pratoPrincipal && `Prato principal: ${pratoPrincipal}`,
    acompanhamento && `Acompanhamento: ${acompanhamento}`,
    bebida && `Bebida: ${bebida}`,
    opcaoVegetariana && `Opcao vegetariana: ${opcaoVegetariana}`,
  ].filter(Boolean).join('. ');
}

const MSG_ALGUM_TEXTO = `Informe ao menos um dos campos: ${CAMPOS_TEXTO.join(', ')}`;

/**
 * Casos de uso do cardapio (CRUD). Concentra validacao e regras de negocio;
 * os controllers so traduzem HTTP <-> service, e o repositorio so fala SQL.
 */
class CardapioService {
  constructor(repositorio = new CardapioRepository()) {
    this.repo = repositorio;
  }

  /** RF001 - cardapio de uma data */
  async obterPorData(data) {
    validarData(data);
    const cardapio = await this.repo.buscarPorData(data);
    if (!cardapio) throw new NaoEncontradoError('Nao ha cardapio cadastrado para esta data.');
    return cardapio;
  }

  /** READ (um) */
  async obterPorId(id) {
    const cardapio = await this.repo.buscarPorId(validarId(id));
    if (!cardapio) throw new NaoEncontradoError('Cardapio nao encontrado.');
    return cardapio;
  }

  /**
   * READ (lista) - filtros opcionais por periodo (de/ate, inclusivos), paginacao e ordem.
   * @param {{de?: string, ate?: string, pagina?: string, limite?: string, ordem?: string}} filtros
   */
  async listar({ de, ate, pagina, limite, ordem } = {}) {
    if (de !== undefined) validarData(de, 'de');
    if (ate !== undefined) validarData(ate, 'ate');
    if (de && ate && de > ate) throw new RequisicaoInvalidaError('"de" nao pode ser depois de "ate"');

    const ordemFinal = (ordem ?? 'asc').toLowerCase();
    if (!['asc', 'desc'].includes(ordemFinal)) throw new RequisicaoInvalidaError('ordem deve ser asc ou desc');

    const paginaN = pagina === undefined ? 1 : validarId(pagina);
    let limiteN = LIMITE_PADRAO;
    if (limite !== undefined) {
      limiteN = validarId(limite);
      if (limiteN > LIMITE_MAXIMO) throw new RequisicaoInvalidaError(`limite deve ser no maximo ${LIMITE_MAXIMO}`);
    }

    const { itens, total } = await this.repo.listar({
      de, ate, ordem: ordemFinal, limite: limiteN, deslocamento: (paginaN - 1) * limiteN,
    });
    return {
      total,
      pagina: paginaN,
      limite: limiteN,
      totalPaginas: Math.ceil(total / limiteN),
      cardapios: itens,
    };
  }

  /** CREATE - falha com 409 se ja existir cardapio na data */
  async criar(body = {}) {
    const data = validarData(body.data);
    const campos = normalizarTextos(body);
    if (!temTexto(campos)) throw new RequisicaoInvalidaError(MSG_ALGUM_TEXTO);

    const descricao = campos.descricao ?? comporDescricao(campos);
    try {
      return await this.repo.criar({ data, ...campos, descricao });
    } catch (err) {
      throw this._traduzirErroBanco(err, data);
    }
  }

  /**
   * UPDATE total (PUT): substitui o registro. data e descricao obrigatorias;
   * campos opcionais nao enviados passam a ser null.
   */
  async substituir(id, body = {}) {
    const idN = validarId(id);
    const data = validarData(body.data);
    const campos = normalizarTextos(body);
    if (campos.descricao === undefined) throw new RequisicaoInvalidaError('descricao e obrigatoria no PUT (use PATCH para edicao parcial)');

    const atualizado = await this._atualizar(idN, {
      data,
      descricao: campos.descricao,
      pratoPrincipal: campos.pratoPrincipal ?? null,
      acompanhamento: campos.acompanhamento ?? null,
      bebida: campos.bebida ?? null,
      opcaoVegetariana: campos.opcaoVegetariana ?? null,
    }, data);
    return atualizado;
  }

  /**
   * UPDATE parcial (PATCH): so altera o que veio. Campo opcional enviado
   * como null (ou "") e LIMPO; descricao nunca pode ser limpa.
   */
  async atualizar(id, body = {}) {
    const idN = validarId(id);
    const campos = normalizarTextos(body);
    const mudancas = { ...campos };
    if (body.data !== undefined) mudancas.data = validarData(body.data);
    if (Object.keys(mudancas).length === 0) {
      throw new RequisicaoInvalidaError(`Informe ao menos um campo para alterar: data, ${CAMPOS_TEXTO.join(', ')}`);
    }
    return this._atualizar(idN, mudancas, mudancas.data);
  }

  /**
   * DELETE - se houver reservas vinculadas, exige confirmacao explicita
   * (forcar=true), pois a exclusao apaga em cascata reservas e check-ins.
   * @returns {{cardapio: object, reservasRemovidas: number}}
   */
  async excluir(id, { forcar = false } = {}) {
    const idN = validarId(id);
    const cardapio = await this.repo.buscarPorId(idN);
    if (!cardapio) throw new NaoEncontradoError('Cardapio nao encontrado.');

    const reservas = await this.repo.contarReservas(idN);
    if (reservas > 0 && !forcar) {
      throw new ConflitoError(
        `Este cardapio possui ${reservas} reserva(s) vinculada(s). Excluir apagaria tambem as reservas e os check-ins. `
        + 'Repita a requisicao com ?forcar=true para confirmar.',
        { reservasVinculadas: reservas },
      );
    }
    await this.repo.remover(idN);
    return { cardapio, reservasRemovidas: reservas };
  }

  /**
   * Endpoint legado "salvar por data" (PUT /api/cozinha/cardapio): cria se
   * nao existir, atualiza se existir (campo ausente mantem o valor atual).
   */
  async salvarPorData(body = {}) {
    const data = validarData(body.data);
    const campos = normalizarTextos(body);
    if (!temTexto(campos)) throw new RequisicaoInvalidaError(MSG_ALGUM_TEXTO);

    let descricao = campos.descricao;
    if (descricao === undefined) {
      const existente = await this.repo.buscarPorData(data);
      if (!existente) descricao = comporDescricao(campos);
    }
    return this.repo.upsert({ data, ...campos, descricao });
  }

  async _atualizar(id, mudancas, dataNova) {
    try {
      const atualizado = await this.repo.atualizar(id, mudancas);
      if (!atualizado) throw new NaoEncontradoError('Cardapio nao encontrado.');
      return atualizado;
    } catch (err) {
      throw this._traduzirErroBanco(err, dataNova);
    }
  }

  /** unique_violation (23505) em cardapios.data vira 409 amigavel; o resto segue como veio */
  _traduzirErroBanco(err, data) {
    if (err && err.code === '23505') return new ConflitoError(`Ja existe um cardapio cadastrado para a data ${data}.`);
    return err;
  }
}

module.exports = { CardapioService, validarData, validarId, comporDescricao };
