import '../style.css'
import '../styles/home.css'
import '../styles/passe.css'
import { api, toApiDate } from '../services/api.js'
import { exigirSessao, ligarBotoesSair } from '../services/sessao.js'

const studentName = document.querySelector('#student-name')
const currentDate = document.querySelector('#current-date')

const noReservation = document.querySelector('#no-reservation')
const reservation = document.querySelector('#reservation')
const reservationTime = document.querySelector('#reservation-time')

const scheduleButton = document.querySelector('#schedule-button')
const qrButton = document.querySelector('#qr-button')

const today = new Date()
const todayApi = toApiDate(today)

// Passe (reserva ativa de hoje) carregado da API, com o QR Code
let passe = null
let token = null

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
  const { ok, status, data } = await api(`/aluno/reservas/minha?data=${todayApi}`, { token })

  if (ok) {
    passe = data
  } else {
    passe = null
    // 404 = sem reserva hoje (normal). Outros erros aparecem no console.
    if (status !== 404) console.warn(data.mensagem)
  }
  renderReservationState()
}

/** Monta o passe com elementos do DOM (sem innerHTML) */
function abrirPasse() {
  if (!passe) {
    alert('Nenhuma refeição agendada para hoje.')
    return
  }

  const overlay = document.createElement('div')
  overlay.className = 'qr-overlay'

  const modal = document.createElement('div')
  modal.className = 'qr-modal'
  modal.setAttribute('role', 'dialog')
  modal.setAttribute('aria-modal', 'true')
  modal.setAttribute('aria-label', 'Passe de refeição')

  const titulo = document.createElement('h3')
  titulo.textContent = 'Seu passe'

  const instrucao = document.createElement('p')
  instrucao.textContent = 'Apresente este QR Code na portaria.'

  const imagem = document.createElement('img')
  imagem.src = passe.reserva.qrCode
  imagem.alt = 'QR Code da sua reserva'

  const codigo = document.createElement('p')
  codigo.className = 'qr-codigo'
  codigo.append('Código: ')
  const codigoValor = document.createElement('strong')
  codigoValor.textContent = passe.reserva.codigo_qr
  codigo.appendChild(codigoValor)

  const horario = document.createElement('p')
  horario.className = 'qr-horario'
  horario.textContent = `${formatarHora(passe.bloco.horario_inicio)} - ${formatarHora(passe.bloco.horario_fim)}`

  const fechar = () => overlay.remove()
  const botaoFechar = document.createElement('button')
  botaoFechar.type = 'button'
  botaoFechar.className = 'primary-button qr-fechar'
  botaoFechar.textContent = 'Fechar'
  botaoFechar.addEventListener('click', fechar)

  modal.append(titulo, instrucao, imagem, codigo, horario, botaoFechar)
  overlay.appendChild(modal)
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) fechar()
  })
  document.body.appendChild(overlay)
}

async function iniciar() {
  const sessao = await exigirSessao(['ALUNO'])
  if (!sessao) return

  token = sessao.token
  // Nome real vindo de /auth/me (primeiro nome na saudação)
  studentName.textContent = sessao.usuario.nome.split(' ')[0] || 'Estudante'

  currentDate.textContent = today.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long'
  })

  scheduleButton.addEventListener('click', () => {
    window.location.href = '/agendamento.html'
  })
  qrButton.addEventListener('click', abrirPasse)

  ligarBotoesSair()
  carregarReserva()
}

iniciar()
