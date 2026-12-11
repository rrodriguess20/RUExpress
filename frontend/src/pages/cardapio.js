import '../style.css'
import '../styles/home.css'
import '../styles/refeicoes.css'
import { api, clearSession, toApiDate, nomeRefeicao } from '../services/api.js'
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

    // Uma secao por refeicao ativa do dia, na ordem em que acontecem
    for (const c of data.cardapios) conteudo.append(...secaoDaRefeicao(c))
  }

  function secaoDaRefeicao(c) {
    const titulo = document.createElement('h2')
    titulo.className = 'refeicao-titulo'
    titulo.textContent = nomeRefeicao(c.tipo_refeicao)
    const partes = [titulo]

    const itens = [
      ['Prato principal', c.prato_principal],
      ['Acompanhamento', c.acompanhamento],
      ['Bebida', c.bebida]
    ]
    // A descricao montada automaticamente so repetiria os itens abaixo
    if (c.descricao && !/^(Prato principal|Acompanhamento|Bebida|Opcao vegetariana):/.test(c.descricao)) {
      const p = document.createElement('p')
      p.className = 'cardapio-descricao'
      p.textContent = c.descricao
      partes.push(p)
    }
    for (const [rotulo, valor] of itens) {
      if (valor) partes.push(item(rotulo, valor))
    }

    if (c.tem_opcao_vegetariana) {
      const linha = document.createElement('div')
      linha.className = 'linha-vegetariana'
      const tag = document.createElement('span')
      tag.className = 'tag-vegetariana'
      tag.textContent = 'Opção vegetariana'
      const prato = document.createElement('strong')
      prato.textContent = c.prato_vegetariano
      linha.append(tag, prato)
      partes.push(linha)
    }
    return partes
  }

  carregar()
}
