import { setupLogout } from '../utils/logout.js'
import '../style.css'
import '../styles/home.css'
import '../styles/passe.css'
import { api, getSession, toApiDate } from '../services/api.js'

import '../styles/logout.css'
setupLogout()

const studentName = document.querySelector('#student-name')
const currentDate = document.querySelector('#current-date')

const noReservation = document.querySelector('#no-reservation')
const reservation = document.querySelector('#reservation')
const reservationTime = document.querySelector('#reservation-time')

const scheduleButton = document.querySelector('#schedule-button')
const qrButton = document.querySelector('#qr-button')

// Sessão do aluno logado (token + dados do usuário)
const session = getSession()

// Se acessar a Home sem passar pelo login
if (!session) {
  window.location.href = '/index.html'
}

const today = new Date()
const todayApi = toApiDate(today)

studentName.textContent = session?.usuario.nome.split(' ')[0] || 'Estudante'

currentDate.textContent = today.toLocaleDateString('pt-BR', {
  day: '2-digit',
  month: 'long'
})

// Passe (reserva ativa de hoje) carregado da API, com o QR Code
let passe = null

function formatarHora(isoTime) {
  // "11:00:00" -> "11:00"
  return isoTime ? isoTime.slice(0, 5) : ''
}

function renderReservationState() {
  if (passe) {
    noReservation.classList.add('hidden')
    reservation.classList.remove('hidden')
    reservationTime.textContent = `${formatarHora(passe.bloco.horario_inicio)} - ${formatarHora(passe.bloco.horario_fim)}`
    return
  }

  noReservation.classList.remove('hidden')
  reservation.classList.add('hidden')
}

async function carregarReserva() {
  const { ok, status, data } = await api(`/aluno/reservas/minha?data=${todayApi}`, { token: session?.token })

  if (ok) {
    passe = data
  } else {
    passe = null
    // 404 = sem reserva hoje (normal). Outros erros não limpam a tela silenciosamente.
    if (status === 401) {
      window.location.href = '/index.html'
      return
    }
    if (status !== 404) console.warn(data.mensagem)
  }
  renderReservationState()
}

function abrirPasse() {
  if (!passe) {
    alert('Nenhuma refeição agendada para hoje.')
    return
  }

  const overlay = document.createElement('div')
  overlay.className = 'qr-overlay'
  overlay.innerHTML = `
    <div class="qr-modal" role="dialog" aria-modal="true" aria-label="Passe de refeição">
      <h3>Seu passe</h3>
      <p>Apresente este QR Code na portaria.</p>
      <img src="${passe.reserva.qrCode}" alt="QR Code da sua reserva" />
      <p class="qr-codigo">Código: <strong></strong></p>
      <p class="qr-horario">${formatarHora(passe.bloco.horario_inicio)} - ${formatarHora(passe.bloco.horario_fim)}</p>
      <button type="button" class="primary-button qr-fechar">Fechar</button>
    </div>
  `
  overlay.querySelector('.qr-codigo strong').textContent = passe.reserva.codigo_qr

  const fechar = () => overlay.remove()
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) fechar()
  })
  overlay.querySelector('.qr-fechar').addEventListener('click', fechar)
  document.body.appendChild(overlay)
}

scheduleButton.addEventListener('click', () => {
  window.location.href = '/agendamento.html'
})

qrButton.addEventListener('click', abrirPasse)

if (session) carregarReserva()
