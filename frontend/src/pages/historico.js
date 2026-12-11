import '../style.css'
import '../styles/home.css'
import '../styles/refeicoes.css'
import { api, clearSession, nomeRefeicao } from '../services/api.js'
import { exigirSessao, ligarBotoesSair } from '../services/sessao.js'

const TAMANHO_PAGINA = 10

function iniciarHistorico({ token }) {
  const lista = document.querySelector('#historico-lista')
  const botaoMais = document.querySelector('#historico-mais')
  let pagina = 1
  let carregados = 0

  const hora = (valor) => (valor ? valor.slice(0, 5) : '')

  function formatarData(isoDate) {
    if (!isoDate) return ''
    const [ano, mes, dia] = isoDate.split('-')
    return `${dia}/${mes}/${ano}`
  }

  function chip(texto, classe = '') {
    const span = document.createElement('span')
    span.className = `chip ${classe}`.trim()
    span.textContent = texto
    return span
  }

  function cartao(r) {
    const li = document.createElement('li')
    li.className = 'historico-item'

    const topo = document.createElement('div')
    topo.className = 'historico-topo'
    const data = document.createElement('strong')
    data.textContent = formatarData(r.data_servico)
    topo.appendChild(data)
    const situacao = {
      CONFIRMADA: ['Confirmada', 'ok'],
      UTILIZADA: ['Utilizada', 'ok'],
      CANCELADA: ['Cancelada', 'cancelada'],
      EXPIRADA: ['Expirada', 'cancelada'],
    }[r.status] || [r.status, '']
    topo.appendChild(chip(situacao[0], situacao[1]))

    const prato = document.createElement('p')
    prato.className = 'historico-prato'
    prato.textContent = r.prato_principal || r.descricao || 'Cardápio não detalhado'

    const meta = document.createElement('div')
    meta.className = 'historico-meta'
    meta.appendChild(chip(nomeRefeicao(r.refeicao)))
    if (r.vegetariana) meta.appendChild(chip('Vegetariana'))
    meta.appendChild(chip(`${r.bloco_titulo} · ${hora(r.horario_inicio)} – ${hora(r.horario_fim)}`))
    meta.appendChild(chip(r.check_in ? 'Entrada registrada' : 'Sem entrada', r.check_in ? 'ok' : ''))
    if (r.via_encaixe) meta.appendChild(chip('Encaixe'))

    li.append(topo, prato, meta)
    return li
  }

  async function carregarPagina() {
    botaoMais.disabled = true
    const { ok, status, data } = await api(`/aluno/reservas/historico?pagina=${pagina}&limite=${TAMANHO_PAGINA}`, { token })

    if (status === 401) {
      clearSession()
      window.location.replace('/index.html')
      return
    }

    if (pagina === 1) lista.innerHTML = ''
    lista.querySelectorAll('.refeicoes-vazio').forEach((el) => el.remove())

    if (!ok) {
      const li = document.createElement('li')
      li.className = 'refeicoes-vazio'
      li.textContent = data.mensagem || 'Não foi possível carregar o histórico.'
      lista.appendChild(li)
      botaoMais.hidden = true
      return
    }

    if (pagina === 1 && data.itens.length === 0) {
      const li = document.createElement('li')
      li.className = 'refeicoes-vazio'
      li.textContent = 'Você ainda não tem refeições anteriores.'
      lista.appendChild(li)
    }

    data.itens.forEach((r) => lista.appendChild(cartao(r)))
    carregados += data.itens.length
    botaoMais.hidden = carregados >= data.total
    botaoMais.disabled = false
  }

  botaoMais.addEventListener('click', () => {
    pagina += 1
    carregarPagina()
  })

  carregarPagina()
}

async function iniciar() {
  const sessao = await exigirSessao(['ALUNO'])
  if (!sessao) return

  ligarBotoesSair()
  iniciarHistorico(sessao)
}

iniciar()
