'use strict';

const { Router } = require('express');
const { validar } = require('../middlewares/validacao');
const { autenticacaoCozinha } = require('../middlewares/authMiddleware');

function cozinhaRoutes({ cardapioController, blocoController, validacaoController }) {
  const router = Router();
  router.use(autenticacaoCozinha); // RF012 - exige senha em todas as rotas abaixo

  router.put('/cardapio', validar({ body: ['data'] }), cardapioController.editar);                           // RF020
  router.post('/configuracao', validar({
    body: ['data', 'horarioAbertura', 'duracaoBlocoMinutos', 'quantidadeBlocos', 'vagasPorBloco'],
  }), blocoController.configurar);                                                                           // RF021
  router.get('/blocos', validar({ query: ['data'] }), blocoController.grade);                                // RF017
  router.get('/encaixes', validar({ query: ['data'] }), blocoController.encaixesDisponiveis);                // RF018
  router.post('/encaixes', validar({ body: ['data', 'blocoId', 'nomeAluno', 'tipoRefeicao'] }), validacaoController.conceder); // RF019
  router.post('/zerar-dia', validar({ body: ['data'] }), blocoController.zerarDia);                          // RF022
  router.get('/indicadores', validar({ query: ['data'] }), blocoController.indicadores);                     // RF023

  return router;
}

module.exports = { cozinhaRoutes };
