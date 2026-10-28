
const API_URL = 'http://localhost:3000'

const tableBody = document.getElementById('menu-table-body')
const weekLabel = document.getElementById('week-label')
const weekSubtitle = document.getElementById('week-subtitle')
const feedback = document.getElementById('menu-feedback')

const previousWeekButton = document.getElementById('previous-week')
const nextWeekButton = document.getElementById('next-week')
const currentWeekButton = document.getElementById('current-week')

const dayNames = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira'
]

function getMonday(date) {
  const result = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  )

  const weekday = result.getDay()
  result.setDate(result.getDate() + (weekday === 0 ? -6 : 1 - weekday))

  return result
}

function addDays(date, amount) {
  const result = new Date(date)
  result.setDate(result.getDate() + amount)
  return result
}

function formatApiDate(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatDisplayDate(date) {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit'
  }).format(date)
}

function isSameDay(dateA, dateB) {
  return (
    dateA.getFullYear() === dateB.getFullYear() &&
    dateA.getMonth() === dateB.getMonth() &&
    dateA.getDate() === dateB.getDate()
  )
}

let currentMonday = getMonday(new Date())
let requestVersion = 0

function updateWeekLabel() {
  const friday = addDays(currentMonday, 4)
  const actualMonday = getMonday(new Date())

  weekLabel.textContent =
    `${formatDisplayDate(currentMonday)} a ${formatDisplayDate(friday)}`

  const isCurrentWeek = isSameDay(currentMonday, actualMonday)

  weekSubtitle.textContent = isCurrentWeek
    ? 'Você está visualizando a semana atual'
    : 'Segunda a sexta-feira'

  currentWeekButton.hidden = isCurrentWeek
}

async function fetchMenu(date) {
  const response = await fetch(
    `${API_URL}/api/aluno/cardapio?data=${formatApiDate(date)}`
  )

  if (response.status === 404) {
    return {
      state: 'empty',
      description: 'Nenhum cardápio cadastrado'
    }
  }

  if (!response.ok) {
    throw new Error(`Erro HTTP ${response.status}`)
  }

  const result = await response.json()

  if (result.status !== 'OK') {
    throw new Error(result.mensagem || 'Erro ao consultar cardápio')
  }

  return {
    state: 'available',
    description: result.cardapio?.descricao || 'Descrição não informada'
  }
}

function createCell(content, className = '') {
  const cell = document.createElement('td')
  cell.textContent = content

  if (className) {
    cell.className = className
  }

  return cell
}

function createMenuRow(date, index, menu) {
  const row = document.createElement('tr')

  if (isSameDay(date, new Date())) {
    row.classList.add('today-row')
  }

  if (menu.state === 'empty') {
    row.classList.add('empty-row')
  }

  if (menu.state === 'error') {
    row.classList.add('error-row')
  }

  const dayCell = document.createElement('td')
  const dayName = document.createElement('strong')
  dayName.textContent = dayNames[index]
  dayCell.append(dayName)

  if (isSameDay(date, new Date())) {
    const todayBadge = document.createElement('span')
    todayBadge.className = 'today-badge'
    todayBadge.textContent = 'HOJE'
    dayCell.append(todayBadge)
  }

  const dateCell = createCell(formatDisplayDate(date))
  const mealCell = createCell(menu.description, 'meal-cell')

  const statusCell = document.createElement('td')
  const status = document.createElement('span')
  status.className = `menu-status ${menu.state}`

  if (menu.state === 'available') {
    status.textContent = 'Disponível'
  } else if (menu.state === 'empty') {
    status.textContent = 'Não cadastrado'
  } else {
    status.textContent = 'Erro'
  }

  statusCell.append(status)

  row.append(dayCell, dateCell, mealCell, statusCell)

  return row
}

async function loadWeek() {
  const version = ++requestVersion
  const monday = new Date(currentMonday)

  updateWeekLabel()

  tableBody.replaceChildren()
  feedback.textContent = 'Carregando cardápios da semana...'

  const dates = Array.from(
    { length: 5 },
    (_, index) => addDays(monday, index)
  )

  const results = await Promise.all(
    dates.map(async (date) => {
      try {
        return await fetchMenu(date)
      } catch (error) {
        console.error('Erro ao consultar cardápio:', error)

        return {
          state: 'error',
          description: 'Não foi possível carregar o cardápio'
        }
      }
    })
  )

  if (version !== requestVersion) return

  const rows = results.map((menu, index) =>
    createMenuRow(dates[index], index, menu)
  )

  tableBody.replaceChildren(...rows)

  const errorCount = results.filter(
    (menu) => menu.state === 'error'
  ).length

  feedback.textContent = errorCount
    ? 'Alguns cardápios não puderam ser carregados. Verifique a conexão com o servidor.'
    : ''
}

previousWeekButton.addEventListener('click', () => {
  currentMonday = addDays(currentMonday, -7)
  loadWeek()
})

nextWeekButton.addEventListener('click', () => {
  currentMonday = addDays(currentMonday, 7)
  loadWeek()
})

currentWeekButton.addEventListener('click', () => {
  currentMonday = getMonday(new Date())
  loadWeek()
})

loadWeek()
