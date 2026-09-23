'use strict';

const { Router } = require('express');

function cozinhaRoutes({ cardapioController, blocoController, validacaoController, autenticacaoCozinha }) {
  const router = Router();
  router.use(autenticacaoCozinha); // RF012 - exige senha em todas as rotas abaixo

  router.put('/cardapio', cardapioController.editar);                 // RF020
  router.post('/configuracao', blocoController.configurar);           // RF021
  router.get('/blocos', blocoController.grade);                       // RF017
  router.get('/encaixes', blocoController.encaixesDisponiveis);       // RF018
  router.post('/encaixes', validacaoController.conceder);             // RF019
  router.post('/zerar-dia', blocoController.zerarDia);                // RF022
  router.get('/indicadores', blocoController.indicadores);            // RF023

  return router;
}

module.exports = { cozinhaRoutes };
