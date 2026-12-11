import '../style.css'
import '../styles/home.css'
import '../styles/refeicoes.css'
import { api, clearSession, toApiDate } from '../services/api.js'
import { exigirSessao, ligarBotoesSair } from '../services/sessao.js'

async function iniciar() {
  const sessao = await exigirSessao(['ALUNO'])
  if (!sessao) return

  ligarBotoesSair()
  mostrarCardapio(sessao)
}

iniciar()

function mostrarCardapio({ token }) {
  const hoje = new Date()
  const conteudo = document.querySelector('#cardapio-conteudo')

  document.querySelector('#cardapio-data').textContent = hoje.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long'
  })

  function item(rotulo, valor, destaque = false) {
    const div = document.createElement('div')
    div.className = destaque ? 'cardapio-item destaque' : 'cardapio-item'
    const span = document.createElement('span')
    const strong = document.createElement('strong')
    span.textContent = rotulo
    strong.textContent = valor
    div.append(span, strong)
    return div
  }

  async function carregar() {
    const { ok, status, data } = await api(`/aluno/cardapio?data=${toApiDate(hoje)}`, { token })

    if (status === 401) {
      clearSession()
      window.location.replace('/index.html')
      return
    }

    conteudo.innerHTML = ''

    if (!ok) {
      const p = document.createElement('p')
      p.className = 'refeicoes-vazio'
      p.textContent = status === 404
        ? 'Ainda não há cardápio cadastrado para hoje.'
        : data.mensagem || 'Não foi possível carregar o cardápio.'
      conteudo.appendChild(p)
      return
    }

    const c = data.cardapio

    if (c.descricao) {
      const p = document.createElement('p')
      p.className = 'cardapio-descricao'
      p.textContent = c.descricao
      conteudo.appendChild(p)
    }

    const itens = [
      ['Prato principal', c.prato_principal],
      ['Acompanhamento', c.acompanhamento],
      ['Bebida', c.bebida]
    ]
    for (const [rotulo, valor] of itens) {
      if (valor) conteudo.appendChild(item(rotulo, valor))
    }

    if (c.opcao_vegetariana) {
      conteudo.appendChild(item('Opção vegetariana', c.opcao_vegetariana, true))
    }

    if (conteudo.children.length === 0) {
      const p = document.createElement('p')
      p.className = 'refeicoes-vazio'
      p.textContent = 'O cardápio de hoje ainda não foi detalhado.'
      conteudo.appendChild(p)
    }
  }

  carregar()
}
