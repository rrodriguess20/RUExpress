'use strict';

const crypto = require('crypto');
const { ReservaRepository } = require('../../infrastructure/repositories/ReservaRepository');
const { ControleFluxoRepository } = require('../../infrastructure/repositories/ControleFluxoRepository');
const { BlocoRepository } = require('../../infrastructure/repositories/BlocoRepository');
const { CardapioRepository } = require('../../infrastructure/repositories/CardapioRepository');

const reservaRepository = new ReservaRepository();
const controleFluxoRepository = new ControleFluxoRepository();
const blocoRepository = new BlocoRepository();
const cardapioRepository = new CardapioRepository();

function gerarCodigo() {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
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
      const { codigo } = req.body;
      const reserva = await reservaRepository.buscarPorCodigo(codigo);
      if (!reserva) return res.json({ status: 'OK', valido: false, motivo: 'codigo_nao_encontrado' });
      if (reserva.status === 'CANCELADA') return res.json({ status: 'OK', valido: false, motivo: 'reserva_cancelada' });

      const checkIn = await controleFluxoRepository.buscarPorReserva(reserva.id);
      if (checkIn && checkIn.check_in) return res.json({ status: 'OK', valido: false, motivo: 'codigo_ja_utilizado' });

      res.json({ status: 'OK', valido: true, reserva });
    } catch (err) { next(err); }
  }

  /** RF016 - confirmar entrada (registra check-in em controle_fluxo) */
  async confirmar(req, res, next) {
    try {
      const { codigo } = req.body;
      const validadoPor = req.usuario.id; // quem confirma e o usuario logado (portaria ou cozinha)
      const reserva = await reservaRepository.buscarPorCodigo(codigo);
      if (!reserva) return res.status(404).json({ status: 'ERRO', mensagem: 'Reserva nao encontrada para este codigo.' });
      if (reserva.status === 'CANCELADA') return res.status(409).json({ status: 'ERRO', mensagem: 'Reserva cancelada.' });

      const existente = await controleFluxoRepository.buscarPorReserva(reserva.id);
      if (existente && existente.check_in) return res.status(409).json({ status: 'ERRO', mensagem: 'Codigo ja utilizado.' });

      const controle = await controleFluxoRepository.confirmarCheckIn(reserva.id, validadoPor);
      res.json({ status: 'OK', mensagem: 'Entrada confirmada.', controleFluxo: controle });
    } catch (err) { next(err); }
  }

  /** RF019 - conceder encaixe (reserva avulsa, ja aproveitando vaga de bloco encerrado) */
  async conceder(req, res, next) {
    try {
      const { data, usuarioId, blocoId, tipoRefeicao } = req.body;
      const validadoPor = req.usuario.id; // cozinha logada que concede o encaixe
      const cardapio = await cardapioRepository.buscarPorData(data);
      if (!cardapio) return res.status(404).json({ status: 'ERRO', mensagem: 'Cardapio (dia) nao encontrado.' });

      const bloco = await blocoRepository.buscarPorId(blocoId);
      if (!bloco) return res.status(404).json({ status: 'ERRO', mensagem: 'Bloco nao encontrado.' });

      const ocupadas = await reservaRepository.contarOcupacao(bloco.id, cardapio.id);
      if (ocupadas >= bloco.capacidade_maxima) return res.status(409).json({ status: 'ERRO', mensagem: 'Bloco nao tem vagas sobrando.' });

      const reserva = await reservaRepository.criar({
        usuarioId, blocoId: bloco.id, cardapioId: cardapio.id, tipoRefeicao, codigoQr: gerarCodigo(), viaEncaixe: true,
      });
      await controleFluxoRepository.confirmarCheckIn(reserva.id, validadoPor);

      res.status(201).json({ status: 'OK', mensagem: 'Encaixe concedido e entrada confirmada.', reserva });
    } catch (err) {
      if (err.code === '23503') return res.status(404).json({ status: 'ERRO', mensagem: 'usuarioId informado nao existe.' });
      next(err);
    }
  }
}

module.exports = { ValidacaoController };
