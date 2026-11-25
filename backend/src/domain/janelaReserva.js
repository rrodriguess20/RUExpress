'use strict';

/**
 * Regras de tempo das reservas (domain puro, sem acesso a banco/HTTP).
 *
 * Cada bloco de horario acontece num dia de servico (cardapio). A reserva
 * para um bloco abre `antecedenciaMinutos` antes do horario de inicio e fecha
 * quando o bloco termina. Ex.: bloco 11:00-11:30 com antecedencia de 1440
 * minutos (24 h) abre as 11:00 do dia anterior e encerra as 11:30 do dia.
 */

/** Padrao: reservas abrem 24 h antes do bloco. A cozinha pode alterar (RF021). */
const ANTECEDENCIA_PADRAO_MINUTOS = 1440;
/** Limite maximo configuravel: 7 dias. */
const ANTECEDENCIA_MAXIMA_MINUTOS = 10080;

const pad = (n) => String(n).padStart(2, '0');

/** Data (YYYY-MM-DD) no fuso local do servidor, para comparar com cardapio.data */
function dataLocalISO(data = new Date()) {
  return [data.getFullYear(), pad(data.getMonth() + 1), pad(data.getDate())].join('-');
}

/** Formato de exibicao: DD/MM/YYYY HH:MM (horario local do servidor) */
function formatarDataHora(data) {
  return `${pad(data.getDate())}/${pad(data.getMonth() + 1)}/${data.getFullYear()} ${pad(data.getHours())}:${pad(data.getMinutes())}`;
}

/**
 * Estado da janela de um bloco num dia de servico:
 *  - AINDA_FECHADA: antes da abertura (inicio - antecedencia)
 *  - ABERTA:        pode reservar/trocar
 *  - ENCERRADA:     o bloco ja terminou
 * `bloco` precisa ter horario_inicio / horario_fim no formato HH:MM[:SS].
 */
function janelaDoBloco(bloco, dataServico, antecedenciaMinutos, agora = new Date()) {
  // Sem fuso na string: o JS interpreta como horario local do servidor.
  const inicio = new Date(`${dataServico}T${bloco.horario_inicio}`);
  const fim = new Date(`${dataServico}T${bloco.horario_fim}`);
  const abreEm = new Date(inicio.getTime() - antecedenciaMinutos * 60 * 1000);

  let estado;
  if (agora >= fim) estado = 'ENCERRADA';
  else if (agora < abreEm) estado = 'AINDA_FECHADA';
  else estado = 'ABERTA';

  return { estado, abreEm, inicio, fim };
}

/**
 * Estado de uma reserva para ENTRADA na portaria, pelo horario do bloco no seu dia de servico:
 *  - NAO_INICIOU: o bloco ainda nao comecou (entrada ainda nao liberada)
 *  - DENTRO:      dentro do horario do bloco (entrada valida)
 *  - ENCERRADO:   o bloco ja terminou (a reserva expira)
 */
function estadoEntrada(bloco, dataServico, agora = new Date()) {
  const inicio = new Date(`${dataServico}T${bloco.horario_inicio}`);
  const fim = new Date(`${dataServico}T${bloco.horario_fim}`);
  let estado;
  if (agora < inicio) estado = 'NAO_INICIOU';
  else if (agora >= fim) estado = 'ENCERRADO';
  else estado = 'DENTRO';
  return { estado, inicio, fim };
}

/** Data e hora local no formato 'YYYY-MM-DD HH:MM:SS', para comparar no banco com (dia + horario_fim) */
function agoraLocalSQL(data = new Date()) {
  return `${dataLocalISO(data)} ${pad(data.getHours())}:${pad(data.getMinutes())}:${pad(data.getSeconds())}`;
}

module.exports = {
  estadoEntrada,
  agoraLocalSQL,
  ANTECEDENCIA_PADRAO_MINUTOS,
  ANTECEDENCIA_MAXIMA_MINUTOS,
  dataLocalISO,
  formatarDataHora,
  janelaDoBloco,
};
