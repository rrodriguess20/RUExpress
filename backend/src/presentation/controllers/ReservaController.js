'use strict';

class ReservaController {
  /** @param {import('../../application/ReservaService').ReservaService} reservaService */
  constructor(reservaService) {
    this.reservaService = reservaService;

    this.reservar = this.reservar.bind(this);
    this.trocar = this.trocar.bind(this);
    this.cancelar = this.cancelar.bind(this);
  }

  /** RF004/RF005/RF006/RF007 */
  async reservar(req, res, next) {
    try {
      const { data, blocoId, nomeAluno, tipoRefeicao } = req.body;
      const { reserva, qrCodeDataUrl, bloco } = await this.reservaService.reservarBloco(data, {
        blocoId, nomeAluno, tipoRefeicao,
      });
      res.status(201).json({
        codigo: reserva.codigo,
        status: reserva.status,
        bloco: { id: bloco.id, inicio: bloco.inicio, fim: bloco.fim },
        qrCodeDataUrl,
      });
    } catch (err) { next(err); }
  }

  /** RF009 */
  async trocar(req, res, next) {
    try {
      const { data, codigo, novoBlocoId } = req.body;
      const { reserva, bloco } = await this.reservaService.trocarBloco(data, { codigo, novoBlocoId });
      res.json({ codigo: reserva.codigo, novoBloco: { id: bloco.id, inicio: bloco.inicio, fim: bloco.fim } });
    } catch (err) { next(err); }
  }

  /** RF010 */
  async cancelar(req, res, next) {
    try {
      const { data, codigo } = req.body;
      const reserva = await this.reservaService.cancelarReserva(data, { codigo });
      res.json({ codigo: reserva.codigo, status: reserva.status });
    } catch (err) { next(err); }
  }
}

module.exports = { ReservaController };
