'use strict';

const crypto = require('crypto');
const { ReservaRepository } = require('../../infrastructure/repositories/ReservaRepository');
const { BlocoRepository } = require('../../infrastructure/repositories/BlocoRepository');
const { CardapioRepository } = require('../../infrastructure/repositories/CardapioRepository');
const { estaEncerrado } = require('./BlocoController');
const { AcessoNegadoError } = require('../../domain/erros/AppErros');

const reservaRepository = new ReservaRepository();
const blocoRepository = new BlocoRepository();
const cardapioRepository = new CardapioRepository();

function gerarCodigo() {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

class ReservaController {
  constructor() {
    this.reservar = this.reservar.bind(this);
    this.trocar = this.trocar.bind(this);
    this.cancelar = this.cancelar.bind(this);
  }

  /** RF004/RF005/RF006/RF007 - a reserva e sempre do aluno logado (token) */
  async reservar(req, res, next) {
    try {
      const { data, blocoId, tipoRefeicao } = req.body;
      const usuarioId = req.usuario.id;
      if (req.body.usuarioId !== undefined && Number(req.body.usuarioId) !== usuarioId) {
        throw new AcessoNegadoError('Voce so pode reservar para o seu proprio usuario.');
      }

      const cardapio = await cardapioRepository.buscarPorData(data);
      if (!cardapio) return res.status(404).json({ status: 'ERRO', mensagem: 'Cardapio (dia) nao encontrado. Cadastre o cardapio do dia primeiro.' });

      const bloco = await blocoRepository.buscarPorId(blocoId);
      if (!bloco) return res.status(404).json({ status: 'ERRO', mensagem: 'Bloco de horario nao encontrado.' });

      // RF006 - uma reserva ativa por usuario por dia
      const existente = await reservaRepository.buscarAtivaDoUsuarioNoDia(usuarioId, cardapio.id);
      if (existente) return res.status(409).json({ status: 'ERRO', mensagem: 'Usuario ja possui uma reserva ativa para este dia.' });

      // RF005 - bloco encerrado ou lotado
      if (estaEncerrado(bloco)) return res.status(409).json({ status: 'ERRO', mensagem: 'Este bloco de horario ja encerrou.' });
      const ocupadas = await reservaRepository.contarOcupacao(bloco.id, cardapio.id);
      if (ocupadas >= bloco.capacidade_maxima) return res.status(409).json({ status: 'ERRO', mensagem: 'Bloco esta lotado.' });

      const reserva = await reservaRepository.criar({
        usuarioId, blocoId: bloco.id, cardapioId: cardapio.id, tipoRefeicao, codigoQr: gerarCodigo(),
      });
      res.status(201).json({ status: 'OK', mensagem: 'Reserva criada com sucesso.', reserva });
    } catch (err) {
      if (err.code === '23503') return res.status(404).json({ status: 'ERRO', mensagem: 'usuarioId informado nao existe.' });
      next(err);
    }
  }

  /** So o dono da reserva pode trocar/cancelar */
  _exigirDono(reserva, usuario) {
    if (reserva.usuario_id !== usuario.id) throw new AcessoNegadoError('Esta reserva pertence a outro usuario.');
  }

  /** RF009 - trocar de bloco */
  async trocar(req, res, next) {
    try {
      const { data, codigo, novoBlocoId } = req.body;
      const reservaAtual = await reservaRepository.buscarPorCodigo(codigo);
      if (!reservaAtual) return res.status(404).json({ status: 'ERRO', mensagem: 'Reserva nao encontrada para este codigo.' });
      this._exigirDono(reservaAtual, req.usuario);
      if (reservaAtual.status === 'CANCELADA') return res.status(409).json({ status: 'ERRO', mensagem: 'Reserva ja cancelada.' });

      const cardapio = await cardapioRepository.buscarPorData(data);
      const novoBloco = await blocoRepository.buscarPorId(novoBlocoId);
      if (!novoBloco) return res.status(404).json({ status: 'ERRO', mensagem: 'Novo bloco nao encontrado.' });
      if (estaEncerrado(novoBloco)) return res.status(409).json({ status: 'ERRO', mensagem: 'Novo bloco ja encerrou.' });

      const ocupadas = await reservaRepository.contarOcupacao(novoBloco.id, cardapio.id);
      if (ocupadas >= novoBloco.capacidade_maxima) return res.status(409).json({ status: 'ERRO', mensagem: 'Novo bloco esta lotado.' });

      const reserva = await reservaRepository.trocarBloco(reservaAtual.id, novoBloco.id);
      res.json({ status: 'OK', mensagem: 'Bloco trocado com sucesso.', reserva });
    } catch (err) { next(err); }
  }

  /** RF010 - cancelar a reserva */
  async cancelar(req, res, next) {
    try {
      const { codigo } = req.body;
      const reservaAtual = await reservaRepository.buscarPorCodigo(codigo);
      if (!reservaAtual) return res.status(404).json({ status: 'ERRO', mensagem: 'Reserva nao encontrada para este codigo.' });
      this._exigirDono(reservaAtual, req.usuario);
      const reserva = await reservaRepository.cancelar(reservaAtual.id);
      res.json({ status: 'OK', mensagem: 'Reserva cancelada.', reserva });
    } catch (err) { next(err); }
  }
}

module.exports = { ReservaController };
