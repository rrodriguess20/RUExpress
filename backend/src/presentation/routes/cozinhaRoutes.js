'use strict';

const { Router } = require('express');
const { validar } = require('../middlewares/validacao');
const { autenticacaoCozinha } = require('../middlewares/authMiddleware');

function cozinhaRoutes({ cardapioController, blocoController, validacaoController }) {
  const router = Router();
  router.use(autenticacaoCozinha); // RF012 - exige senha (header) em todas as rotas abaixo

  router.put('/cardapio', validar({
    body: ['data'],
    algumDe: ['descricao', 'pratoPrincipal', 'acompanhamento', 'bebida'],
    textos: ['descricao', 'pratoPrincipal', 'acompanhamento', 'bebida'],
  }), cardapioController.editar);                      // RF020
  // CRUD do cardapio (recurso /cardapios). O PUT /cardapio acima e o "salvar por data" legado.
  router.get('/cardapios', cardapioController.listar);                 // READ lista
  router.post('/cardapios', cardapioController.criar);                 // CREATE
  router.get('/cardapios/:id', cardapioController.obterPorId);         // READ um
  router.put('/cardapios/:id', cardapioController.substituir);         // UPDATE total
  router.patch('/cardapios/:id', cardapioController.atualizar);        // UPDATE parcial
  router.delete('/cardapios/:id', cardapioController.excluir);         // DELETE

  router.post('/configuracao', validar({
    body: ['titulo', 'horarioInicio', 'horarioFim', 'capacidadeMaxima'],
  }), blocoController.configurar);                                                                                   // RF021 (reinterpretado: cria bloco de horario)
  router.get('/blocos', validar({ query: ['data'] }), blocoController.grade);                                        // RF017
  router.get('/encaixes', validar({ query: ['data'] }), blocoController.encaixesDisponiveis);                        // RF018
  router.post('/encaixes', validar({ body: ['data', 'usuarioId', 'blocoId', 'tipoRefeicao'] }), validacaoController.conceder); // RF019
  router.post('/zerar-dia', validar({ body: ['data'] }), blocoController.zerarDia);                                  // RF022
  router.get('/indicadores', validar({ query: ['data'] }), blocoController.indicadores);                             // RF023

  return router;
}

module.exports = { cozinhaRoutes };
