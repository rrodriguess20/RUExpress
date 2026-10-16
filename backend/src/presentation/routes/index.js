'use strict';

const { Router } = require('express');
const { alunoRoutes } = require('./alunoRoutes');
const { cozinhaRoutes } = require('./cozinhaRoutes');
const { portariaRoutes } = require('./portariaRoutes');
const { validar } = require('../middlewares/validacao');

function buildRoutes(deps) {
  const router = Router();

  router.post('/auth/login', validar({ body: ['senha'] }), deps.authController.login); // RF012

  router.use('/aluno', alunoRoutes(deps));
  router.use('/cozinha', cozinhaRoutes(deps));
  router.use('/portaria', portariaRoutes(deps));

  return router;
}

module.exports = { buildRoutes };
