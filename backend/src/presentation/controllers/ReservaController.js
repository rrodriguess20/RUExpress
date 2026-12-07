'use strict';

const crypto = require('crypto');
const { ReservaRepository } = require('../../infrastructure/repositories/ReservaRepository');
const { ControleFluxoRepository } = require('../../infrastructure/repositories/ControleFluxoRepository');
const { BlocoRepository } = require('../../infrastructure/repositories/BlocoRepository');
const { CardapioRepository } = require('../../infrastructure/repositories/CardapioRepository');
const { ConfiguracaoService } = require('../../application/ConfiguracaoService');
const { gerarQrCodeDataUrl } = require('../../infrastructure/qrcode/gerarQrCode');
const { janelaDoBloco, formatarDataHora, dataLocalISO, agoraLocalSQL } = require('../../domain/janelaReserva');
const { AcessoNegadoError, RequisicaoInvalidaError } = require('../../domain/erros/AppErros');

const reservaRepository = new ReservaRepository();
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
      const blocoId = idInteiro(req.body.blocoId, 'blocoId');
      const usuarioId = req.usuario.id;
      if (req.body.usuarioId !== undefined && idInteiro(req.body.usuarioId, 'usuarioId') !== usuarioId) {
        throw new AcessoNegadoError('Voce so pode reservar para o seu proprio usuario.');
      }

      const cardapio = await cardapioRepository.buscarPorData(data);
      if (!cardapio) return res.status(404).json({ status: 'ERRO', mensagem: 'Cardapio (dia) nao encontrado. Cadastre o cardapio do dia primeiro.' });

      const bloco = await blocoRepository.buscarPorId(blocoId);
      if (!bloco) return res.status(404).json({ status: 'ERRO', mensagem: 'Bloco de horario nao encontrado.' });

      // RF006 - uma reserva ativa por usuario por dia
      const existente = await reservaRepository.buscarAtivaDoUsuarioNoDia(usuarioId, cardapio.id);
      if (existente) return res.status(409).json({ status: 'ERRO', mensagem: 'Usuario ja possui uma reserva ativa para este dia.' });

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

      // RF005 - bloco lotado
      const ocupadas = await reservaRepository.contarOcupacao(bloco.id, cardapio.id);
      if (ocupadas >= bloco.capacidade_maxima) return res.status(409).json({ status: 'ERRO', mensagem: 'Bloco esta lotado.' });

      const reserva = await reservaRepository.criar({
        usuarioId, blocoId: bloco.id, cardapioId: cardapio.id, tipoRefeicao, codigoQr: gerarCodigo(),
      });
      res.status(201).json({ status: 'OK', mensagem: 'Reserva criada com sucesso.', reserva: await comQrCode(reserva) });
    } catch (err) {
      if (err.code === '23503') return res.status(404).json({ status: 'ERRO', mensagem: 'usuarioId informado nao existe.' });
      next(err);
    }
  }

  /** RF007/RF008 - reserva ativa do aluno logado numa data, com o passe (QR Code) e o bloco */
  async minhaReserva(req, res, next) {
    try {
      await expirarVencidas();
      const cardapio = await cardapioRepository.buscarPorData(req.query.data);
      if (!cardapio) return res.status(404).json({ status: 'ERRO', mensagem: 'Cardapio (dia) nao encontrado.' });

      const reserva = await reservaRepository.buscarAtivaDoUsuarioNoDia(req.usuario.id, cardapio.id);
      if (!reserva) return res.status(404).json({ status: 'ERRO', mensagem: 'Voce nao tem reserva ativa para esta data.' });

      const bloco = await blocoRepository.buscarPorId(reserva.bloco_id);
      const entradaJaRegistrada = await entradaRegistrada(reserva.id);
      const antecedencia = await configuracaoService.obterAntecedenciaReservaMinutos();
      const janela = janelaDoBloco(bloco, req.query.data, antecedencia);
      res.json({
        status: 'OK',
        reserva: await comQrCode(reserva),
        bloco,
        entradaRegistrada: entradaJaRegistrada,
        entrada: { inicio: janela.inicio, fim: janela.fim },
      });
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
      const usuarioId = q.usuarioId === undefined ? undefined : idInteiro(q.usuarioId, 'usuarioId');
      const blocoId = q.blocoId === undefined ? undefined : idInteiro(q.blocoId, 'blocoId');
      const limite = Math.min(Math.max(parseInt(q.limite, 10) || 20, 1), 100);
      const pagina = Math.max(parseInt(q.pagina, 10) || 1, 1);

      const { itens, total } = await reservaRepository.listarParaCozinha({
        de: q.de || undefined, ate: q.ate || undefined, usuarioId, blocoId, status,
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

      const cardapio = await cardapioRepository.buscarPorData(data);
      if (!cardapio) return res.status(404).json({ status: 'ERRO', mensagem: 'Cardapio (dia) nao encontrado.' });
      const novoBloco = await blocoRepository.buscarPorId(novoBlocoId);
      if (!novoBloco) return res.status(404).json({ status: 'ERRO', mensagem: 'Novo bloco nao encontrado.' });

      const antecedencia = await configuracaoService.obterAntecedenciaReservaMinutos();
      const janela = janelaDoBloco(novoBloco, data, antecedencia);
      if (janela.estado === 'ENCERRADA') return res.status(409).json({ status: 'ERRO', mensagem: 'Novo bloco ja encerrou.' });
      if (janela.estado === 'AINDA_FECHADA') {
        return res.status(409).json({ status: 'ERRO', mensagem: `Reservas para o novo bloco abrem em ${formatarDataHora(janela.abreEm)}.`, abreEm: janela.abreEm });
      }

      const ocupadas = await reservaRepository.contarOcupacao(novoBloco.id, cardapio.id);
      if (ocupadas >= novoBloco.capacidade_maxima) return res.status(409).json({ status: 'ERRO', mensagem: 'Novo bloco esta lotado.' });

      const reserva = await reservaRepository.trocarBloco(reservaAtual.id, novoBloco.id);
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
