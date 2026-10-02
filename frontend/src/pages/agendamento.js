import '../style.css'
import '../styles/agendamento.css'

const API_URL = 'http://localhost:3000/api'

const scheduleDate = document.querySelector('#schedule-date')
const slots = document.querySelectorAll('.time-slot:not(:disabled)')
const selectedTime = document.querySelector('#selected-time')
const confirmButton = document.querySelector('#confirm-button')
const message = document.querySelector('#schedule-message')

// Usuário que fez login
const currentUser = sessionStorage.getItem('currentUser')

// Se alguém tentar acessar a página sem passar pelo login
if (!currentUser) {
  window.location.href = '/index.html'
}

let selectedSlot = null

const today = new Date()

const apiDate = [
  today.getFullYear(),
  String(today.getMonth() + 1).padStart(2, '0'),
  String(today.getDate()).padStart(2, '0')
].join('-')

scheduleDate.textContent = today.toLocaleDateString('pt-BR', {
  weekday: 'long',
  day: '2-digit',
  month: 'long'
})

slots.forEach((slot) => {
  slot.addEventListener('click', () => {
    slots.forEach((item) => {
      item.classList.remove('selected')
    })

    slot.classList.add('selected')
    selectedSlot = slot

    selectedTime.textContent = slot.dataset.time
    confirmButton.disabled = false

    hideMessage()
  })
})

confirmButton.addEventListener('click', async () => {
  if (!selectedSlot) {
    return
  }

  confirmButton.disabled = true
  confirmButton.textContent = 'Agendando...'

  try {
    const response = await fetch(`${API_URL}/aluno/reservas`, {
      method: 'POST',

      headers: {
        'Content-Type': 'application/json'
      },

      body: JSON.stringify({
        data: apiDate,
        blocoId: selectedSlot.dataset.id,

        // Por enquanto usamos matrícula/e-mail como identificação
        nomeAluno: currentUser,

        tipoRefeicao: 'almoco'
      })
    })

    const data = await response.json()

    if (!response.ok) {
      throw new Error(
        data.mensagem || 'Não foi possível realizar o agendamento.'
      )
    }

    const reservation = {
      data: apiDate,
      blocoId: selectedSlot.dataset.id,
      horario: selectedSlot.dataset.time,
      tipoRefeicao: 'almoco',
      usuario: currentUser
    }

    // Cada usuário recebe sua própria chave de reserva
    const reservationKey =
      `ruExpressReservation_${currentUser}`

    localStorage.setItem(
      reservationKey,
      JSON.stringify(reservation)
    )

    showMessage(
      'success',
      'Refeição agendada com sucesso!'
    )

    setTimeout(() => {
      window.location.href = '/home.html'
    }, 1200)
  } catch (error) {
    showMessage(
      'error',
      error.message || 'Erro ao conectar com o servidor.'
    )

    confirmButton.disabled = false
    confirmButton.innerHTML =
      'Confirmar agendamento <span>→</span>'
  }
})

function showMessage(type, text) {
  message.textContent = text
  message.className = `message ${type}`
}

function hideMessage() {
  message.className = 'message hidden'
}