'use strict';

const { Router } = require('express');
const { alunoRoutes } = require('./alunoRoutes');
const { cozinhaRoutes } = require('./cozinhaRoutes');
const { portariaRoutes } = require('./portariaRoutes');
const { validar } = require('../middlewares/validacao');
const { autenticar, exigirTipo } = require('../middlewares/authMiddleware');

function buildRoutes(deps) {
  const router = Router();

  router.post('/auth/login', deps.authController.login);                                                  // RF012 (todos os perfis)
  router.post('/auth/registrar', validar({ body: ['nome', 'email', 'senha'] }), deps.authController.registrar); // auto-cadastro (so ALUNO)
  router.post('/auth/logout', autenticar, deps.authController.logout);                                    // revoga o token
  router.get('/auth/me', autenticar, deps.authController.me);

  router.use('/aluno', alunoRoutes(deps));                                                    // consultas publicas; reservas exigem ALUNO
  router.use('/cozinha', autenticar, exigirTipo('COZINHA'), cozinhaRoutes(deps));             // so COZINHA
  router.use('/portaria', autenticar, exigirTipo('PORTARIA', 'COZINHA'), portariaRoutes(deps)); // PORTARIA (e COZINHA)

  return router;
}

module.exports = { buildRoutes };
