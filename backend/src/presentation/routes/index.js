'use strict';

const { Router } = require('express');
const { alunoRoutes } = require('./alunoRoutes');
const { cozinhaRoutes } = require('./cozinhaRoutes');
const { portariaRoutes } = require('./portariaRoutes');
const { validar } = require('../middlewares/validacao');

function buildRoutes(deps) {
  const router = Router();

  router.post('/auth/login', validar({ body: ['email', 'senha'] }), deps.authController.login); // RF012
  // Endpoint de apoio (fora do documento de RFs) para criar usuarios de teste no Postman.
  router.post('/auth/registrar', validar({ body: ['nome', 'email', 'senha'] }), deps.authController.registrar);

  router.use('/aluno', alunoRoutes(deps));
  router.use('/cozinha', cozinhaRoutes(deps));
  router.use('/portaria', portariaRoutes(deps));

  return router;
}

module.exports = { buildRoutes };
