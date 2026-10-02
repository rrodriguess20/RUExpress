import '../style.css'
import '../styles/home.css'

const studentName = document.querySelector('#student-name')
const currentDate = document.querySelector('#current-date')

const noReservation = document.querySelector('#no-reservation')
const reservation = document.querySelector('#reservation')

const scheduleButton = document.querySelector('#schedule-button')
const qrButton = document.querySelector('#qr-button')

// Dados temporários até existir identificação do aluno pela API
const student = {
  name: 'Estudante'
}

// false = sem agendamento
// true = com agendamento
const hasReservation = true

studentName.textContent = student.name

const today = new Date()

currentDate.textContent = today.toLocaleDateString('pt-BR', {
  day: '2-digit',
  month: 'long'
})

function renderReservationState() {
  if (hasReservation) {
    noReservation.classList.add('hidden')
    reservation.classList.remove('hidden')
    return
  }

  noReservation.classList.remove('hidden')
  reservation.classList.add('hidden')
}

scheduleButton.addEventListener('click', () => {
  alert('Tela de agendamento será aberta aqui.')
})

qrButton.addEventListener('click', () => {
  alert('QR Code da refeição será exibido aqui.')
})

renderReservationState()