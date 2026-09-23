'use strict';

class ValidacaoController {
  /** @param {import('../../application/ValidacaoService').ValidacaoService} validacaoService */
  constructor(validacaoService) {
    this.validacaoService = validacaoService;

    this.validar = this.validar.bind(this);
    this.confirmar = this.confirmar.bind(this);
    this.conceder = this.conceder.bind(this);
  }

  /** RF014/RF015 */
  async validar(req, res, next) {
    try {
      const { data, codigo } = req.body;
      const resultado = await this.validacaoService.validarCodigo(data, codigo);
      res.json({
        valido: true,
        nomeAluno: resultado.reserva.nomeAluno,
        tipoRefeicao: resultado.reserva.tipoRefeicao,
        blocoId: resultado.bloco.id,
      });
    } catch (err) { next(err); }
  }

  /** RF016 */
  async confirmar(req, res, next) {
    try {
      const { data, codigo } = req.body;
      const reserva = await this.validacaoService.confirmarEntrada(data, codigo);
      res.json({ codigo: reserva.codigo, status: reserva.status });
    } catch (err) { next(err); }
  }

  /** RF019 */
  async conceder(req, res, next) {
    try {
      const { data, blocoId, nomeAluno, tipoRefeicao } = req.body;
      const reserva = await this.validacaoService.concederEncaixe(data, { blocoId, nomeAluno, tipoRefeicao });
      res.status(201).json({ codigo: reserva.codigo, status: reserva.status });
    } catch (err) { next(err); }
  }
}

module.exports = { ValidacaoController };
