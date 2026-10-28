import '../style.css'
import '../styles/agendamento.css'

const API_URL = 'http://localhost:3000/api'

// Elementos da página
const scheduleDate = document.querySelector('#schedule-date')
const slotsContainer = document.querySelector(
  '#slots-container'
) || document.querySelector('.time-grid')

const selectedTime = document.querySelector('#selected-time')
const confirmButton = document.querySelector('#confirm-button')
const message = document.querySelector('#schedule-message')

// Dados do aluno autenticado
const currentUser = sessionStorage.getItem('currentUser')
const usuarioId = Number(sessionStorage.getItem('usuarioId'))

// Data atual
const today = new Date()

const apiDate = [
  today.getFullYear(),
  String(today.getMonth() + 1).padStart(2, '0'),
  String(today.getDate()).padStart(2, '0')
].join('-')

// Estado do agendamento
let selectedBlock = null
let isSubmitting = false

// Funções auxiliares
function showMessage(type, text) {
  if (!message) return

  message.textContent = text
  message.className = `message ${type}`
}

function hideMessage() {
  if (!message) return

  message.textContent = ''
  message.className = 'message hidden'
}

function formatTime(time) {
  return String(time).slice(0, 5)
}

function formatInterval(block) {
  const inicio = formatTime(block.horario_inicio)
  const fim = formatTime(block.horario_fim)

  return `${inicio} - ${fim}`
}

function isRegularLunchBlock(block) {
  return (
    block.ativo === true &&
    /^Almoço - Bloco \d+$/i.test(block.titulo)
  )
}

function setConfirmButton(enabled) {
  if (!confirmButton) return

  confirmButton.disabled = !enabled
}

// Cria um botão para cada bloco real do banco
function createSlot(block) {
  const button = document.createElement('button')

  button.type = 'button'
  button.className = 'time-slot'

  const vagas = Number(block.vagas_restantes)
  const available = vagas > 0

  button.dataset.id = String(block.id)
  button.dataset.time = formatInterval(block)

  const start = document.createElement('strong')
  start.textContent = formatTime(block.horario_inicio)

  const end = document.createElement('span')
  end.textContent = `até ${formatTime(block.horario_fim)}`

  const status = document.createElement('small')
  status.textContent = available
    ? `${vagas} vagas disponíveis`
    : 'Lotado'

  button.append(start, end, status)

  if (!available) {
    button.disabled = true
    button.classList.add('unavailable')

    return button
  }

  // Seleção do horário
  button.addEventListener('click', () => {
    if (isSubmitting) return

    slotsContainer
      .querySelectorAll('.time-slot')
      .forEach((slot) => {
        slot.classList.remove('selected')
      })

    button.classList.add('selected')

    selectedBlock = block

    if (selectedTime) {
      selectedTime.textContent = formatInterval(block)
    }

    setConfirmButton(true)
    hideMessage()

    console.log('Bloco selecionado:', {
      id: block.id,
      horario: formatInterval(block),
      vagas: block.vagas_restantes
    })
  })

  return button
}

// Consulta os horários cadastrados no Supabase
async function loadBlocks() {
  if (!slotsContainer) {
    console.error(
      'Elemento .time-grid não encontrado no HTML.'
    )

    showMessage(
      'error',
      'Não foi possível localizar a grade de horários.'
    )

    return
  }

  slotsContainer.replaceChildren()

  selectedBlock = null
  setConfirmButton(false)

  if (selectedTime) {
    selectedTime.textContent = 'Nenhum horário selecionado'
  }

  try {
    const response = await fetch(
      `${API_URL}/aluno/blocos?data=${apiDate}`
    )

    const data = await response.json()

    if (!response.ok || data.status === 'ERRO') {
      throw new Error(
        data.mensagem ||
        'Não foi possível carregar os horários.'
      )
    }

    if (!Array.isArray(data.blocos)) {
      throw new Error(
        'O servidor retornou uma lista de horários inválida.'
      )
    }

    // Exibe os blocos regulares de almoço
    const blocks = data.blocos
      .filter(isRegularLunchBlock)
      .sort((a, b) => {
        return a.horario_inicio.localeCompare(
          b.horario_inicio
        )
      })

    if (blocks.length === 0) {
      showMessage(
        'error',
        'Nenhum horário de almoço disponível para esta data.'
      )

      return
    }

    const buttons = blocks.map(createSlot)

    slotsContainer.replaceChildren(...buttons)

    hideMessage()

    console.log(
      `${blocks.length} blocos de almoço carregados.`
    )
  } catch (error) {
    console.error('Erro ao carregar horários:', error)

    showMessage(
      'error',
      error.message || 'Erro ao conectar com o servidor.'
    )
  }
}

// Confirma o agendamento no backend
async function confirmReservation() {
  if (isSubmitting) return

  if (!selectedBlock) {
    showMessage(
      'error',
      'Selecione um horário antes de confirmar.'
    )

    return
  }

  if (
    !currentUser ||
    !Number.isInteger(usuarioId) ||
    usuarioId <= 0
  ) {
    showMessage(
      'error',
      'Sessão inválida. Faça login novamente.'
    )

    return
  }

  const blocoId = Number(selectedBlock.id)

  if (!Number.isInteger(blocoId) || blocoId <= 0) {
    showMessage(
      'error',
      'O horário selecionado possui um ID inválido.'
    )

    return
  }

  isSubmitting = true
  setConfirmButton(false)

  const originalButtonHTML = confirmButton.innerHTML
  confirmButton.textContent = 'Agendando...'

  try {
    const response = await fetch(
      `${API_URL}/aluno/reservas`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          data: apiDate,
          usuarioId,
          blocoId,
          tipoRefeicao: 'almoco'
        })
      }
    )

    const data = await response.json()

    if (!response.ok || data.status === 'ERRO') {
      throw new Error(
        data.mensagem ||
        'Não foi possível realizar o agendamento.'
      )
    }

    // Guarda a reserva para exibição na página inicial
    const reservation = {
      data: apiDate,
      blocoId,
      horario: formatInterval(selectedBlock),
      tipoRefeicao: 'almoco',
      usuarioId,
      usuario: currentUser,
      codigo: data.reserva?.codigo ?? data.codigo ?? null
    }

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

    console.log('Reserva confirmada:', data)

    setTimeout(() => {
      window.location.href = '/home.html'
    }, 1200)
  } catch (error) {
    console.error(
      'Erro ao confirmar agendamento:',
      error
    )

    showMessage(
      'error',
      error.message ||
      'Erro ao conectar com o servidor.'
    )

    isSubmitting = false
    setConfirmButton(true)
  } finally {
    confirmButton.innerHTML = originalButtonHTML
  }
}

// Inicialização da página
function initialize() {
  if (
    !currentUser ||
    !Number.isInteger(usuarioId) ||
    usuarioId <= 0
  ) {
    window.location.replace('/index.html')
    return
  }

  if (
    !scheduleDate ||
    !slotsContainer ||
    !confirmButton ||
    !selectedTime
  ) {
    console.error(
      'Elementos obrigatórios da página não encontrados.'
    )
    return
  }

  scheduleDate.textContent = today.toLocaleDateString(
    'pt-BR',
    {
      weekday: 'long',
      day: '2-digit',
      month: 'long'
    }
  )

  setConfirmButton(false)

  confirmButton.addEventListener(
    'click',
    confirmReservation
  )

  loadBlocks()
}

initialize()
