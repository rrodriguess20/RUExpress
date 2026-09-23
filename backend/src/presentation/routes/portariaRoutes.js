'use strict';

const { Router } = require('express');

function portariaRoutes({ validacaoController, autenticacaoCozinha }) {
  const router = Router();
  router.use(autenticacaoCozinha); // RF012 - mesmo controle de acesso da cozinha

  router.post('/validar', validacaoController.validar);       // RF013/RF014/RF015
  router.post('/confirmar', validacaoController.confirmar);   // RF016

  return router;
}

module.exports = { portariaRoutes };
