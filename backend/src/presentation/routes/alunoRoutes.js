'use strict';

const { Router } = require('express');
const { validar } = require('../middlewares/validacao');
const { autenticar, exigirTipo } = require('../middlewares/authMiddleware');

function alunoRoutes({ cardapioController, blocoController, reservaController }) {
  const router = Router();

  router.get('/cardapio', validar({ query: ['data'] }), cardapioController.obter);                                   // RF001
  router.get('/cardapios', cardapioController.listar);                                                               // RF001 (agenda: lista por periodo)
  router.get('/blocos', validar({ query: ['data'] }), blocoController.grade);                                        // RF002/RF003
  router.get('/blocos/estimativa-espera', validar({ query: ['data', 'blocoId'] }), blocoController.estimarEspera);   // RF011

  // Reservas: exigem login de ALUNO; o usuario da reserva e sempre o do token
  const soAluno = [autenticar, exigirTipo('ALUNO')];
  router.post('/reservas', soAluno, validar({ body: ['data', 'blocoId', 'tipoRefeicao'] }), reservaController.reservar); // RF004-RF007
  router.get('/reservas/minha', soAluno, validar({ query: ['data'] }), reservaController.minhaReserva);                // RF007/RF008 (passe com QR Code; ?refeicao=)
  router.get('/reservas/minhas', soAluno, validar({ query: ['data'] }), reservaController.minhasReservas);             // passes do dia, um por refeicao
  router.get('/reservas/historico', soAluno, reservaController.historico);                                           // historico de refeicoes anteriores
  router.put('/reservas/trocar-bloco', soAluno, validar({ body: ['data', 'codigo', 'novoBlocoId'] }), reservaController.trocar); // RF009
  router.post('/reservas/cancelar', soAluno, validar({ body: ['codigo'] }), reservaController.cancelar);                // RF010

  return router;
}

module.exports = { alunoRoutes };
