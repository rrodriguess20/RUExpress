'use strict';

const { Router } = require('express');

function alunoRoutes({ cardapioController, blocoController, reservaController }) {
  const router = Router();

  router.get('/cardapio', cardapioController.obter);               // RF001
  router.get('/blocos', blocoController.grade);                    // RF002/RF003
  router.get('/blocos/estimativa-espera', blocoController.estimarEspera); // RF011
  router.post('/reservas', reservaController.reservar);            // RF004-RF007
  router.put('/reservas/trocar-bloco', reservaController.trocar);  // RF009
  router.post('/reservas/cancelar', reservaController.cancelar);   // RF010

  return router;
}

module.exports = { alunoRoutes };
