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
  for (const [rotulo, valor] of [['Acomp.:', c.acompanhamento], ['Bebida:', c.bebida]]) {
    if (!valor) continue
    const linha = novo('span', 'grade-linha')
    linha.append(novo('span', 'grade-rotulo', `${rotulo} `), document.createTextNode(valor))
    partes.push(linha)
  }
  if (c.tem_opcao_vegetariana) {
    const veg = novo('span', 'grade-veg')
    veg.append(novo('span', 'tag-vegetariana', 'Opção Veg'))
    if (c.prato_vegetariano) veg.append(novo('strong', 'grade-veg-prato', c.prato_vegetariano))
    partes.push(veg)
  }
  return partes
}

/** Acima de 6 dias a grade rola para os lados e cada dia ganha mais folga (ver o CSS) */
const DIAS_SEM_ROLAGEM = 6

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
  // Primeira coluna fixa; os dias dividem o resto em partes iguais (table-layout: fixed)
  tabela.style.setProperty('--dias', String(dias.length))
  if (dias.length > DIAS_SEM_ROLAGEM) tabela.dataset.longo = 'sim'
  const colunas = novo('colgroup')
  const colRefeicao = novo('col', 'grade-col-refeicao')
  colunas.append(colRefeicao, ...dias.map(() => novo('col', 'grade-col-dia')))
  tabela.append(colunas)

  const cabecalho = novo('tr')
  const canto = novo('th', 'grade-canto', 'Refeição')
  canto.scope = 'col'
  cabecalho.append(canto)
  for (const data of dias) {
    const th = novo('th', data === hoje ? 'grade-dia hoje' : 'grade-dia')
    th.scope = 'col'
    th.append(novo('span', 'grade-dia-nome', diaAbreviado(data)), novo('small', '', formatarCurta(data)))
    if (data === hoje) {
      th.append(novo('em', 'grade-hoje-selo', 'Hoje'))
      th.setAttribute('aria-current', 'date')
    }
    cabecalho.append(th)
  }
  const topo = novo('thead')
  topo.append(cabecalho)
  tabela.append(topo)

  const corpo = novo('tbody')
  for (const refeicao of dados.refeicoesAtivas) {
    const linha = novo('tr')
    const titulo = novo('th', 'grade-refeicao')
    titulo.scope = 'row'
    titulo.append(novo('strong', '', refeicao.titulo_refeicao))
    if (refeicao.horario_inicio) {
      titulo.append(novo('small', '', `${refeicao.horario_inicio} – ${refeicao.horario_fim}`))
    }
    linha.append(titulo)

    for (const data of dias) {
      const c = porChave.get(`${data}|${refeicao.tipo_refeicao}`)
      const celula = novo('td', data === hoje ? 'grade-celula hoje' : 'grade-celula')
      if (c) {
        celula.classList.add('clicavel')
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
        const acoes = novo('div', 'grade-acoes')
        const editar = novo('button', 'grade-editar', c ? 'Editar' : 'Cadastrar')
        editar.type = 'button'
        editar.setAttribute('aria-label', `${c ? 'Editar' : 'Cadastrar'} ${refeicao.titulo_refeicao} de ${diaExtenso(data)}`)
        editar.addEventListener('click', () => aoEditar(data, refeicao))
        acoes.append(editar)
        celula.append(acoes)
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
