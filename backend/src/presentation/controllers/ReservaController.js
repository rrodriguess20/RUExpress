'use strict';

const crypto = require('crypto');
const { ReservaRepository } = require('../../infrastructure/repositories/ReservaRepository');
const { ControleFluxoRepository } = require('../../infrastructure/repositories/ControleFluxoRepository');
const { BlocoRepository } = require('../../infrastructure/repositories/BlocoRepository');
const { CardapioRepository } = require('../../infrastructure/repositories/CardapioRepository');
const { ConfiguracaoService } = require('../../application/ConfiguracaoService');
const { gerarQrCodeDataUrl } = require('../../infrastructure/qrcode/gerarQrCode');
const { janelaDoBloco, formatarDataHora, dataLocalISO, agoraLocalSQL } = require('../../domain/janelaReserva');
const { AcessoNegadoError, RequisicaoInvalidaError, ConflitoError } = require('../../domain/erros/AppErros');
const { transacao } = require('../../infrastructure/db/pool');
const { validarRefeicao, nomeRefeicao, IDS_REFEICAO } = require('../../domain/refeicoes');
const { ConfiguracaoRefeicaoService } = require('../../application/ConfiguracaoRefeicaoService');

const MSG_RESERVA_DUPLICADA = 'Usuario ja possui uma reserva ativa para esta refeicao neste dia.';

const reservaRepository = new ReservaRepository();
const refeicaoService = new ConfiguracaoRefeicaoService();
const controleFluxoRepository = new ControleFluxoRepository();
const blocoRepository = new BlocoRepository();
const cardapioRepository = new CardapioRepository();
const configuracaoService = new ConfiguracaoService();

/** Aceita inteiro positivo (number ou texto de digitos); qualquer outra coisa e 400 */
function idInteiro(valor, campo) {
  const n = typeof valor === 'string' && /^\d+$/.test(valor.trim()) ? Number(valor) : valor;
  if (!Number.isSafeInteger(n) || n <= 0) throw new RequisicaoInvalidaError(`${campo} deve ser um inteiro positivo`);
  return n;
}

/** Ja houve entrada na portaria para esta reserva? */
async function entradaRegistrada(reservaId) {
  const controle = await controleFluxoRepository.buscarPorReserva(reservaId);
  return Boolean(controle && controle.check_in);
}

/** Marca como EXPIRADA as reservas cujo bloco ja terminou (antes de qualquer leitura ou acao) */
async function expirarVencidas() {
  await reservaRepository.expirarVencidas(agoraLocalSQL());
}

/** 23505 no indice reservas_ativa_por_usuario_dia = segunda reserva ativa no mesmo dia (RF006) */
function traduzirReservaDuplicada(err) {
  if (err && err.code === '23505' && /reservas_ativa_por_usuario_dia/.test(err.constraint || err.message)) {
    return new ConflitoError(MSG_RESERVA_DUPLICADA);
  }
  return err;
}

function gerarCodigo() {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

/** Devolve a reserva com o QR Code (imagem) do seu codigo_qr */
async function comQrCode(reserva) {
  return { ...reserva, qrCode: await gerarQrCodeDataUrl(reserva.codigo_qr) };
}

class ReservaController {
  constructor() {
    this.reservar = this.reservar.bind(this);
    this.minhaReserva = this.minhaReserva.bind(this);
    this.minhasReservas = this.minhasReservas.bind(this);
    this.historico = this.historico.bind(this);
    this.listarCozinha = this.listarCozinha.bind(this);
    this.trocar = this.trocar.bind(this);
    this.cancelar = this.cancelar.bind(this);
  }

  /**
   * RF004/RF005/RF006/RF007 - a reserva e sempre do aluno logado (token).
   * Respeita a antecedencia configurada pela cozinha (RF021) e devolve o QR Code do passe.
   */
  async reservar(req, res, next) {
    try {
      await expirarVencidas();
      const { data, tipoRefeicao } = req.body;
      const querVegetariana = req.body.opcaoVegetariana ?? false;
      if (typeof querVegetariana !== 'boolean') throw new RequisicaoInvalidaError('opcaoVegetariana deve ser true ou false');
      const blocoId = idInteiro(req.body.blocoId, 'blocoId');
      const usuarioId = req.usuario.id;
      if (req.body.usuarioId !== undefined && idInteiro(req.body.usuarioId, 'usuarioId') !== usuarioId) {
        throw new AcessoNegadoError('Voce so pode reservar para o seu proprio usuario.');
      }

      const bloco = await blocoRepository.buscarPorId(blocoId);
      if (!bloco) return res.status(404).json({ status: 'ERRO', mensagem: 'Bloco de horario nao encontrado.' });
      if (!bloco.ativo) return res.status(409).json({ status: 'ERRO', mensagem: 'Este bloco de horario esta desativado.' });

      // tipoRefeicao e opcional; clientes antigos mandam texto livre ('padrao'), que e ignorado
      const pedida = typeof tipoRefeicao === 'string' ? tipoRefeicao.trim().toUpperCase() : null;
      if (IDS_REFEICAO.includes(pedida) && pedida !== bloco.refeicao) {
        throw new RequisicaoInvalidaError(`Este bloco e de ${nomeRefeicao(bloco.refeicao)}, nao de ${nomeRefeicao(pedida)}.`);
      }
      const configuracao = (await refeicaoService.mapa())[bloco.refeicao];
      if (!configuracao?.ativo) {
        return res.status(409).json({ status: 'ERRO', mensagem: `${nomeRefeicao(bloco.refeicao)} nao esta sendo oferecida.` });
      }

      const cardapio = await cardapioRepository.buscarPorDataTipo(data, bloco.refeicao);
      if (!cardapio) return res.status(404).json({ status: 'ERRO', mensagem: 'Cardapio (dia) nao encontrado. Cadastre o cardapio do dia primeiro.' });
      if (querVegetariana && !(cardapio.tem_opcao_vegetariana && configuracao.aceitaVegetariano)) {
        return res.status(409).json({ status: 'ERRO', mensagem: 'Esta refeicao nao tem opcao vegetariana neste dia.' });
      }

      // RF006 - uma reserva ativa por usuario por refeicao (turno) por dia
      const existente = await reservaRepository.buscarAtivaDoUsuarioNoDia(usuarioId, cardapio.id, bloco.refeicao);
      if (existente) return res.status(409).json({ status: 'ERRO', mensagem: MSG_RESERVA_DUPLICADA });

      // Janela de reserva: ainda fechada (antes da antecedencia) ou ja encerrada
      const antecedencia = await configuracaoService.obterAntecedenciaReservaMinutos();
      const janela = janelaDoBloco(bloco, data, antecedencia);
      if (janela.estado === 'ENCERRADA') return res.status(409).json({ status: 'ERRO', mensagem: 'Este bloco de horario ja encerrou.' });
      if (janela.estado === 'AINDA_FECHADA') {
        return res.status(409).json({
          status: 'ERRO',
          mensagem: `Reservas para este bloco abrem em ${formatarDataHora(janela.abreEm)}.`,
          abreEm: janela.abreEm,
        });
      }

      // RF005/RF006 dentro de uma transacao: o aluno e o bloco ficam bloqueados enquanto
      // as vagas sao contadas e a reserva e criada (requisicoes simultaneas esperam a vez)
      const reserva = await transacao(async (q) => {
        await reservaRepository.travarUsuario(usuarioId, q);
        await reservaRepository.travarBloco(bloco.id, q);
        if (await reservaRepository.buscarAtivaDoUsuarioNoDia(usuarioId, cardapio.id, bloco.refeicao, q)) {
          throw new ConflitoError(MSG_RESERVA_DUPLICADA);
        }
        const ocupadas = await reservaRepository.contarOcupacao(bloco.id, cardapio.id, q);
        if (ocupadas >= bloco.capacidade_maxima) throw new ConflitoError('Bloco esta lotado.');
        return reservaRepository.criar({
          usuarioId, blocoId: bloco.id, cardapioId: cardapio.id, codigoQr: gerarCodigo(), refeicao: bloco.refeicao,
          opcaoVegetariana: querVegetariana,
        }, q);
      });
      res.status(201).json({ status: 'OK', mensagem: 'Reserva criada com sucesso.', reserva: await comQrCode(reserva) });
    } catch (err) {
      if (err.code === '23503') return res.status(404).json({ status: 'ERRO', mensagem: 'usuarioId informado nao existe.' });
      next(traduzirReservaDuplicada(err));
    }
  }

  /** Passe de uma reserva: reserva com QR Code, bloco, se a entrada ja foi registrada e a janela de entrada */
  async _passe(reserva, data, antecedencia) {
    const bloco = await blocoRepository.buscarPorId(reserva.bloco_id);
    const janela = janelaDoBloco(bloco, data, antecedencia);
    return {
      refeicao: reserva.refeicao,
      reserva: await comQrCode(reserva),
      bloco,
      entradaRegistrada: await entradaRegistrada(reserva.id),
      entrada: { inicio: janela.inicio, fim: janela.fim },
    };
  }

  /**
   * RF007/RF008 - reserva ativa do aluno logado numa data, com o passe (QR Code) e o bloco.
   * `?refeicao=` escolhe o turno; sem ele, devolve a primeira reserva ativa do dia
   * (compatibilidade). Para todas as refeicoes do dia, use GET /reservas/minhas.
   */
  async minhaReserva(req, res, next) {
    try {
      const refeicao = req.query.refeicao === undefined || req.query.refeicao === '' ? null : validarRefeicao(req.query.refeicao);
      await expirarVencidas();
      if ((await cardapioRepository.listarPorData(req.query.data)).length === 0) {
        return res.status(404).json({ status: 'ERRO', mensagem: 'Cardapio (dia) nao encontrado.' });
      }

      const doDia = await reservaRepository.listarAtivasDoUsuarioNaData(req.usuario.id, req.query.data);
      const reserva = doDia.find((r) => !refeicao || r.refeicao === refeicao);
      if (!reserva) {
        const quando = refeicao ? `para ${nomeRefeicao(refeicao)} nesta data` : 'para esta data';
        return res.status(404).json({ status: 'ERRO', mensagem: `Voce nao tem reserva ativa ${quando}.` });
      }
      const antecedencia = await configuracaoService.obterAntecedenciaReservaMinutos();
      res.json({ status: 'OK', ...(await this._passe(reserva, req.query.data, antecedencia)) });
    } catch (err) { next(err); }
  }

  /** Todas as reservas ativas do aluno logado numa data (uma por refeicao), cada uma com o seu passe */
  async minhasReservas(req, res, next) {
    try {
      await expirarVencidas();
      const antecedencia = await configuracaoService.obterAntecedenciaReservaMinutos();
      const reservas = await reservaRepository.listarAtivasDoUsuarioNaData(req.usuario.id, req.query.data);
      const passes = [];
      for (const r of reservas) passes.push(await this._passe(r, req.query.data, antecedencia));
      res.json({ status: 'OK', data: req.query.data, reservas: passes });
    } catch (err) { next(err); }
  }

  /** Historico de refeicoes anteriores do aluno logado (paginado) */
  async historico(req, res, next) {
    try {
      await expirarVencidas();
      const limite = Math.min(Math.max(parseInt(req.query.limite, 10) || 20, 1), 100);
      const pagina = Math.max(parseInt(req.query.pagina, 10) || 1, 1);
      const { itens, total } = await reservaRepository.listarHistoricoDoUsuario(
        req.usuario.id, dataLocalISO(), { limite, deslocamento: (pagina - 1) * limite }
      );
      res.json({ status: 'OK', total, pagina, limite, itens });
    } catch (err) { next(err); }
  }

  /** Cozinha: lista reservas com filtros (de, ate, usuarioId, blocoId, status) e paginacao */
  async listarCozinha(req, res, next) {
    try {
      await expirarVencidas();
      const q = req.query;
      const REGEX_DATA = /^\d{4}-\d{2}-\d{2}$/;
      for (const campo of ['de', 'ate']) {
        if (q[campo] !== undefined && !REGEX_DATA.test(String(q[campo]))) {
          throw new RequisicaoInvalidaError(`${campo} deve estar no formato YYYY-MM-DD`);
        }
      }
      if (q.de && q.ate && q.de > q.ate) throw new RequisicaoInvalidaError('"de" nao pode ser depois de "ate"');
      const status = q.status === undefined || q.status === '' ? undefined : String(q.status).toUpperCase();
      if (status !== undefined && !['CONFIRMADA', 'CANCELADA', 'EXPIRADA', 'UTILIZADA'].includes(status)) {
        throw new RequisicaoInvalidaError('status deve ser CONFIRMADA, CANCELADA, EXPIRADA ou UTILIZADA');
      }
      const refeicao = q.refeicao === undefined || q.refeicao === '' ? undefined : validarRefeicao(q.refeicao);
      const usuarioId = q.usuarioId === undefined ? undefined : idInteiro(q.usuarioId, 'usuarioId');
      const blocoId = q.blocoId === undefined ? undefined : idInteiro(q.blocoId, 'blocoId');
      const limite = Math.min(Math.max(parseInt(q.limite, 10) || 20, 1), 100);
      const pagina = Math.max(parseInt(q.pagina, 10) || 1, 1);

      const { itens, total } = await reservaRepository.listarParaCozinha({
        de: q.de || undefined, ate: q.ate || undefined, usuarioId, blocoId, status, refeicao,
        limite, deslocamento: (pagina - 1) * limite,
      });
      res.json({ status: 'OK', total, pagina, limite, totalPaginas: Math.ceil(total / limite), itens });
    } catch (err) { next(err); }
  }

  /** So o dono da reserva pode trocar/cancelar */
  _exigirDono(reserva, usuario) {
    if (reserva.usuario_id !== usuario.id) throw new AcessoNegadoError('Esta reserva pertence a outro usuario.');
  }

  /** Janela (ABERTA/AINDA_FECHADA/ENCERRADA) do bloco atual de uma reserva, no seu dia de servico */
  async _janelaDaReserva(reserva) {
    const cardapio = await cardapioRepository.buscarPorId(reserva.cardapio_id);
    const bloco = await blocoRepository.buscarPorId(reserva.bloco_id);
    const antecedencia = await configuracaoService.obterAntecedenciaReservaMinutos();
    return janelaDoBloco(bloco, cardapio.data, antecedencia);
  }

  /** RF009 - trocar de bloco (enquanto houver vaga e o novo bloco estiver aberto) */
  async trocar(req, res, next) {
    try {
      const { data, codigo } = req.body;
      const novoBlocoId = idInteiro(req.body.novoBlocoId, 'novoBlocoId');
      const reservaAtual = await reservaRepository.buscarPorCodigo(codigo);
      if (!reservaAtual) return res.status(404).json({ status: 'ERRO', mensagem: 'Reserva nao encontrada para este codigo.' });
      this._exigirDono(reservaAtual, req.usuario);
      if (reservaAtual.status === 'CANCELADA') return res.status(409).json({ status: 'ERRO', mensagem: 'Reserva ja cancelada.' });
      if (reservaAtual.status === 'EXPIRADA') return res.status(409).json({ status: 'ERRO', mensagem: 'Reserva expirada: o horario do bloco ja terminou.' });
      if (await entradaRegistrada(reservaAtual.id)) {
        return res.status(409).json({ status: 'ERRO', mensagem: 'Entrada ja registrada: a reserva nao pode mais ser cancelada nem trocada.' });
      }
      if ((await this._janelaDaReserva(reservaAtual)).estado === 'ENCERRADA') {
        return res.status(409).json({ status: 'ERRO', mensagem: 'Nao e possivel trocar de bloco depois que o bloco terminou.' });
      }

      const cardapio = await cardapioRepository.buscarPorId(reservaAtual.cardapio_id);
      if (cardapio.data !== data) {
        return res.status(409).json({ status: 'ERRO', mensagem: 'So e possivel trocar para outro horario do mesmo dia da reserva.' });
      }
      const novoBloco = await blocoRepository.buscarPorId(novoBlocoId);
      if (!novoBloco) return res.status(404).json({ status: 'ERRO', mensagem: 'Novo bloco nao encontrado.' });
      if (!novoBloco.ativo) return res.status(409).json({ status: 'ERRO', mensagem: 'O novo bloco de horario esta desativado.' });
      // A troca e so de horario: mudar de refeicao e cancelar e reservar a outra
      if (novoBloco.refeicao !== reservaAtual.refeicao) {
        return res.status(409).json({
          status: 'ERRO',
          mensagem: `So e possivel trocar para outro horario da mesma refeicao (${nomeRefeicao(reservaAtual.refeicao)}).`,
        });
      }

      const antecedencia = await configuracaoService.obterAntecedenciaReservaMinutos();
      const janela = janelaDoBloco(novoBloco, data, antecedencia);
      if (janela.estado === 'ENCERRADA') return res.status(409).json({ status: 'ERRO', mensagem: 'Novo bloco ja encerrou.' });
      if (janela.estado === 'AINDA_FECHADA') {
        return res.status(409).json({ status: 'ERRO', mensagem: `Reservas para o novo bloco abrem em ${formatarDataHora(janela.abreEm)}.`, abreEm: janela.abreEm });
      }

      // Conta as vagas e troca com o novo bloco bloqueado (evita overbooking em trocas simultaneas)
      const reserva = await transacao(async (q) => {
        await reservaRepository.travarBloco(novoBloco.id, q);
        const ocupadas = await reservaRepository.contarOcupacao(novoBloco.id, cardapio.id, q);
        if (ocupadas >= novoBloco.capacidade_maxima) throw new ConflitoError('Novo bloco esta lotado.');
        return reservaRepository.trocarBloco(reservaAtual.id, novoBloco.id, q);
      });
      res.json({ status: 'OK', mensagem: 'Bloco trocado com sucesso.', reserva: await comQrCode(reserva) });
    } catch (err) { next(err); }
  }

  /** RF010 - cancelar a reserva */
  async cancelar(req, res, next) {
    try {
      const { codigo } = req.body;
      const reservaAtual = await reservaRepository.buscarPorCodigo(codigo);
      if (!reservaAtual) return res.status(404).json({ status: 'ERRO', mensagem: 'Reserva nao encontrada para este codigo.' });
      this._exigirDono(reservaAtual, req.usuario);
      if (reservaAtual.status === 'CANCELADA') return res.status(409).json({ status: 'ERRO', mensagem: 'Reserva ja cancelada.' });
      if (reservaAtual.status === 'EXPIRADA') return res.status(409).json({ status: 'ERRO', mensagem: 'Reserva expirada: o horario do bloco ja terminou.' });
      if (await entradaRegistrada(reservaAtual.id)) {
        return res.status(409).json({ status: 'ERRO', mensagem: 'Entrada ja registrada: a reserva nao pode mais ser cancelada nem trocada.' });
      }
      if ((await this._janelaDaReserva(reservaAtual)).estado === 'ENCERRADA') {
        return res.status(409).json({ status: 'ERRO', mensagem: 'Nao e possivel cancelar depois que o bloco terminou.' });
      }
      const reserva = await reservaRepository.cancelar(reservaAtual.id);
      res.json({ status: 'OK', mensagem: 'Reserva cancelada.', reserva });
    } catch (err) { next(err); }
  }
}

module.exports = { ReservaController };
