import '../style.css'
import '../styles/agendamento.css'
import '../styles/passe.css'
import { api, toApiDate, REFEICOES, nomeRefeicao } from '../services/api.js'
import { exigirSessao, ligarBotoesSair } from '../services/sessao.js'

const scheduleDate = document.querySelector('#schedule-date')
const scheduleDay = document.querySelector('#schedule-day')
const timeGrid = document.querySelector('#time-grid')
const selectedTime = document.querySelector('#selected-time')
const confirmButton = document.querySelector('#confirm-button')
const message = document.querySelector('#schedule-message')

// Token do aluno logado (preenchido em iniciar(), depois da validacao da sessao)
let token = null

let selectedSlot = null

// Refeicao escolhida nas abas (pode vir da Home: /agendamento.html?refeicao=ALMOCO)
const parametrosDaUrl = new URLSearchParams(window.location.search)
const refeicaoDaUrl = parametrosDaUrl.get('refeicao') || parametrosDaUrl.get('tipoRefeicao')
let refeicaoAtual = REFEICOES.some((r) => r.id === refeicaoDaUrl) ? refeicaoDaUrl : null
// Dados do dia escolhido: todos os blocos ativos e as reservas do aluno (uma por refeicao)
let blocosDoDia = []
let minhasReservas = []
const mealTabs = document.querySelector('#meal-tabs')
const vegOpcao = document.querySelector('#veg-opcao')
const vegPrato = document.querySelector('#veg-prato')
const vegCheck = document.querySelector('#veg-check')
const vegQuero = document.querySelector('#veg-quero')

/** Refeicoes oferecidas no dia escolhido: as que tem horarios (ou ja uma reserva do aluno) */
function refeicoesDoDia() {
  return REFEICOES.filter((r) =>
    blocosDoDia.some((b) => b.refeicao === r.id) || minhasReservas.some((p) => p.refeicao === r.id))
}

const hoje = new Date()
scheduleDay.min = toApiDate(hoje)
// /agendamento.html?data=YYYY-MM-DD (vindo do cardapio): so vale de hoje em diante
const dataDaUrl = parametrosDaUrl.get('data')
scheduleDay.value = /^\d{4}-\d{2}-\d{2}$/.test(dataDaUrl || '') && dataDaUrl >= scheduleDay.min ? dataDaUrl : toApiDate(hoje)

function mostrarDia(apiDate) {
  const [ano, mes, dia] = apiDate.split('-').map(Number)
  scheduleDate.textContent = new Date(ano, mes - 1, dia).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long'
  })
}

function formatarHora(isoTime) {
  return isoTime ? isoTime.slice(0, 5) : ''
}

function formatarAbertura(isoDate) {
  const d = new Date(isoDate)
  const dia = String(d.getDate()).padStart(2, '0')
  const mes = String(d.getMonth() + 1).padStart(2, '0')
  const hora = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${dia}/${mes} às ${hora}:${min}`
}

/** Texto e estado de cada bloco, a partir da ocupação e da janela de reserva */
function situacaoDoBloco(bloco) {
  if (bloco.janela.estado === 'ENCERRADA') return { texto: 'Encerrado', disponivel: false }
  if (bloco.janela.estado === 'AINDA_FECHADA') return { texto: `Abre em ${formatarAbertura(bloco.janela.abreEm)}`, disponivel: false }
  if (bloco.vagas_restantes <= 0) return { texto: 'Lotado', disponivel: false }
  return { texto: `${bloco.vagas_restantes} vagas`, disponivel: true }
}

/** Abas das refeicoes; as que ja tem reserva do aluno mostram um ✓ */
function renderAbas() {
  mealTabs.innerHTML = ''
  for (const refeicao of refeicoesDoDia()) {
    const aba = document.createElement('button')
    aba.type = 'button'
    aba.className = `meal-tab${refeicao.id === refeicaoAtual ? ' selected' : ''}`
    aba.dataset.refeicao = refeicao.id
    aba.setAttribute('role', 'tab')
    aba.setAttribute('aria-selected', String(refeicao.id === refeicaoAtual))
    const reservada = minhasReservas.some((p) => p.refeicao === refeicao.id)
    aba.textContent = reservada ? `${refeicao.nome} ✓` : refeicao.nome
    aba.addEventListener('click', () => {
      refeicaoAtual = refeicao.id
      renderAbas()
      renderGrade()
    })
    mealTabs.appendChild(aba)
  }
}

function renderGrade() {
  timeGrid.innerHTML = ''
  selectedSlot = null
  selectedTime.textContent = 'Nenhum horário selecionado'
  confirmButton.disabled = true
  hideMessage()
  vegOpcao.hidden = true
  vegQuero.checked = false

  const blocos = blocosDoDia.filter((b) => b.refeicao === refeicaoAtual)
  if (blocos.length === 0) {
    timeGrid.innerHTML = '<p class="grid-loading"></p>'
    timeGrid.firstChild.textContent = `Nenhum horário de ${nomeRefeicao(refeicaoAtual).toLowerCase()} cadastrado para este dia.`
    return
  }

  // Uma reserva por refeicao por dia: com reserva, os horarios ficam so para consulta
  const reservaDaRefeicao = minhasReservas.find((p) => p.refeicao === refeicaoAtual)
  if (reservaDaRefeicao) {
    const inicio = formatarHora(reservaDaRefeicao.bloco.horario_inicio)
    const fim = formatarHora(reservaDaRefeicao.bloco.horario_fim)
    showMessage('info', `Você já reservou ${nomeRefeicao(refeicaoAtual).toLowerCase()} neste dia (${inicio} - ${fim}). Para mudar o horário, use "Reagendar" na tela inicial.`)
  }

  // O cardapio e por refeicao: a opcao vegetariana vale para todos os horarios dela
  if (blocos[0].tem_opcao_vegetariana) {
    vegOpcao.hidden = false
    vegPrato.textContent = blocos[0].prato_vegetariano
    vegCheck.hidden = Boolean(reservaDaRefeicao)
  }

  for (const bloco of blocos) {
    const situacao = situacaoDoBloco(bloco)
    const botao = document.createElement('button')
    botao.type = 'button'
    const disponivel = situacao.disponivel && !reservaDaRefeicao
    botao.className = `time-slot${disponivel ? '' : ' unavailable'}`
    botao.disabled = !disponivel
    botao.dataset.id = bloco.id
    botao.dataset.time = `${formatarHora(bloco.horario_inicio)} - ${formatarHora(bloco.horario_fim)}`
    botao.innerHTML = `
      <strong>${formatarHora(bloco.horario_inicio)}</strong>
      <span>até ${formatarHora(bloco.horario_fim)}</span>
      <small></small>
    `
    botao.querySelector('small').textContent = situacao.texto

    botao.addEventListener('click', () => {
      timeGrid.querySelectorAll('.time-slot').forEach((item) => item.classList.remove('selected'))
      botao.classList.add('selected')
      selectedSlot = botao

      selectedTime.textContent = botao.dataset.time
      confirmButton.disabled = false
      hideMessage()
    })

    timeGrid.appendChild(botao)
  }
}

async function carregarGrade(apiDate) {
  mostrarDia(apiDate)
  timeGrid.innerHTML = '<p class="grid-loading">Carregando horários...</p>'

  const [grade, minhas] = await Promise.all([
    api(`/aluno/blocos?data=${apiDate}`),
    api(`/aluno/reservas/minhas?data=${apiDate}`, { token })
  ])
  if (!grade.ok) {
    blocosDoDia = []
    minhasReservas = []
    renderAbas()
    vegOpcao.hidden = true
    timeGrid.innerHTML = ''
    selectedTime.textContent = 'Nenhum horário selecionado'
    confirmButton.disabled = true
    showMessage('error', grade.data.mensagem || 'Não foi possível carregar os horários.')
    return
  }
  blocosDoDia = grade.data.blocos
  minhasReservas = minhas.ok ? minhas.data.reservas : []

  // Sem refeicao escolhida (ou ela nao e servida neste dia): a primeira ainda nao reservada
  const doDia = refeicoesDoDia()
  if (!doDia.some((r) => r.id === refeicaoAtual)) {
    const livre = doDia.find((r) => !minhasReservas.some((p) => p.refeicao === r.id))
    refeicaoAtual = (livre || doDia[0] || REFEICOES[1]).id
  }
  renderAbas()
  renderGrade()
}

scheduleDay.addEventListener('change', () => {
  if (scheduleDay.value) carregarGrade(scheduleDay.value)
})

confirmButton.addEventListener('click', async () => {
  if (!selectedSlot) {
    return
  }

  confirmButton.disabled = true
  confirmButton.textContent = 'Agendando...'

  // RF004: reserva o bloco escolhido em nome do aluno logado (identificado pelo token)
  const { ok, data } = await api('/aluno/reservas', {
    method: 'POST',
    token,
    body: {
      data: scheduleDay.value,
      blocoId: Number(selectedSlot.dataset.id),
      tipoRefeicao: refeicaoAtual,
      opcaoVegetariana: !vegOpcao.hidden && vegQuero.checked
    }
  })

  if (!ok) {
    showMessage('error', data.mensagem || 'Não foi possível realizar o agendamento.')
    confirmButton.disabled = false
    confirmButton.innerHTML = 'Confirmar agendamento <span>→</span>'
    return
  }

  showMessage('success', `${nomeRefeicao(refeicaoAtual)} agendada com sucesso!`)

  // O passe (QR Code) fica disponível na Home
  setTimeout(() => {
    window.location.href = '/home.html'
  }, 1200)
})

function showMessage(type, text) {
  message.textContent = text
  message.className = `message ${type}`
}

function hideMessage() {
  message.className = 'message hidden'
}

async function iniciar() {
  const sessao = await exigirSessao(['ALUNO'])
  if (!sessao) return

  token = sessao.token
  ligarBotoesSair()
  carregarGrade(scheduleDay.value)
}

iniciar()
