/** Utilitarios de data (YYYY-MM-DD, fuso local) usados pelos componentes do cardapio */
import { toApiDate } from '../services/api.js'

export const dataLocal = (api) => {
  const [a, m, d] = api.split('-').map(Number)
  return new Date(a, m - 1, d)
}

export const somarDias = (api, n) => {
  const d = dataLocal(api)
  d.setDate(d.getDate() + n)
  return toApiDate(d)
}

/** Segunda-feira da semana da data */
export const segundaDe = (api) => {
  const dia = dataLocal(api).getDay()
  return somarDias(api, dia === 0 ? -6 : 1 - dia)
}

/** Quantidade de dias do intervalo, contando as duas pontas */
export const diasEntre = (inicio, fim) =>
  Math.round((dataLocal(fim) - dataLocal(inicio)) / 86400000) + 1

/** Todas as datas do intervalo */
export const listaDias = (inicio, fim) =>
  Array.from({ length: diasEntre(inicio, fim) }, (_, i) => somarDias(inicio, i))

/** 2026-12-07 -> 07/12/2026 */
export const formatarBR = (api) => dataLocal(api).toLocaleDateString('pt-BR')

/** 2026-12-07 -> 07/12 */
export const formatarCurta = (api) =>
  dataLocal(api).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

/** 2026-12-07 -> Seg */
export const diaAbreviado = (api) => {
  const nome = dataLocal(api).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
  return nome.charAt(0).toUpperCase() + nome.slice(1)
}

/** 2026-12-07 -> Segunda-feira, 07/12/2026 */
export const diaExtenso = (api) => {
  const nome = dataLocal(api).toLocaleDateString('pt-BR', { weekday: 'long' })
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)}, ${formatarBR(api)}`
}

export const hojeApi = () => toApiDate(new Date())

/** Semana de segunda a sabado que contem a data */
export const semanaDe = (api) => {
  const inicio = segundaDe(api)
  return { dataInicio: inicio, dataFim: somarDias(inicio, 5) }
}
