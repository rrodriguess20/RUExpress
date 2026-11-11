'use strict';

const { Router } = require('express');
const { validar } = require('../middlewares/validacao');

function portariaRoutes({ validacaoController }) {
  const router = Router();
  // RF012 - autenticacao (Bearer) e perfil PORTARIA/COZINHA sao exigidos em routes/index.js

  router.post('/validar', validar({ body: ['codigo'] }), validacaoController.validar);       // RF013/RF014/RF015
  router.post('/confirmar', validar({ body: ['codigo'] }), validacaoController.confirmar);   // RF016

  return router;
}

module.exports = { portariaRoutes };
