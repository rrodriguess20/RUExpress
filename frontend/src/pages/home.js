
import '../style.css'
import '../styles/home.css'

const studentName = document.querySelector('#student-name')
const currentDate = document.querySelector('#current-date')

const noReservation = document.querySelector('#no-reservation')
const reservation = document.querySelector('#reservation')

const scheduleButton = document.querySelector('#schedule-button')
const qrButton = document.querySelector('#qr-button')

// Botões de logout
const logoutButton = document.querySelector('#logout-button')
const logoutButtonMobile = document.querySelector('#logout-button-mobile')

// Usuário atualmente logado
const currentUser = sessionStorage.getItem('currentUser')

// Impede acesso à Home sem login
if (!currentUser) {
  window.location.replace('/index.html')
}

// Dados temporários até existir identificação real do aluno pela API
const student = {
  name: 'Estudante'
}

studentName.textContent = student.name

const today = new Date()

currentDate.textContent = today.toLocaleDateString('pt-BR', {
  day: '2-digit',
  month: 'long'
})

// Recupera somente a reserva do usuário atualmente logado
function getReservation() {
  if (!currentUser) {
    return null
  }

  const reservationKey = `ruExpressReservation_${currentUser}`

  const savedReservation = localStorage.getItem(reservationKey)

  if (!savedReservation) {
    return null
  }

  try {
    return JSON.parse(savedReservation)
  } catch (error) {
    console.error('Erro ao carregar reserva:', error)

    localStorage.removeItem(reservationKey)

    return null
  }
}

// Atualiza a Home conforme o estado do agendamento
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

// Atualiza o horário exibido no card da reserva
function updateReservationTime(time) {
  if (!time) {
    return
  }

  const reservationTime =
    reservation.querySelector('[data-reservation-time]') ||
    reservation.querySelector('.reservation-time')

  if (reservationTime) {
    reservationTime.textContent = time
    return
  }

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

// Abrir tela de agendamento
scheduleButton?.addEventListener('click', () => {
  window.location.href = '/agendamento.html'
})

// Acessar QR Code (funcionalidade ainda em desenvolvimento)
qrButton?.addEventListener('click', () => {
  const savedReservation = getReservation()

  if (!savedReservation) {
    alert('Nenhuma refeição agendada.')
    return
  }

  alert(
    `QR Code da refeição será exibido aqui.\nHorário: ${savedReservation.horario}`
  )
})

// Encerrar sessão do estudante
function logout() {
  // Remove a identificação do usuário atual
  sessionStorage.removeItem('currentUser')

  // Remove a senha temporária usada na integração atual
  sessionStorage.removeItem('cozinhaSenha')

  // Não removemos as reservas do localStorage,
  // pois pertencem individualmente a cada usuário

  // Redireciona para a tela de login
  window.location.replace('/index.html')
}

// Logout na sidebar desktop
logoutButton?.addEventListener('click', logout)

// Logout na navegação mobile
logoutButtonMobile?.addEventListener('click', logout)

// Inicializa a Home
if (currentUser) {
  renderReservationState()
}

// Navegação para o Cardápio Semanal
document.getElementById('cardapio-button')?.addEventListener('click', () => {
  window.location.href = '/cardapio.html';
});