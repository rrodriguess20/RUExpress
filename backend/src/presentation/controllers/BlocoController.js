'use strict';

class BlocoController {
  /**
   * @param {import('../../application/BlocoService').BlocoService} blocoService
   * @param {import('../../infrastructure/realtime/SocketServer').SocketServer} socketServer
   */
  constructor(blocoService, socketServer) {
    this.blocoService = blocoService;
    this.socketServer = socketServer;

    this.configurar = this.configurar.bind(this);
    this.grade = this.grade.bind(this);
    this.estimarEspera = this.estimarEspera.bind(this);
    this.encaixesDisponiveis = this.encaixesDisponiveis.bind(this);
    this.zerarDia = this.zerarDia.bind(this);
    this.indicadores = this.indicadores.bind(this);
  }

  /** RF021 */
  async configurar(req, res, next) {
    try {
      const { data, horarioAbertura, duracaoBlocoMinutos, quantidadeBlocos, vagasPorBloco } = req.body;
      const dia = await this.blocoService.configurarDia(data, {
        horarioAbertura, duracaoBlocoMinutos, quantidadeBlocos, vagasPorBloco,
      });
      res.status(201).json({ data: dia.data, totalBlocos: dia.blocos.length });
    } catch (err) { next(err); }
  }

  /** RF002/RF003/RF017 */
  async grade(req, res, next) {
    try {
      const data = req.query.data;
      const grade = await this.blocoService.obterGradeBlocos(data);
      res.json(grade);
      if (this.socketServer) this.socketServer.emitirOcupacao(grade);
    } catch (err) { next(err); }
  }

  /** RF011 */
  async estimarEspera(req, res, next) {
    try {
      const { data, blocoId } = req.query;
      const estimativa = await this.blocoService.estimarEspera(data, blocoId);
      res.json(estimativa);
    } catch (err) { next(err); }
  }

  /** RF018 */
  async encaixesDisponiveis(req, res, next) {
    try {
      const data = req.query.data;
      const total = await this.blocoService.obterEncaixesDisponiveis(data);
      res.json({ encaixesDisponiveis: total });
    } catch (err) { next(err); }
  }

  /** RF022 */
  async zerarDia(req, res, next) {
    try {
      const data = req.body.data;
      await this.blocoService.zerarDia(data);
      res.status(204).send();
    } catch (err) { next(err); }
  }

  /** RF023 */
  async indicadores(req, res, next) {
    try {
      const data = req.query.data;
      const indicadores = await this.blocoService.obterIndicadores(data);
      res.json(indicadores);
    } catch (err) { next(err); }
  }
}

module.exports = { BlocoController };
