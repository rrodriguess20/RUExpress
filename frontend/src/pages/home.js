import '../style.css'
import '../styles/home.css'
import '../styles/passe.css'
import { api, toApiDate, REFEICOES, nomeRefeicao } from '../services/api.js'
import { exigirSessao, ligarBotoesSair } from '../services/sessao.js'

const studentName = document.querySelector('#student-name')
const currentDate = document.querySelector('#current-date')

const refeicoesDia = document.querySelector('#refeicoes-dia')
const noReservation = document.querySelector('#no-reservation')
const scheduleButton = document.querySelector('#schedule-button')
const reservaMensagem = document.querySelector('#reserva-mensagem')
const tplReservada = document.querySelector('#tpl-reservada')
const tplLivre = document.querySelector('#tpl-livre')

const today = new Date()
const todayApi = toApiDate(today)

// Passes (reservas ativas de hoje, uma por refeicao) e blocos do dia, carregados da API
let passes = []
let blocosHoje = []
let cardapiosHoje = []
let token = null

function formatarHora(isoTime) {
  // "11:00:00" -> "11:00"
  return isoTime ? isoTime.slice(0, 5) : ''
}

function horario(bloco) {
  return `${formatarHora(bloco.horario_inicio)} - ${formatarHora(bloco.horario_fim)}`
}

function mostrarMensagem(tipo, texto) {
  reservaMensagem.textContent = texto
  reservaMensagem.className = `reserva-mensagem ${tipo}`
  reservaMensagem.hidden = false
}

/** Linha com a tag verde de opcao vegetariana */
function linhaVegetariana(texto) {
  const linha = document.createElement('div')
  linha.className = 'linha-vegetariana'
  const tag = document.createElement('span')
  tag.className = 'tag-vegetariana'
  tag.textContent = 'Opção vegetariana'
  const detalhe = document.createElement('span')
  detalhe.textContent = texto
  linha.append(tag, detalhe)
  return linha
}

/** Cartao de uma refeicao reservada: passe (QR), reagendar e cancelar */
function cartaoReservada(passe) {
  const cartao = tplReservada.content.firstElementChild.cloneNode(true)
  cartao.dataset.refeicao = passe.refeicao
  const nome = nomeRefeicao(passe.refeicao)
  cartao.querySelector('.reserva-horario').textContent = horario(passe.bloco)
  if (passe.reserva.opcao_vegetariana) {
    const prato = cardapiosHoje.find((c) => c.tipo_refeicao === passe.refeicao)?.prato_vegetariano
    cartao.querySelector('h3').insertAdjacentElement('afterend', linhaVegetariana(prato ? `você escolheu: ${prato}` : 'escolhida por você'))
  }

  if (passe.entradaRegistrada) {
    // Refeicao ja utilizada: sem QR, sem cancelar nem reagendar
    cartao.querySelector('.status-badge').textContent = 'Utilizada'
    cartao.querySelector('h3').textContent = `${nome}: entrada registrada.`
    cartao.querySelector('.qr-button').remove()
    cartao.querySelector('.reserva-acoes').remove()
    return cartao
  }

  cartao.querySelector('h3').textContent = `${nome}: reserva confirmada!`
  cartao.querySelector('.qr-button').addEventListener('click', () => abrirPasse(passe))
  cartao.querySelector('.reagendar-botao').addEventListener('click', () => abrirReagendar(passe))
  cartao.querySelector('.cancelar-botao').addEventListener('click', (event) => cancelarReserva(passe, event.currentTarget))
  return cartao
}

/** Cartao de uma refeicao sem reserva: leva ao agendamento ja com a refeicao escolhida */
function cartaoLivre(refeicao, blocos) {
  const cartao = tplLivre.content.firstElementChild.cloneNode(true)
  cartao.dataset.refeicao = refeicao.id
  cartao.querySelector('h3').textContent = refeicao.nome
  const cardapio = cardapiosHoje.find((c) => c.tipo_refeicao === refeicao.id)
  if (cardapio?.tem_opcao_vegetariana) {
    cartao.querySelector('h3').insertAdjacentElement('afterend', linhaVegetariana(cardapio.prato_vegetariano))
  }
  const abertos = blocos.filter((b) => b.janela.estado === 'ABERTA' && b.vagas_restantes > 0)
  const botao = cartao.querySelector('.agendar-botao')
  const texto = cartao.querySelector('.livre-texto')

  if (abertos.length > 0) {
    texto.textContent = `${abertos.length} horário(s) com vagas a partir de ${formatarHora(abertos[0].horario_inicio)}.`
  } else if (blocos.every((b) => b.janela.estado === 'ENCERRADA')) {
    texto.textContent = 'Os horários desta refeição já encerraram hoje.'
    botao.remove()
    return cartao
  } else {
    texto.textContent = 'Sem horários abertos agora. Confira quando as reservas abrem.'
  }
  botao.addEventListener('click', () => {
    window.location.href = `/agendamento.html?refeicao=${refeicao.id}`
  })
  return cartao
}

/** Uma linha por refeicao que tem horarios hoje (ou uma reserva), na ordem do dia */
function renderRefeicoes() {
  refeicoesDia.innerHTML = ''
  let mostradas = 0
  for (const refeicao of REFEICOES) {
    const passe = passes.find((p) => p.refeicao === refeicao.id)
    const blocos = blocosHoje.filter((b) => b.refeicao === refeicao.id)
    if (passe) refeicoesDia.appendChild(cartaoReservada(passe))
    else if (blocos.length > 0) refeicoesDia.appendChild(cartaoLivre(refeicao, blocos))
    else continue
    mostradas += 1
  }
  noReservation.classList.toggle('hidden', mostradas > 0)
}

async function carregarReservas() {
  const [minhas, grade, cardapio] = await Promise.all([
    api(`/aluno/reservas/minhas?data=${todayApi}`, { token }),
    api(`/aluno/blocos?data=${todayApi}`),
    api(`/aluno/cardapio?data=${todayApi}`)
  ])
  cardapiosHoje = cardapio.ok ? cardapio.data.cardapios : []
  passes = minhas.ok ? minhas.data.reservas : []
  // 404 = sem cardapio hoje (normal): nenhuma refeicao para mostrar
  blocosHoje = grade.ok ? grade.data.blocos : []
  if (!minhas.ok) console.warn(minhas.data.mensagem)
  renderRefeicoes()
}

/** Monta o passe com elementos do DOM (sem innerHTML) */
function abrirPasse(passe) {
  const overlay = document.createElement('div')
  overlay.className = 'qr-overlay'

  const modal = document.createElement('div')
  modal.className = 'qr-modal'
  modal.setAttribute('role', 'dialog')
  modal.setAttribute('aria-modal', 'true')
  modal.setAttribute('aria-label', 'Passe de refeição')

  const titulo = document.createElement('h3')
  titulo.textContent = `Seu passe · ${nomeRefeicao(passe.refeicao)}`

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

  const horarioEl = document.createElement('p')
  horarioEl.className = 'qr-horario'
  horarioEl.textContent = horario(passe.bloco)

  const fechar = () => overlay.remove()
  const botaoFechar = document.createElement('button')
  botaoFechar.type = 'button'
  botaoFechar.className = 'primary-button qr-fechar'
  botaoFechar.textContent = 'Fechar'
  botaoFechar.addEventListener('click', fechar)

  modal.append(titulo, instrucao, imagem, codigo, horarioEl, botaoFechar)
  overlay.appendChild(modal)
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) fechar()
  })
  document.body.appendChild(overlay)
}

/** Cancela uma reserva de hoje (POST /aluno/reservas/cancelar), depois de confirmar com o aluno */
async function cancelarReserva(passe, botao) {
  const nome = nomeRefeicao(passe.refeicao).toLowerCase()
  if (!window.confirm(`Cancelar a sua reserva de ${nome} de hoje? Depois de cancelar, você pode fazer uma nova reserva se a janela ainda estiver aberta.`)) return

  botao.disabled = true
  const { ok, data } = await api('/aluno/reservas/cancelar', {
    method: 'POST',
    token,
    body: { codigo: passe.reserva.codigo_qr }
  })
  botao.disabled = false

  if (!ok) {
    mostrarMensagem('erro', data.mensagem || 'Não foi possível cancelar a reserva.')
    return
  }

  await carregarReservas()
  mostrarMensagem('sucesso', `Reserva de ${nome} cancelada.`)
}

/** Abre a lista de blocos da mesma refeicao com vagas para trocar o horário (PUT /aluno/reservas/trocar-bloco) */
async function abrirReagendar(passe) {
  const overlay = document.createElement('div')
  overlay.className = 'qr-overlay'

  const modal = document.createElement('div')
  modal.className = 'qr-modal'
  modal.setAttribute('role', 'dialog')
  modal.setAttribute('aria-modal', 'true')
  modal.setAttribute('aria-label', 'Reagendar refeição')

  const titulo = document.createElement('h3')
  titulo.textContent = `Reagendar · ${nomeRefeicao(passe.refeicao)}`

  const instrucao = document.createElement('p')
  instrucao.textContent = 'Escolha outro horário com vagas desta refeição. Só aparecem os blocos que ainda aceitam reserva.'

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

  // Troca so entre horarios da mesma refeicao
  const disponiveis = data.blocos.filter(
    (b) => b.refeicao === passe.refeicao && b.id !== passe.bloco.id && b.janela.estado === 'ABERTA' && b.vagas_restantes > 0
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
    botao.textContent = `${horario(bloco)} · ${bloco.vagas_restantes} vagas`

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
      await carregarReservas()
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

  ligarBotoesSair()
  carregarReservas()
}

iniciar()
