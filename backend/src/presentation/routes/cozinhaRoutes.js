'use strict';

const { Router } = require('express');
const { validar } = require('../middlewares/validacao');

function cozinhaRoutes({ cardapioController, blocoController, blocoHorarioController, usuarioController, validacaoController, configuracaoController, reservaController, dashboardController }) {
  const router = Router();
  // RF012 - autenticacao (Bearer) e perfil COZINHA sao exigidos em routes/index.js, antes destas rotas

  router.put('/cardapio', validar({
    body: ['data'],
    algumDe: ['descricao', 'pratoPrincipal', 'acompanhamento', 'bebida', 'opcaoVegetariana', 'pratoVegetariano'],
    textos: ['descricao', 'pratoPrincipal', 'acompanhamento', 'bebida', 'opcaoVegetariana', 'pratoVegetariano'],
  }), cardapioController.editar);                      // RF020
  // CRUD do cardapio (recurso /cardapios). O PUT /cardapio acima e o "salvar por data" legado.
  router.get('/cardapios', cardapioController.listar);                 // READ lista
  router.post('/cardapios', cardapioController.criar);                 // CREATE
  router.get('/cardapios/semana', validar({ query: ['dataInicio'] }), cardapioController.obterSemana); // grade semanal (antes de /:id)
  router.post('/cardapios/semana', cardapioController.salvarSemana);   // salva a semana em lote
  router.get('/cardapios/:id', cardapioController.obterPorId);         // READ um
  router.put('/cardapios/:id', cardapioController.substituir);         // UPDATE total
  router.patch('/cardapios/:id', cardapioController.atualizar);        // UPDATE parcial
  router.delete('/cardapios/:id', cardapioController.excluir);         // DELETE

  // CRUD dos blocos de horario (recurso /blocos-horario). A grade do dia continua em GET /blocos?data=.
  router.get('/blocos-horario', blocoHorarioController.listar);                 // READ lista (?ativo=true|false)
  router.post('/blocos-horario', blocoHorarioController.criar);                 // CREATE
  router.post('/blocos-horario/gerar', validar({ body: ['horarioAbertura', 'duracaoMinutos', 'quantidade', 'capacidadeMaxima'] }), blocoHorarioController.gerarGrade); // RF021 (grade do dia)
  router.get('/blocos-horario/:id', blocoHorarioController.obterPorId);         // READ um
  router.put('/blocos-horario/:id', blocoHorarioController.substituir);         // UPDATE total
  router.patch('/blocos-horario/:id', blocoHorarioController.atualizar);        // UPDATE parcial (inclui ativar/desativar)
  router.delete('/blocos-horario/:id', blocoHorarioController.excluir);         // DELETE

  // CRUD de usuarios (recurso /usuarios). A senha nunca e devolvida.
  router.get('/usuarios', usuarioController.listar);                 // READ lista (?tipo=&busca=&pagina=&limite=)
  router.post('/usuarios', usuarioController.criar);                 // CREATE
  router.post('/usuarios/importar', validar({ body: ['conteudo'] }), usuarioController.importar); // CREATE em lote (.txt)
  router.get('/usuarios/:id', usuarioController.obterPorId);         // READ um
  router.put('/usuarios/:id', usuarioController.substituir);         // UPDATE total
  router.patch('/usuarios/:id', usuarioController.atualizar);        // UPDATE parcial (inclui trocar senha)
  router.delete('/usuarios/:id', usuarioController.excluir);         // DELETE

  router.post('/configuracao', validar({
    body: ['titulo', 'horarioInicio', 'horarioFim', 'capacidadeMaxima'],
  }), blocoController.configurar);                                                                                   // RF021 (reinterpretado: cria bloco de horario)
  router.get('/blocos', validar({ query: ['data'] }), blocoController.grade);                                        // RF017
  router.get('/encaixes', validar({ query: ['data'] }), blocoController.encaixesDisponiveis);                        // RF018
  router.post('/encaixes', validar({ body: ['data', 'usuarioId', 'blocoId'] }), validacaoController.conceder); // RF019
  router.post('/zerar-dia', validar({ body: ['data'] }), blocoController.zerarDia);                                  // RF022
  router.get('/indicadores', validar({ query: ['data'] }), blocoController.indicadores);
  router.get('/dashboard', dashboardController.obter);                                                               // RF017/RF018/RF023 (?dataInicio=&dataFim=)
  router.get('/reservas', reservaController.listarCozinha);                                                          // reservas com filtros (so COZINHA)                             // RF023

  // Refeicoes servidas pelo RU e opcao vegetariana
  router.get('/configuracoes/refeicoes', configuracaoController.obterRefeicoes);
  router.put('/configuracoes/refeicoes', configuracaoController.definirRefeicoes);

  // RF021 - antecedencia das reservas: quanto tempo antes do bloco o aluno ja pode reservar
  router.get('/configuracoes/antecedencia-reserva', configuracaoController.obterAntecedenciaReserva);
  router.put('/configuracoes/antecedencia-reserva', validar({ body: ['minutos'] }), configuracaoController.definirAntecedenciaReserva);

  return router;
}

module.exports = { cozinhaRoutes };
