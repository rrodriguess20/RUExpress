'use strict';

const { CardapioRepository } = require('../infrastructure/repositories/CardapioRepository');
const {
  RequisicaoInvalidaError, NaoEncontradoError, ConflitoError,
} = require('../domain/erros/AppErros');
const { validarRefeicao, nomeRefeicao, REFEICAO_PADRAO } = require('../domain/refeicoes');
const { ConfiguracaoRefeicaoService } = require('./ConfiguracaoRefeicaoService');
const { BlocoRepository } = require('../infrastructure/repositories/BlocoRepository');

/** Campos de texto do cardapio e o tamanho maximo aceito em cada um */
const LIMITES = { descricao: 1000, pratoPrincipal: 255, acompanhamento: 255, bebida: 255, opcaoVegetariana: 255, pratoVegetariano: 255 };
const CAMPOS_TEXTO = Object.keys(LIMITES);
const CAMPOS_OPCIONAIS = ['pratoPrincipal', 'acompanhamento', 'bebida', 'opcaoVegetariana', 'pratoVegetariano'];
/** Dias da grade semanal: segunda a sabado */
const DIAS_DA_SEMANA = 6;
const MAX_ITENS_LOTE = 60;
/** Maior intervalo aceito na consulta por periodo (dias, contando as duas pontas) */
const MAX_DIAS_CONSULTA = 31;
const DIAS_EXTENSO = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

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

const MSG_PRATO_VEGETARIANO = 'prato_vegetariano e obrigatorio quando tem_opcao_vegetariana e true';

/**
 * Junta os formatos da opcao vegetariana num so:
 *  - novo: temOpcaoVegetariana (booleano) + pratoVegetariano (texto);
 *  - antigo: opcaoVegetariana (texto; vazio = sem opcao).
 * Devolve {} quando o corpo nao fala do assunto (nao mexer). A coluna antiga
 * `opcao_vegetariana` continua espelhando o prato, para quem ainda le ela.
 * `pratoAtual` permite marcar a opcao num cardapio que ja tem o prato.
 */
function resolverVegetariana(body, campos, pratoAtual = null) {
  const tem = body.temOpcaoVegetariana;
  if (tem !== undefined && typeof tem !== 'boolean') {
    throw new RequisicaoInvalidaError('temOpcaoVegetariana deve ser true ou false');
  }
  const enviado = campos.pratoVegetariano !== undefined ? campos.pratoVegetariano : campos.opcaoVegetariana;
  if (tem === undefined && enviado === undefined) return {};

  const ligada = tem ?? enviado !== null;
  const prato = ligada ? (enviado !== undefined ? enviado : pratoAtual) : null;
  if (ligada && !prato) throw new RequisicaoInvalidaError(MSG_PRATO_VEGETARIANO);
  return { temOpcaoVegetariana: ligada, pratoVegetariano: prato, opcaoVegetariana: prato };
}

/** 'YYYY-MM-DD' + n dias */
function somarDias(data, n) {
  const d = new Date(`${data}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Hoje (fuso do servidor) como YYYY-MM-DD */
function hojeLocal() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

/** Dia da semana por extenso de uma data YYYY-MM-DD */
function diaDaSemana(data) {
  return DIAS_EXTENSO[new Date(`${data}T00:00:00Z`).getUTCDay()];
}

/** Segunda-feira da semana da data */
function segundaDaSemana(data) {
  const diaSemana = new Date(`${data}T00:00:00Z`).getUTCDay(); // 0 = domingo
  return somarDias(data, diaSemana === 0 ? -6 : 1 - diaSemana);
}

/**
 * Casos de uso do cardapio (CRUD). Concentra validacao e regras de negocio;
 * os controllers so traduzem HTTP <-> service, e o repositorio so fala SQL.
 */
class CardapioService {
  constructor(repositorio = new CardapioRepository(), configuracao = new ConfiguracaoRefeicaoService(), blocos = new BlocoRepository()) {
    this.repo = repositorio;
    this.configuracao = configuracao;
    this.blocos = blocos;
  }

  /**
   * RF001 - cardapios de um dia (visao do aluno): so as refeicoes ativas.
   * `cardapio` (compatibilidade) e o da refeicao pedida ou, sem pedido, o almoco
   * (ou a primeira refeicao do dia); `cardapios` traz todas.
   */
  async obterPorData(data, tipoRefeicao) {
    validarData(data);
    const tipo = tipoRefeicao === undefined || tipoRefeicao === '' ? null : validarRefeicao(tipoRefeicao, 'tipoRefeicao');
    const mapa = await this.configuracao.mapa();
    const cardapios = (await this.repo.listarPorData(data))
      .filter((c) => mapa[c.tipo_refeicao]?.ativo)
      .map((c) => this._paraAluno(c, mapa));
    const cardapio = tipo
      ? cardapios.find((c) => c.tipo_refeicao === tipo)
      : cardapios.find((c) => c.tipo_refeicao === REFEICAO_PADRAO) || cardapios[0];
    if (!cardapio) throw new NaoEncontradoError('Nao ha cardapio cadastrado para esta data.');
    return { cardapio, cardapios };
  }

  /**
   * Consulta por intervalo (aluno e cozinha): so refeicoes ativas, com todos os campos.
   * Sem datas, devolve a semana atual (segunda a sabado). Maximo de 31 dias.
   * `refeicoesAtivas` permite montar as linhas da grade mesmo nos dias sem cadastro.
   */
  async obterPeriodo({ dataInicio, dataFim } = {}) {
    const semData = (v) => v === undefined || v === '';
    if (semData(dataInicio) !== semData(dataFim)) {
      throw new RequisicaoInvalidaError('Informe dataInicio e dataFim juntos (ou nenhum, para a semana atual)');
    }
    let inicio;
    let fim;
    if (semData(dataInicio)) {
      inicio = segundaDaSemana(hojeLocal());
      fim = somarDias(inicio, DIAS_DA_SEMANA - 1);
    } else {
      inicio = validarData(dataInicio, 'dataInicio');
      fim = validarData(dataFim, 'dataFim');
    }
    if (inicio > fim) throw new RequisicaoInvalidaError('dataInicio nao pode ser depois de dataFim');
    const dias = Math.round((new Date(`${fim}T00:00:00Z`) - new Date(`${inicio}T00:00:00Z`)) / 86400000) + 1;
    if (dias > MAX_DIAS_CONSULTA) throw new RequisicaoInvalidaError(`O periodo pode ter no maximo ${MAX_DIAS_CONSULTA} dias`);

    const configuracao = await this.configuracao.obter();
    const ativas = configuracao.refeicoes.filter((r) => r.ativo);
    const titulos = Object.fromEntries(ativas.map((r) => [r.tipo_refeicao, r.titulo]));
    const mapa = Object.fromEntries(configuracao.refeicoes.map(
      (r) => [r.tipo_refeicao, { ativo: r.ativo, aceitaVegetariano: r.aceita_vegetariano }]
    ));

    const janelas = await this.blocos.janelasPorRefeicao();
    const cardapios = (await this.repo.listarPorPeriodo(inicio, fim))
      .filter((c) => titulos[c.tipo_refeicao])
      .map((c) => ({
        ...this._paraAluno(c, mapa),
        dia_semana: diaDaSemana(c.data),
        titulo_refeicao: titulos[c.tipo_refeicao],
      }));
    return {
      dataInicio: inicio,
      dataFim: fim,
      refeicoesAtivas: ativas.map((r) => ({
        tipo_refeicao: r.tipo_refeicao,
        titulo_refeicao: r.titulo,
        ordem: r.ordem,
        horario_inicio: janelas[r.tipo_refeicao]?.horario_inicio ?? null,
        horario_fim: janelas[r.tipo_refeicao]?.horario_fim ?? null,
      })),
      total: cardapios.length,
      cardapios,
    };
  }

  /** Esconde a opcao vegetariana quando a cozinha a desabilitou na configuracao */
  _paraAluno(cardapio, mapa) {
    if (mapa[cardapio.tipo_refeicao]?.aceitaVegetariano) return cardapio;
    return { ...cardapio, tem_opcao_vegetariana: false, prato_vegetariano: null, opcao_vegetariana: null };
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
  async listar({ de, ate, pagina, limite, ordem, tipoRefeicao } = {}, { somenteAtivas = false } = {}) {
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

    let tipos;
    if (tipoRefeicao !== undefined && tipoRefeicao !== '') tipos = [validarRefeicao(tipoRefeicao, 'tipoRefeicao')];
    let mapa = null;
    if (somenteAtivas) {
      mapa = await this.configuracao.mapa();
      tipos = (tipos ?? Object.keys(mapa)).filter((t) => mapa[t]?.ativo);
    }

    const resultado = await this.repo.listar({
      de, ate, tipos, ordem: ordemFinal, limite: limiteN, deslocamento: (paginaN - 1) * limiteN,
    });
    const { total } = resultado;
    const itens = mapa ? resultado.itens.map((c) => this._paraAluno(c, mapa)) : resultado.itens;
    return {
      total,
      pagina: paginaN,
      limite: limiteN,
      totalPaginas: Math.ceil(total / limiteN),
      cardapios: itens,
    };
  }

  /**
   * Grade da semana (segunda a sabado) que contem `dataInicio`: os dias cruzados com
   * as refeicoes ativas, mais a configuracao usada.
   */
  async obterSemana(dataInicio) {
    const inicio = segundaDaSemana(validarData(dataInicio, 'dataInicio'));
    const fim = somarDias(inicio, DIAS_DA_SEMANA - 1);
    const configuracao = await this.configuracao.obter();
    const ativas = configuracao.refeicoes.filter((r) => r.ativo).map((r) => r.tipo_refeicao);
    const cardapios = await this.repo.listarPorPeriodo(inicio, fim);

    const dias = Array.from({ length: DIAS_DA_SEMANA }, (_, i) => {
      const data = somarDias(inicio, i);
      return {
        data,
        refeicoes: Object.fromEntries(ativas.map(
          (t) => [t, cardapios.find((c) => c.data === data && c.tipo_refeicao === t) || null]
        )),
      };
    });
    return { dataInicio: inicio, dataFim: fim, configuracao, dias };
  }

  /**
   * Salva a grade da semana numa transacao: atualiza o que existe e cria o que foi
   * preenchido. Item totalmente vazio e ignorado (nunca apaga cardapio, para nao
   * levar reservas junto).
   * @param {{itens: object[]}} body
   */
  async salvarSemana(body = {}) {
    const { itens } = body;
    if (!Array.isArray(itens) || itens.length === 0) throw new RequisicaoInvalidaError('itens deve ser uma lista com ao menos um cardapio');
    if (itens.length > MAX_ITENS_LOTE) throw new RequisicaoInvalidaError(`itens aceita no maximo ${MAX_ITENS_LOTE} cardapios`);
    const mapa = await this.configuracao.mapa();

    const vistos = new Set();
    const prontos = [];
    let ignorados = 0;
    itens.forEach((item, i) => {
      try {
        const data = validarData(item?.data);
        const tipoRefeicao = validarRefeicao(item.tipoRefeicao, 'tipoRefeicao');
        const chave = `${data} ${tipoRefeicao}`;
        if (vistos.has(chave)) throw new RequisicaoInvalidaError('data e refeicao repetidas no envio');
        vistos.add(chave);

        const { descricao: textoDescricao, ...resto } = item;
        const campos = normalizarTextos(resto);
        const descricao = typeof textoDescricao === 'string' && textoDescricao.trim() !== ''
          ? normalizarTextos({ descricao: textoDescricao }).descricao
          : undefined;
        const preenchido = descricao !== undefined || temTexto(campos) || item.temOpcaoVegetariana === true;
        if (!preenchido) { ignorados += 1; return; }

        if (!mapa[tipoRefeicao]?.ativo) throw new RequisicaoInvalidaError(`${nomeRefeicao(tipoRefeicao)} esta desativada na configuracao`);
        const vegetariana = resolverVegetariana(item, campos);
        if (vegetariana.temOpcaoVegetariana && !mapa[tipoRefeicao].aceitaVegetariano) {
          throw new RequisicaoInvalidaError('A opcao vegetariana esta desabilitada na configuracao');
        }
        const dados = { ...campos, ...vegetariana };
        const resumo = descricao ?? comporDescricao(dados);
        if (!resumo) throw new RequisicaoInvalidaError('preencha o prato principal ou a descricao');
        prontos.push({ data, tipoRefeicao, ...dados, descricao: resumo });
      } catch (err) {
        if (err instanceof RequisicaoInvalidaError) {
          throw new RequisicaoInvalidaError(`${item?.data ?? `item ${i + 1}`} (${item?.tipoRefeicao ?? '?'}): ${err.message}`);
        }
        throw err;
      }
    });

    const resultado = prontos.length ? await this.repo.upsertLote(prontos) : { criados: 0, atualizados: 0, cardapios: [] };
    return { ...resultado, ignorados };
  }

  /** CREATE - falha com 409 se ja existir cardapio na data e refeicao */
  async criar(body = {}) {
    const data = validarData(body.data);
    const tipoRefeicao = body.tipoRefeicao === undefined ? REFEICAO_PADRAO : validarRefeicao(body.tipoRefeicao, 'tipoRefeicao');
    const campos = normalizarTextos(body);
    if (!temTexto(campos)) throw new RequisicaoInvalidaError(MSG_ALGUM_TEXTO);

    const dados = { ...campos, ...resolverVegetariana(body, campos) };
    const descricao = dados.descricao ?? comporDescricao(dados);
    try {
      return await this.repo.criar({ data, tipoRefeicao, ...dados, descricao });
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

    const vegetariana = resolverVegetariana(body, campos);
    return this._atualizar(idN, {
      data,
      tipoRefeicao: body.tipoRefeicao === undefined ? undefined : validarRefeicao(body.tipoRefeicao, 'tipoRefeicao'),
      descricao: campos.descricao,
      pratoPrincipal: campos.pratoPrincipal ?? null,
      acompanhamento: campos.acompanhamento ?? null,
      bebida: campos.bebida ?? null,
      opcaoVegetariana: null,
      temOpcaoVegetariana: false,
      pratoVegetariano: null,
      ...vegetariana,
    }, data);
  }

  /**
   * UPDATE parcial (PATCH): so altera o que veio. Campo opcional enviado
   * como null (ou "") e LIMPO; descricao nunca pode ser limpa.
   */
  async atualizar(id, body = {}) {
    const idN = validarId(id);
    const campos = normalizarTextos(body);
    let pratoAtual = null;
    if (body.temOpcaoVegetariana === true) pratoAtual = (await this.repo.buscarPorId(idN))?.prato_vegetariano ?? null;
    const mudancas = { ...campos, ...resolverVegetariana(body, campos, pratoAtual) };
    if (body.data !== undefined) mudancas.data = validarData(body.data);
    if (body.tipoRefeicao !== undefined) mudancas.tipoRefeicao = validarRefeicao(body.tipoRefeicao, 'tipoRefeicao');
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

    const tipoRefeicao = body.tipoRefeicao === undefined ? REFEICAO_PADRAO : validarRefeicao(body.tipoRefeicao, 'tipoRefeicao');
    // Neste endpoint campo ausente (ou nulo) mantem o valor atual
    const semNulos = Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== null));
    const dados = { ...semNulos, ...resolverVegetariana(body, semNulos) };

    let descricao = dados.descricao;
    if (descricao === undefined) {
      const existente = await this.repo.buscarPorDataTipo(data, tipoRefeicao);
      if (!existente) descricao = comporDescricao(dados);
    }
    return this.repo.upsert({ data, tipoRefeicao, ...dados, descricao });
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
    if (err && err.code === '23505') return new ConflitoError(`Ja existe um cardapio cadastrado para a data ${data} nesta refeicao.`);
    return err;
  }
}

module.exports = { CardapioService, validarData, validarId, comporDescricao, resolverVegetariana, segundaDaSemana };
