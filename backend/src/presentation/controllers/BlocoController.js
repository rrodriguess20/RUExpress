'use strict';

const { respostaOk } = require('../utils/respostaPadrao');

/**
 * Controller de blocos de horario, ocupacao e indicadores do dia.
 * Ainda sem a camada de Aplicacao/Dominio: cada metodo so confirma que
 * recebeu a requisicao corretamente.
 */
class BlocoController {
  constructor() {
    this.configurar = this.configurar.bind(this);
    this.grade = this.grade.bind(this);
    this.estimarEspera = this.estimarEspera.bind(this);
    this.encaixesDisponiveis = this.encaixesDisponiveis.bind(this);
    this.zerarDia = this.zerarDia.bind(this);
    this.indicadores = this.indicadores.bind(this);
  }

  /** RF021 - configurar o dia de servico (horario de abertura, duracao, blocos, vagas) */
  configurar(req, res) {
    respostaOk(res, {
      status: 201,
      rf: 'RF021',
      mensagem: 'Endpoint de configuracao do dia esta funcionando.',
      entrada: req.body,
    });
  }

  /** RF002/RF003/RF017 - grade de blocos do dia, com horario, vagas e estado */
  grade(req, res) {
    respostaOk(res, {
      rf: 'RF002/RF003/RF017',
      mensagem: 'Endpoint de grade de blocos esta funcionando.',
      entrada: { data: req.query.data },
    });
  }

  /** RF011 - estimativa de tempo de espera de um bloco */
  estimarEspera(req, res) {
    respostaOk(res, {
      rf: 'RF011',
      mensagem: 'Endpoint de estimativa de espera esta funcionando.',
      entrada: { data: req.query.data, blocoId: req.query.blocoId },
    });
  }

  /** RF018 - total de encaixes disponiveis a partir de blocos encerrados */
  encaixesDisponiveis(req, res) {
    respostaOk(res, {
      rf: 'RF018',
      mensagem: 'Endpoint de encaixes disponiveis esta funcionando.',
      entrada: { data: req.query.data },
    });
  }

  /** RF022 - zerar/limpar os dados do dia */
  zerarDia(req, res) {
    respostaOk(res, {
      rf: 'RF022',
      mensagem: 'Endpoint de zerar o dia esta funcionando.',
      entrada: req.body,
    });
  }

  /** RF023 - indicadores agregados do dia (total reservado, confirmado, encaixes) */
  indicadores(req, res) {
    respostaOk(res, {
      rf: 'RF023',
      mensagem: 'Endpoint de indicadores do dia esta funcionando.',
      entrada: { data: req.query.data },
    });
  }
}

module.exports = { BlocoController };
