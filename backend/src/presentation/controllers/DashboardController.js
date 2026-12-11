'use strict';

const { DashboardService } = require('../../application/DashboardService');

const service = new DashboardService();

/**
 * Controller do dashboard administrativo: traduz HTTP <-> DashboardService.
 * Sem regra de negocio nem SQL; erros (AppError) sobem para o errorHandler.
 */
class DashboardController {
  constructor() {
    this.obter = this.obter.bind(this);
  }

  /** RF017, RF018, RF023 - GET /api/cozinha/dashboard?dataInicio=YYYY-MM-DD&dataFim=YYYY-MM-DD */
  async obter(req, res, next) {
    try {
      const { dataInicio, dataFim } = req.query;
      const dashboard = await service.obterDashboard({ dataInicio, dataFim });
      res.json({ status: 'OK', ...dashboard });
    } catch (err) { next(err); }
  }
}

module.exports = { DashboardController };
