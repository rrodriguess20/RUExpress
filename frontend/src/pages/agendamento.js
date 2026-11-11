import { setupLogout } from '../utils/logout.js'
import '../style.css'
import '../styles/agendamento.css'
import '../styles/passe.css'
import { api, getSession, toApiDate } from '../services/api.js'

import '../styles/logout.css'
setupLogout()

const scheduleDate = document.querySelector('#schedule-date')
const scheduleDay = document.querySelector('#schedule-day')
const timeGrid = document.querySelector('#time-grid')
const selectedTime = document.querySelector('#selected-time')
const confirmButton = document.querySelector('#confirm-button')
const message = document.querySelector('#schedule-message')

// Sessão do aluno logado
const session = getSession()

// Se alguém tentar acessar a página sem passar pelo login
if (!session) {
  window.location.href = '/index.html'
}

let selectedSlot = null

const hoje = new Date()
scheduleDay.value = toApiDate(hoje)
scheduleDay.min = toApiDate(hoje)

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

function renderGrade(blocos) {
  timeGrid.innerHTML = ''
  selectedSlot = null
  selectedTime.textContent = 'Nenhum horário selecionado'
  confirmButton.disabled = true

  if (blocos.length === 0) {
    timeGrid.innerHTML = '<p class="grid-loading">Nenhum bloco de horário cadastrado para este dia.</p>'
    return
  }

  for (const bloco of blocos) {
    const situacao = situacaoDoBloco(bloco)
    const botao = document.createElement('button')
    botao.type = 'button'
    botao.className = `time-slot${situacao.disponivel ? '' : ' unavailable'}`
    botao.disabled = !situacao.disponivel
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

  const { ok, data } = await api(`/aluno/blocos?data=${apiDate}`)
  if (!ok) {
    timeGrid.innerHTML = ''
    selectedTime.textContent = 'Nenhum horário selecionado'
    confirmButton.disabled = true
    showMessage('error', data.mensagem || 'Não foi possível carregar os horários.')
    return
  }
  hideMessage()
  renderGrade(data.blocos)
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
    token: session.token,
    body: {
      data: scheduleDay.value,
      blocoId: Number(selectedSlot.dataset.id),
      tipoRefeicao: 'almoco'
    }
  })

  if (!ok) {
    showMessage('error', data.mensagem || 'Não foi possível realizar o agendamento.')
    confirmButton.disabled = false
    confirmButton.innerHTML = 'Confirmar agendamento <span>→</span>'
    return
  }

  showMessage('success', 'Refeição agendada com sucesso!')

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

if (session) carregarGrade(scheduleDay.value)

