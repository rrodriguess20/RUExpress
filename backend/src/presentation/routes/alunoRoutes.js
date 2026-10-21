'use strict';

const { Router } = require('express');
const { validar } = require('../middlewares/validacao');

function alunoRoutes({ cardapioController, blocoController, reservaController }) {
  const router = Router();

  router.get('/cardapio', validar({ query: ['data'] }), cardapioController.obter);                                   // RF001
  router.get('/cardapios', cardapioController.listar);                                                               // RF001 (agenda: lista por periodo)
  router.get('/blocos', validar({ query: ['data'] }), blocoController.grade);                                        // RF002/RF003
  router.get('/blocos/estimativa-espera', validar({ query: ['data', 'blocoId'] }), blocoController.estimarEspera);   // RF011
  router.post('/reservas', validar({ body: ['data', 'usuarioId', 'blocoId', 'tipoRefeicao'] }), reservaController.reservar); // RF004-RF007
  router.put('/reservas/trocar-bloco', validar({ body: ['data', 'codigo', 'novoBlocoId'] }), reservaController.trocar); // RF009
  router.post('/reservas/cancelar', validar({ body: ['codigo'] }), reservaController.cancelar);                      // RF010

  return router;
}

module.exports = { alunoRoutes };
