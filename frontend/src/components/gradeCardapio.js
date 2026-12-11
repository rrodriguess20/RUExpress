/**
 * Renderizacao do cardapio: grade semanal (dias em colunas, refeicoes em linhas) e lista
 * detalhada por dia. Todo texto vem do servidor e entra via textContent.
 */
import { diaAbreviado, diaExtenso, formatarCurta, hojeApi, listaDias } from './datas.js'

// Descricoes montadas pelo servidor a partir dos outros campos: so repetiriam os itens
const DESCRICAO_AUTOMATICA = /^(Prato principal|Acompanhamento|Bebida|Opcao vegetariana):/

function novo(tag, classe = '', texto = '') {
  const e = document.createElement(tag)
  if (classe) e.className = classe
  if (texto) e.textContent = texto
  return e
}

/** Selo verde com o prato vegetariano */
export function seloVegetariano(c, curto = false) {
  const linha = novo('div', 'linha-vegetariana')
  linha.append(novo('span', 'tag-vegetariana', curto ? 'Opção Veg' : 'Opção vegetariana'))
  if (c.prato_vegetariano) linha.append(novo('strong', '', c.prato_vegetariano))
  return linha
}

/** Texto principal do cardapio: prato principal ou, na falta, a descricao */
export function pratoDe(c) {
  return c.prato_principal || c.descricao || ''
}

/** Todos os campos de um cardapio, para a lista e para o detalhe */
export function blocoCompleto(c) {
  const partes = []
  if (c.descricao && !DESCRICAO_AUTOMATICA.test(c.descricao) && c.descricao !== c.prato_principal) {
    partes.push(novo('p', 'cardapio-descricao', c.descricao))
  }
  for (const [rotulo, valor] of [
    ['Prato principal', c.prato_principal],
    ['Acompanhamento', c.acompanhamento],
    ['Bebida', c.bebida]
  ]) {
    if (!valor) continue
    const item = novo('div', rotulo === 'Prato principal' ? 'cardapio-item destaque' : 'cardapio-item')
    item.append(novo('span', '', rotulo), novo('strong', '', valor))
    partes.push(item)
  }
  if (c.tem_opcao_vegetariana) partes.push(seloVegetariano(c))
  return partes
}

function conteudoCelula(c) {
  const partes = [novo('strong', 'grade-prato', pratoDe(c))]
  if (c.acompanhamento) partes.push(novo('span', 'grade-detalhe', c.acompanhamento))
  if (c.bebida) partes.push(novo('span', 'grade-detalhe', c.bebida))
  if (c.tem_opcao_vegetariana) partes.push(seloVegetariano(c, true))
  return partes
}

/**
 * Grade semanal.
 * @param {{dados: object, podeEditar: boolean, aoAbrir: Function, aoEditar: Function}} opcoes
 */
export function criarGrade({ dados, podeEditar, aoAbrir, aoEditar }) {
  const dias = listaDias(dados.dataInicio, dados.dataFim)
  const hoje = hojeApi()
  const porChave = new Map(dados.cardapios.map((c) => [`${c.data}|${c.tipo_refeicao}`, c]))

  const rolagem = novo('div', 'grade-rolagem')
  rolagem.tabIndex = 0
  rolagem.setAttribute('role', 'region')
  rolagem.setAttribute('aria-label', 'Grade do cardápio, role para os lados para ver todos os dias')
  const tabela = novo('table', 'grade-cardapio')

  const cabecalho = novo('tr')
  const canto = novo('th', 'grade-canto', 'Refeição')
  canto.scope = 'col'
  cabecalho.append(canto)
  for (const data of dias) {
    const th = novo('th', data === hoje ? 'grade-dia hoje' : 'grade-dia')
    th.scope = 'col'
    th.append(novo('span', '', diaAbreviado(data)), novo('small', '', formatarCurta(data)))
    if (data === hoje) th.setAttribute('aria-current', 'date')
    cabecalho.append(th)
  }
  const topo = novo('thead')
  topo.append(cabecalho)
  tabela.append(topo)

  const corpo = novo('tbody')
  for (const refeicao of dados.refeicoesAtivas) {
    const linha = novo('tr')
    const titulo = novo('th', 'grade-refeicao', refeicao.titulo_refeicao)
    titulo.scope = 'row'
    linha.append(titulo)

    for (const data of dias) {
      const c = porChave.get(`${data}|${refeicao.tipo_refeicao}`)
      const celula = novo('td', data === hoje ? 'grade-celula hoje' : 'grade-celula')
      if (c) {
        const abrir = novo('button', 'grade-conteudo')
        abrir.type = 'button'
        abrir.setAttribute('aria-label', `${refeicao.titulo_refeicao}, ${diaExtenso(data)}: ${pratoDe(c)}. Ver detalhes`)
        abrir.append(...conteudoCelula(c))
        abrir.addEventListener('click', () => aoAbrir(c, refeicao))
        celula.append(abrir)
      } else {
        celula.append(novo('span', 'grade-vazio', 'Não divulgado'))
      }
      if (podeEditar) {
        const editar = novo('button', 'grade-editar', c ? 'Editar' : 'Cadastrar')
        editar.type = 'button'
        editar.setAttribute('aria-label', `${c ? 'Editar' : 'Cadastrar'} ${refeicao.titulo_refeicao} de ${diaExtenso(data)}`)
        editar.addEventListener('click', () => aoEditar(data, refeicao))
        celula.append(editar)
      }
      linha.append(celula)
    }
    corpo.append(linha)
  }
  tabela.append(corpo)
  rolagem.append(tabela)
  return rolagem
}

/** Lista detalhada: um bloco por data com cardapio, com as refeicoes em sequencia */
export function criarLista({ dados, podeEditar, aoEditar }) {
  const hoje = hojeApi()
  const raiz = novo('div', 'lista-cardapio')
  for (const data of listaDias(dados.dataInicio, dados.dataFim)) {
    const doDia = dados.refeicoesAtivas
      .map((r) => [r, dados.cardapios.find((c) => c.data === data && c.tipo_refeicao === r.tipo_refeicao)])
      .filter(([, c]) => c)
    if (doDia.length === 0) continue

    const secao = novo('section', data === hoje ? 'lista-dia hoje' : 'lista-dia')
    const titulo = novo('h2', 'lista-dia-titulo', diaExtenso(data))
    if (data === hoje) titulo.append(novo('span', 'lista-hoje', 'Hoje'))
    secao.append(titulo)
    for (const [refeicao, c] of doDia) {
      const cartao = novo('article', 'lista-refeicao')
      cartao.append(novo('h3', 'refeicao-titulo', refeicao.titulo_refeicao), ...blocoCompleto(c))
      if (podeEditar) {
        const editar = novo('button', 'grade-editar', 'Editar')
        editar.type = 'button'
        editar.addEventListener('click', () => aoEditar(data, refeicao))
        cartao.append(editar)
      }
      secao.append(cartao)
    }
    raiz.append(secao)
  }
  if (!raiz.children.length) raiz.append(novo('p', 'refeicoes-vazio', 'Nenhum cardápio divulgado neste período.'))
  return raiz
}
