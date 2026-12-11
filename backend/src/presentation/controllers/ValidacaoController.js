'use strict';

const crypto = require('crypto');
const { ReservaRepository } = require('../../infrastructure/repositories/ReservaRepository');
const { ControleFluxoRepository } = require('../../infrastructure/repositories/ControleFluxoRepository');
const { BlocoRepository } = require('../../infrastructure/repositories/BlocoRepository');
const { CardapioRepository } = require('../../infrastructure/repositories/CardapioRepository');
const { gerarQrCodeDataUrl } = require('../../infrastructure/qrcode/gerarQrCode');
const { UsuarioRepository } = require('../../infrastructure/repositories/UsuarioRepository');
const { transacao } = require('../../infrastructure/db/pool');
const { dataLocalISO, estadoEntrada, agoraLocalSQL } = require('../../domain/janelaReserva');
const { RequisicaoInvalidaError, ConflitoError } = require('../../domain/erros/AppErros');
const { nomeRefeicao } = require('../../domain/refeicoes');

const reservaRepository = new ReservaRepository();
const controleFluxoRepository = new ControleFluxoRepository();
const blocoRepository = new BlocoRepository();
const cardapioRepository = new CardapioRepository();
const usuarioRepository = new UsuarioRepository();

/** Aceita inteiro positivo (number ou texto de digitos); qualquer outra coisa e 400 */
function idInteiro(valor, campo) {
  const n = typeof valor === 'string' && /^\d+$/.test(valor.trim()) ? Number(valor) : valor;
  if (!Number.isSafeInteger(n) || n <= 0) throw new RequisicaoInvalidaError(`${campo} deve ser um inteiro positivo`);
  return n;
}

/** Mensagem exibida na portaria para cada motivo de validacao */
const MENSAGENS = {
  valido: 'Codigo valido. Pode liberar a entrada.',
  codigo_nao_encontrado: 'Codigo nao encontrado.',
  reserva_cancelada: 'Reserva cancelada.',
  reserva_de_outro_dia: 'Esta reserva nao e para hoje.',
  codigo_ja_utilizado: 'Entrada ja registrada para este codigo.',
  reserva_expirada: 'Reserva expirada: o horario do bloco ja terminou.',
  bloco_nao_iniciado: 'O bloco ainda nao comecou. A entrada e liberada durante o horario do bloco.',
};

function gerarCodigo() {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

/** Dados seguros para a portaria (sem senha, com o QR Code do passe) */
async function paraPortaria(reserva) {
  return {
    id: reserva.id,
    codigo: reserva.codigo_qr,
    qrCode: await gerarQrCodeDataUrl(reserva.codigo_qr),
    status: reserva.status,
    dataServico: reserva.data_servico,
    refeicao: reserva.refeicao,
    tipoRefeicao: reserva.tipo_refeicao,
    opcaoVegetariana: reserva.opcao_vegetariana === true,
    viaEncaixe: reserva.via_encaixe,
    aluno: { nome: reserva.aluno_nome },
    bloco: {
      id: reserva.bloco_id,
      titulo: reserva.bloco_titulo,
      horarioInicio: reserva.horario_inicio,
      horarioFim: reserva.horario_fim,
    },
  };
}

/**
 * RF013-RF015 - avalia o codigo lido (QR) ou digitado, sem registrar nada.
 * Retorna { valido, motivo, reserva } com reserva = null se o codigo nao existe.
 */
async function avaliarCodigo(codigo) {
  // Antes de validar, marca como expiradas as reservas cujo bloco ja terminou
  await reservaRepository.expirarVencidas(agoraLocalSQL());

  const reserva = await reservaRepository.buscarDetalhadaPorCodigo(String(codigo).trim().toUpperCase());
  if (!reserva) return { valido: false, motivo: 'codigo_nao_encontrado', reserva: null };
  if (reserva.status === 'CANCELADA') return { valido: false, motivo: 'reserva_cancelada', reserva };
  if (reserva.status === 'EXPIRADA') return { valido: false, motivo: 'reserva_expirada', reserva };
  if (reserva.data_servico !== dataLocalISO()) return { valido: false, motivo: 'reserva_de_outro_dia', reserva };

  const checkIn = await controleFluxoRepository.buscarPorReserva(reserva.id);
  if ((checkIn && checkIn.check_in) || reserva.status === 'UTILIZADA') {
    return { valido: false, motivo: 'codigo_ja_utilizado', reserva };
  }

  // Entrada so no horario do bloco
  const entrada = estadoEntrada(reserva, reserva.data_servico);
  if (entrada.estado === 'ENCERRADO') return { valido: false, motivo: 'reserva_expirada', reserva };
  if (entrada.estado === 'NAO_INICIOU') return { valido: false, motivo: 'bloco_nao_iniciado', reserva };

  return { valido: true, motivo: 'valido', reserva };
}

class ValidacaoController {
  constructor() {
    this.validar = this.validar.bind(this);
    this.confirmar = this.confirmar.bind(this);
    this.conceder = this.conceder.bind(this);
  }

  /** RF013/RF014/RF015 - validar codigo (QR Code ou digitado), sem registrar a entrada ainda */
  async validar(req, res, next) {
    try {
      const { valido, motivo, reserva } = await avaliarCodigo(req.body.codigo);
      res.json({
        status: 'OK',
        valido,
        motivo,
        mensagem: MENSAGENS[motivo],
        reserva: reserva ? await paraPortaria(reserva) : null,
      });
    } catch (err) { next(err); }
  }

  /** RF016 - confirmar entrada (registra check-in em controle_fluxo) */
  async confirmar(req, res, next) {
    try {
      const validadoPor = req.usuario.id; // quem confirma e o usuario logado (portaria ou cozinha)
      const { valido, motivo, reserva } = await avaliarCodigo(req.body.codigo);
      if (motivo === 'codigo_nao_encontrado') return res.status(404).json({ status: 'ERRO', mensagem: MENSAGENS[motivo] });
      if (!valido) return res.status(409).json({ status: 'ERRO', motivo, mensagem: MENSAGENS[motivo] });

      const controle = await controleFluxoRepository.confirmarCheckIn(reserva.id, validadoPor);
      await reservaRepository.marcarUtilizada(reserva.id);
      res.json({ status: 'OK', mensagem: 'Entrada confirmada.', controleFluxo: controle, reserva: await paraPortaria(reserva) });
    } catch (err) { next(err); }
  }

  /**
   * RF019 - conceder encaixe (reserva avulsa, ja aproveitando vaga de bloco encerrado).
   * Mesmas regras da reserva: so para ALUNO, so no dia de hoje (a entrada e registrada
   * na hora), no maximo uma reserva ativa por dia (RF006) e sem passar da capacidade.
   */
  async conceder(req, res, next) {
    try {
      const { data } = req.body;
      const usuarioId = idInteiro(req.body.usuarioId, 'usuarioId');
      const blocoId = idInteiro(req.body.blocoId, 'blocoId');
      const validadoPor = req.usuario.id; // cozinha logada que concede o encaixe

      if (data !== dataLocalISO()) {
        throw new RequisicaoInvalidaError('Encaixe so pode ser concedido para hoje (a entrada e registrada na hora).');
      }
      const aluno = await usuarioRepository.buscarPorId(usuarioId);
      if (!aluno) return res.status(404).json({ status: 'ERRO', mensagem: 'usuarioId informado nao existe.' });
      if (aluno.tipo !== 'ALUNO') throw new RequisicaoInvalidaError('Encaixe so pode ser concedido a usuarios do tipo ALUNO.');

      const bloco = await blocoRepository.buscarPorId(blocoId);
      if (!bloco) return res.status(404).json({ status: 'ERRO', mensagem: 'Bloco nao encontrado.' });
      if (!bloco.ativo) return res.status(409).json({ status: 'ERRO', mensagem: 'Este bloco de horario esta desativado.' });

      const cardapio = await cardapioRepository.buscarPorDataTipo(data, bloco.refeicao);
      if (!cardapio) return res.status(404).json({ status: 'ERRO', mensagem: 'Cardapio (dia) nao encontrado.' });

      const reserva = await transacao(async (q) => {
        await reservaRepository.travarUsuario(usuarioId, q);
        await reservaRepository.travarBloco(bloco.id, q);
        if (await reservaRepository.buscarAtivaDoUsuarioNoDia(usuarioId, cardapio.id, bloco.refeicao, q)) {
          throw new ConflitoError(`Este aluno ja possui uma reserva ativa para ${nomeRefeicao(bloco.refeicao)} hoje.`);
        }
        const ocupadas = await reservaRepository.contarOcupacao(bloco.id, cardapio.id, q);
        if (ocupadas >= bloco.capacidade_maxima) throw new ConflitoError('Bloco nao tem vagas sobrando.');

        const criada = await reservaRepository.criar({
          usuarioId, blocoId: bloco.id, cardapioId: cardapio.id, codigoQr: gerarCodigo(), viaEncaixe: true,
          refeicao: bloco.refeicao,
        }, q);
        await controleFluxoRepository.confirmarCheckIn(criada.id, validadoPor, q);
        await reservaRepository.marcarUtilizada(criada.id, q);
        return { ...criada, status: 'UTILIZADA' };
      });

      res.status(201).json({
        status: 'OK',
        mensagem: 'Encaixe concedido e entrada confirmada.',
        reserva: { ...reserva, qrCode: await gerarQrCodeDataUrl(reserva.codigo_qr) },
      });
    } catch (err) {
      if (err.code === '23503') return res.status(404).json({ status: 'ERRO', mensagem: 'usuarioId informado nao existe.' });
      if (err.code === '23505') return next(new ConflitoError('Este aluno ja possui uma reserva ativa para esta refeicao hoje.'));
      next(err);
    }
  }
}

module.exports = { ValidacaoController };
