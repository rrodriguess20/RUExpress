'use strict';

const { ConfiguracaoRepository } = require('../infrastructure/repositories/ConfiguracaoRepository');
const { RequisicaoInvalidaError } = require('../domain/erros/AppErros');
const { ANTECEDENCIA_PADRAO_MINUTOS, ANTECEDENCIA_MAXIMA_MINUTOS } = require('../domain/janelaReserva');

const CHAVE_ANTECEDENCIA = 'antecedencia_reserva_minutos';

/** Casos de uso das configuracoes ajustaveis pela cozinha */
class ConfiguracaoService {
  constructor(repositorio = new ConfiguracaoRepository()) {
    this.repo = repositorio;
  }

  /** Minutos antes do inicio do bloco em que a reserva passa a ser aceita. Sem valor salvo, usa o padrao. */
  async obterAntecedenciaReservaMinutos() {
    const valor = await this.repo.buscar(CHAVE_ANTECEDENCIA);
    const n = Number(valor);
    return valor !== null && Number.isInteger(n) && n >= 0 ? n : ANTECEDENCIA_PADRAO_MINUTOS;
  }

  async definirAntecedenciaReservaMinutos(valor) {
    const n = typeof valor === 'string' && valor.trim() !== '' ? Number(valor) : valor;
    if (!Number.isInteger(n) || n < 0 || n > ANTECEDENCIA_MAXIMA_MINUTOS) {
      throw new RequisicaoInvalidaError(`minutos deve ser um inteiro entre 0 e ${ANTECEDENCIA_MAXIMA_MINUTOS} (7 dias)`);
    }
    await this.repo.salvar(CHAVE_ANTECEDENCIA, n);
    return n;
  }
}

module.exports = { ConfiguracaoService };
