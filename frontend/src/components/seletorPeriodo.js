/**
 * Seletor de periodo: setas de periodo anterior/proximo, botao de calendario com o intervalo
 * ativo e um popover com atalhos (Hoje, Esta semana, Proxima semana, Proximos 15 dias) e
 * datas personalizadas. Fecha ao clicar fora ou com Esc.
 */
import { diasEntre, formatarBR, hojeApi, segundaDe, semanaDe, somarDias } from './datas.js'

export const MAX_DIAS_PERIODO = 31

const ICONE_CALENDARIO = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/></svg>`

const ATALHOS = [
  ['hoje', 'Hoje', () => ({ dataInicio: hojeApi(), dataFim: hojeApi() })],
  ['semana', 'Esta semana', () => semanaDe(hojeApi())],
  ['proxima', 'Próxima semana', () => semanaDe(somarDias(hojeApi(), 7))],
  ['quinze', 'Próximos 15 dias', () => ({ dataInicio: hojeApi(), dataFim: somarDias(hojeApi(), 14) })]
]

/**
 * @param {{raiz: HTMLElement, inicial: {dataInicio: string, dataFim: string}, aoMudar: (periodo) => void}} opcoes
 */
export function criarSeletorPeriodo({ raiz, inicial, aoMudar }) {
  let periodo = { ...inicial }
  raiz.classList.add('seletor-periodo')
  raiz.innerHTML = `
    <button type="button" class="periodo-seta" data-passo="-1" aria-label="Período anterior">‹</button>
    <div class="periodo-centro">
      <button type="button" class="periodo-botao" aria-haspopup="dialog" aria-expanded="false">
        ${ICONE_CALENDARIO}<span class="periodo-texto"></span>
      </button>
      <div class="periodo-popover" role="dialog" aria-label="Escolher período" hidden>
        <div class="periodo-atalhos">
          ${ATALHOS.map(([id, nome]) => `<button type="button" class="periodo-atalho" data-atalho="${id}">${nome}</button>`).join('')}
        </div>
        <div class="periodo-campos">
          <label>Data inicial<input type="date" class="periodo-inicio" /></label>
          <label>Data final<input type="date" class="periodo-fim" /></label>
        </div>
        <p class="periodo-erro" role="alert" hidden></p>
        <button type="button" class="periodo-aplicar">Aplicar período</button>
      </div>
    </div>
    <button type="button" class="periodo-seta" data-passo="1" aria-label="Próximo período">›</button>`

  const botao = raiz.querySelector('.periodo-botao')
  const texto = raiz.querySelector('.periodo-texto')
  const popover = raiz.querySelector('.periodo-popover')
  const inicio = raiz.querySelector('.periodo-inicio')
  const fim = raiz.querySelector('.periodo-fim')
  const erro = raiz.querySelector('.periodo-erro')

  function mostrarErro(mensagem) {
    erro.hidden = !mensagem
    erro.textContent = mensagem || ''
  }

  function atualizar() {
    texto.textContent = periodo.dataInicio === periodo.dataFim
      ? formatarBR(periodo.dataInicio)
      : `${formatarBR(periodo.dataInicio)} a ${formatarBR(periodo.dataFim)}`
    inicio.value = periodo.dataInicio
    fim.value = periodo.dataFim
    mostrarErro('')
  }

  function abrir() {
    popover.hidden = false
    botao.setAttribute('aria-expanded', 'true')
    atualizar()
  }

  function fechar(devolverFoco = false) {
    if (popover.hidden) return
    popover.hidden = true
    botao.setAttribute('aria-expanded', 'false')
    if (devolverFoco) botao.focus()
  }

  function aplicar(novo) {
    periodo = novo
    atualizar()
    fechar()
    aoMudar({ ...periodo })
  }

  botao.addEventListener('click', () => (popover.hidden ? abrir() : fechar()))

  document.addEventListener('pointerdown', (evento) => {
    if (!popover.hidden && !raiz.contains(evento.target)) fechar()
  })
  raiz.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && !popover.hidden) {
      evento.stopPropagation()
      fechar(true)
    }
  })

  for (const [id, , calcular] of ATALHOS) {
    raiz.querySelector(`[data-atalho="${id}"]`).addEventListener('click', () => aplicar(calcular()))
  }

  raiz.querySelector('.periodo-aplicar').addEventListener('click', () => {
    if (!inicio.value || !fim.value) return mostrarErro('Informe a data inicial e a data final.')
    if (inicio.value > fim.value) return mostrarErro('A data inicial não pode ser depois da final.')
    if (diasEntre(inicio.value, fim.value) > MAX_DIAS_PERIODO) {
      return mostrarErro(`Escolha no máximo ${MAX_DIAS_PERIODO} dias.`)
    }
    aplicar({ dataInicio: inicio.value, dataFim: fim.value })
  })

  // Setas: anda o tamanho do periodo (uma semana seg-sab anda 7 dias para manter a segunda-feira)
  for (const seta of raiz.querySelectorAll('.periodo-seta')) {
    seta.addEventListener('click', () => {
      const dias = diasEntre(periodo.dataInicio, periodo.dataFim)
      const semana = dias === 6 && segundaDe(periodo.dataInicio) === periodo.dataInicio
      const passo = Number(seta.dataset.passo) * (semana ? 7 : dias)
      aplicar({ dataInicio: somarDias(periodo.dataInicio, passo), dataFim: somarDias(periodo.dataFim, passo) })
    })
  }

  atualizar()
  return {
    obter: () => ({ ...periodo }),
    definir(novo) {
      periodo = { ...novo }
      atualizar()
    }
  }
}
