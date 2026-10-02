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

studentName.textContent = student.name

const today = new Date()

currentDate.textContent = today.toLocaleDateString('pt-BR', {
  day: '2-digit',
  month: 'long'
})

// Recupera a reserva salva pela tela de agendamento
function getReservation() {
  const savedReservation = localStorage.getItem('ruExpressReservation')

  if (!savedReservation) {
    return null
  }

  try {
    return JSON.parse(savedReservation)
  } catch (error) {
    console.error('Erro ao carregar reserva:', error)

    localStorage.removeItem('ruExpressReservation')

    return null
  }
}

function renderReservationState() {
  const savedReservation = getReservation()

  if (savedReservation) {
    noReservation.classList.add('hidden')
    reservation.classList.remove('hidden')

    updateReservationTime(savedReservation.horario)

    return
  }

  noReservation.classList.remove('hidden')
  reservation.classList.add('hidden')
}

function updateReservationTime(time) {
  if (!time) {
    return
  }

  // Procura o horário já existente no card da reserva
  const reservationTime =
    reservation.querySelector('[data-reservation-time]') ||
    reservation.querySelector('.reservation-time')

  if (reservationTime) {
    reservationTime.textContent = time
    return
  }

  // Caso o HTML ainda não tenha um elemento específico para o horário,
  // procura algum elemento que contenha um horário no formato 00:00 - 00:00
  const elements = reservation.querySelectorAll(
    'strong, span, p, h2, h3'
  )

  for (const element of elements) {
    if (
      /\d{2}:\d{2}\s*-\s*\d{2}:\d{2}/.test(
        element.textContent
      )
    ) {
      element.textContent = time
      return
    }
  }
}

scheduleButton.addEventListener('click', () => {
  window.location.href = '/agendamento.html'
})

qrButton.addEventListener('click', () => {
  const savedReservation = getReservation()

  if (!savedReservation) {
    alert('Nenhuma refeição agendada.')
    return
  }

  alert(
    `QR Code da refeição será exibido aqui.\nHorário: ${savedReservation.horario}`
  )
})

renderReservationState()