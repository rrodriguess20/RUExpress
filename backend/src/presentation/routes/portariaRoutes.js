'use strict';

const { Router } = require('express');
const { validar } = require('../middlewares/validacao');
const { autenticacaoCozinha } = require('../middlewares/authMiddleware');

function portariaRoutes({ validacaoController }) {
  const router = Router();
  router.use(autenticacaoCozinha); // RF012

  router.post('/validar', validar({ body: ['data', 'codigo'] }), validacaoController.validar);     // RF013/RF014/RF015
  router.post('/confirmar', validar({ body: ['data', 'codigo'] }), validacaoController.confirmar); // RF016

  return router;
}

module.exports = { portariaRoutes };
