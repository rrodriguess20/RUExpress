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
const reagendarButton = document.querySelector('#reagendar-botao')
const cancelarButton = document.querySelector('#cancelar-botao')
const reservaMensagem = document.querySelector('#reserva-mensagem')

const today = new Date()
const todayApi = toApiDate(today)

// Passe (reserva ativa de hoje) carregado da API, com o QR Code
let passe = null
let token = null

function formatarHora(isoTime) {
  // "11:00:00" -> "11:00"
  return isoTime ? isoTime.slice(0, 5) : ''
}

function mostrarMensagem(tipo, texto) {
  reservaMensagem.textContent = texto
  reservaMensagem.className = `reserva-mensagem ${tipo}`
  reservaMensagem.hidden = false
}

function renderReservationState() {
  if (passe) {
    noReservation.classList.add('hidden')
    reservation.classList.remove('hidden')
    reservationTime.textContent = `${formatarHora(passe.bloco.horario_inicio)} - ${formatarHora(passe.bloco.horario_fim)}`
    const badge = reservation.querySelector('.status-badge')
    const titulo = reservation.querySelector('h3')
    const acoes = document.querySelector('.reserva-acoes')

    if (passe.entradaRegistrada) {
      // Refeicao ja utilizada: sem QR, sem cancelar nem reagendar
      badge.textContent = 'Refeição utilizada'
      titulo.textContent = 'Sua refeição já foi utilizada.'
      qrButton.style.display = 'none'
      acoes.hidden = true
      mostrarMensagem('sucesso', 'Entrada registrada. Não é possível cancelar nem reagendar esta refeição.')
    } else {
      badge.textContent = 'Refeição agendada'
      titulo.textContent = 'Sua refeição está confirmada!'
      qrButton.style.display = ''
      acoes.hidden = false
      reservaMensagem.hidden = true
    }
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

/** Cancela a reserva de hoje (POST /aluno/reservas/cancelar), depois de confirmar com o aluno */
async function cancelarReserva() {
  if (!passe) return
  if (!window.confirm('Cancelar a sua reserva de hoje? Depois de cancelar, você pode fazer uma nova reserva se a janela ainda estiver aberta.')) return

  cancelarButton.disabled = true
  const { ok, data } = await api('/aluno/reservas/cancelar', {
    method: 'POST',
    token,
    body: { codigo: passe.reserva.codigo_qr }
  })
  cancelarButton.disabled = false

  if (!ok) {
    mostrarMensagem('erro', data.mensagem || 'Não foi possível cancelar a reserva.')
    return
  }

  passe = null
  renderReservationState()
  mostrarMensagem('sucesso', 'Reserva cancelada.')
}

/** Abre a lista de blocos com vagas para trocar o horário (PUT /aluno/reservas/trocar-bloco) */
async function abrirReagendar() {
  if (!passe) return

  const overlay = document.createElement('div')
  overlay.className = 'qr-overlay'

  const modal = document.createElement('div')
  modal.className = 'qr-modal'
  modal.setAttribute('role', 'dialog')
  modal.setAttribute('aria-modal', 'true')
  modal.setAttribute('aria-label', 'Reagendar refeição')

  const titulo = document.createElement('h3')
  titulo.textContent = 'Reagendar refeição'

  const instrucao = document.createElement('p')
  instrucao.textContent = 'Escolha outro horário com vagas. Só aparecem os blocos que ainda aceitam reserva.'

  const lista = document.createElement('div')
  lista.className = 'reagendar-lista'

  const erro = document.createElement('p')
  erro.className = 'reserva-mensagem erro'
  erro.hidden = true

  const fechar = () => overlay.remove()
  const botaoFechar = document.createElement('button')
  botaoFechar.type = 'button'
  botaoFechar.className = 'ghost-button'
  botaoFechar.textContent = 'Voltar'
  botaoFechar.addEventListener('click', fechar)

  modal.append(titulo, instrucao, lista, erro, botaoFechar)
  overlay.appendChild(modal)
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) fechar()
  })
  document.body.appendChild(overlay)

  const { ok, data } = await api(`/aluno/blocos?data=${todayApi}`)
  if (!ok) {
    erro.textContent = data.mensagem || 'Não foi possível carregar os horários.'
    erro.hidden = false
    return
  }

  const disponiveis = data.blocos.filter(
    (b) => b.id !== passe.bloco.id && b.janela.estado === 'ABERTA' && b.vagas_restantes > 0
  )

  if (disponiveis.length === 0) {
    const vazio = document.createElement('p')
    vazio.textContent = 'Não há outros horários disponíveis agora.'
    lista.appendChild(vazio)
    return
  }

  for (const bloco of disponiveis) {
    const botao = document.createElement('button')
    botao.type = 'button'
    botao.className = 'reagendar-opcao'
    botao.textContent = `${formatarHora(bloco.horario_inicio)} - ${formatarHora(bloco.horario_fim)} · ${bloco.vagas_restantes} vagas`

    botao.addEventListener('click', async () => {
      lista.querySelectorAll('button').forEach((b) => { b.disabled = true })
      const resposta = await api('/aluno/reservas/trocar-bloco', {
        method: 'PUT',
        token,
        body: { data: todayApi, codigo: passe.reserva.codigo_qr, novoBlocoId: bloco.id }
      })

      if (!resposta.ok) {
        erro.textContent = resposta.data.mensagem || 'Não foi possível trocar o horário.'
        erro.hidden = false
        lista.querySelectorAll('button').forEach((b) => { b.disabled = false })
        return
      }

      overlay.remove()
      await carregarReserva()
      mostrarMensagem('sucesso', 'Horário alterado com sucesso.')
    })

    lista.appendChild(botao)
  }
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
  reagendarButton.addEventListener('click', abrirReagendar)
  cancelarButton.addEventListener('click', cancelarReserva)

  ligarBotoesSair()
  carregarReserva()
}

iniciar()
