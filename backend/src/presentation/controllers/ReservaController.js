'use strict';

const crypto = require('crypto');
const { ReservaRepository } = require('../../infrastructure/repositories/ReservaRepository');
const { BlocoRepository } = require('../../infrastructure/repositories/BlocoRepository');
const { CardapioRepository } = require('../../infrastructure/repositories/CardapioRepository');
const { ConfiguracaoService } = require('../../application/ConfiguracaoService');
const { gerarQrCodeDataUrl } = require('../../infrastructure/qrcode/gerarQrCode');
const { janelaDoBloco, formatarDataHora, dataLocalISO } = require('../../domain/janelaReserva');
const { AcessoNegadoError } = require('../../domain/erros/AppErros');

const reservaRepository = new ReservaRepository();
const blocoRepository = new BlocoRepository();
const cardapioRepository = new CardapioRepository();
const configuracaoService = new ConfiguracaoService();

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
    this.trocar = this.trocar.bind(this);
    this.cancelar = this.cancelar.bind(this);
  }

  /**
   * RF004/RF005/RF006/RF007 - a reserva e sempre do aluno logado (token).
   * Respeita a antecedencia configurada pela cozinha (RF021) e devolve o QR Code do passe.
   */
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
      const cardapio = await cardapioRepository.buscarPorData(req.query.data);
      if (!cardapio) return res.status(404).json({ status: 'ERRO', mensagem: 'Cardapio (dia) nao encontrado.' });

      const reserva = await reservaRepository.buscarAtivaDoUsuarioNoDia(req.usuario.id, cardapio.id);
      if (!reserva) return res.status(404).json({ status: 'ERRO', mensagem: 'Voce nao tem reserva ativa para esta data.' });

      const bloco = await blocoRepository.buscarPorId(reserva.bloco_id);
      const antecedencia = await configuracaoService.obterAntecedenciaReservaMinutos();
      const janela = janelaDoBloco(bloco, req.query.data, antecedencia);
      res.json({
        status: 'OK',
        reserva: await comQrCode(reserva),
        bloco,
        entrada: { inicio: janela.inicio, fim: janela.fim },
      });
    } catch (err) { next(err); }
  }

  /** Historico de refeicoes anteriores do aluno logado (paginado) */
  async historico(req, res, next) {
    try {
      const limite = Math.min(Math.max(parseInt(req.query.limite, 10) || 20, 1), 100);
      const pagina = Math.max(parseInt(req.query.pagina, 10) || 1, 1);
      const { itens, total } = await reservaRepository.listarHistoricoDoUsuario(
        req.usuario.id, dataLocalISO(), { limite, deslocamento: (pagina - 1) * limite }
      );
      res.json({ status: 'OK', total, pagina, limite, itens });
    } catch (err) { next(err); }
  }

  /** So o dono da reserva pode trocar/cancelar */
  _exigirDono(reserva, usuario) {
    if (reserva.usuario_id !== usuario.id) throw new AcessoNegadoError('Esta reserva pertence a outro usuario.');
  }

  /** RF009 - trocar de bloco (enquanto houver vaga e o novo bloco estiver aberto) */
  async trocar(req, res, next) {
    try {
      const { data, codigo, novoBlocoId } = req.body;
      const reservaAtual = await reservaRepository.buscarPorCodigo(codigo);
      if (!reservaAtual) return res.status(404).json({ status: 'ERRO', mensagem: 'Reserva nao encontrada para este codigo.' });
      this._exigirDono(reservaAtual, req.usuario);
      if (reservaAtual.status === 'CANCELADA') return res.status(409).json({ status: 'ERRO', mensagem: 'Reserva ja cancelada.' });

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
      const reserva = await reservaRepository.cancelar(reservaAtual.id);
      res.json({ status: 'OK', mensagem: 'Reserva cancelada.', reserva });
    } catch (err) { next(err); }
  }
}

module.exports = { ReservaController };
