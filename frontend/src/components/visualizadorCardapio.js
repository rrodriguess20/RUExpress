/**
 * Visualizador completo do cardapio: seletor de periodo, alternancia grade/lista (lembrada no
 * localStorage), detalhe da refeicao em dialogo e, para a cozinha, atalho de edicao.
 * Usado por cardapio.html (aluno) e pela aba Cardapio da cozinha.
 */
import '../styles/visualizador-cardapio.css'
import { criarSeletorPeriodo } from './seletorPeriodo.js'
import { blocoCompleto, criarGrade, criarLista } from './gradeCardapio.js'
import { diaExtenso, hojeApi, semanaDe } from './datas.js'

const CHAVE_MODO = 'ruexpress.cardapio.modo'
const ICONE_GRADE = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/></svg>`
const ICONE_LISTA = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>`

function novo(tag, classe = '', texto = '') {
  const e = document.createElement(tag)
  if (classe) e.className = classe
  if (texto) e.textContent = texto
  return e
}

/** Preferencia salva; sem ela, grade no computador e lista em telas muito estreitas */
function modoSalvo() {
  let salvo = null
  try {
    salvo = localStorage.getItem(CHAVE_MODO)
  } catch { /* sem armazenamento: usa o padrao */ }
  if (salvo === 'grade' || salvo === 'lista') return salvo
  return window.innerWidth < 480 ? 'lista' : 'grade'
}

/**
 * @param {object} opcoes
 * @param {HTMLElement} opcoes.raiz Onde o visualizador e montado
 * @param {(caminho: string) => Promise<{ok: boolean, data: object}>} opcoes.buscar Chamada a API
 * @param {'aluno'|'cozinha'} opcoes.perfil
 * @param {(data: string, refeicao: object) => void} [opcoes.aoEditar] So para a cozinha
 * @param {(periodo: object) => void} [opcoes.aoPeriodo] Avisado a cada periodo carregado
 */
export function criarVisualizadorCardapio({ raiz, buscar, perfil, aoEditar, aoPeriodo }) {
  const cozinha = perfil === 'cozinha'
  let modo = modoSalvo()
  let dados = null
  let pedido = 0

  raiz.classList.add('visualizador-cardapio')
  const barra = novo('div', 'visualizador-barra')
  const seletor = novo('div')
  const alternancia = novo('div', 'modo-alternancia')
  alternancia.setAttribute('role', 'group')
  alternancia.setAttribute('aria-label', 'Modo de visualização')
  const botoesModo = {}
  for (const [id, nome, icone] of [['grade', 'Grade semanal', ICONE_GRADE], ['lista', 'Lista detalhada', ICONE_LISTA]]) {
    const b = novo('button', 'modo-botao')
    b.type = 'button'
    b.innerHTML = icone
    b.append(novo('span', '', nome))
    b.addEventListener('click', () => {
      modo = id
      try { localStorage.setItem(CHAVE_MODO, id) } catch { /* sem armazenamento: so nao lembra */ }
      marcarModo()
      desenhar()
    })
    botoesModo[id] = b
    alternancia.append(b)
  }
  barra.append(seletor, alternancia)

  const aviso = novo('p', 'visualizador-aviso')
  aviso.setAttribute('aria-live', 'polite')
  const conteudo = novo('div', 'visualizador-conteudo')
  const dialogo = novo('dialog', 'cardapio-dialogo')
  raiz.append(barra, aviso, conteudo, dialogo)

  function marcarModo() {
    for (const [id, b] of Object.entries(botoesModo)) b.setAttribute('aria-pressed', String(id === modo))
  }

  // ---------- Detalhe da refeicao ----------
  function abrirDetalhe(c, refeicao) {
    dialogo.innerHTML = ''
    const cabeca = novo('div', 'dialogo-cabeca')
    const titulos = novo('div')
    titulos.append(novo('h2', 'dialogo-titulo', refeicao.titulo_refeicao), novo('p', 'dialogo-data', diaExtenso(c.data)))
    const fechar = novo('button', 'dialogo-fechar', '×')
    fechar.type = 'button'
    fechar.setAttribute('aria-label', 'Fechar')
    fechar.addEventListener('click', () => dialogo.close())
    cabeca.append(titulos, fechar)

    const acoes = novo('div', 'dialogo-acoes')
    if (cozinha) {
      const editar = novo('button', 'primary-button', 'Editar este cardápio')
      editar.type = 'button'
      editar.addEventListener('click', () => { dialogo.close(); aoEditar?.(c.data, refeicao) })
      acoes.append(editar)
    } else if (c.data >= hojeApi()) {
      const reservar = novo('a', 'primary-button', 'Reservar este horário')
      reservar.href = `/agendamento.html?data=${encodeURIComponent(c.data)}&tipoRefeicao=${encodeURIComponent(c.tipo_refeicao)}`
      acoes.append(reservar)
    }
    dialogo.append(cabeca, ...blocoCompleto(c), acoes)
    dialogo.showModal()
  }
  dialogo.addEventListener('click', (evento) => { if (evento.target === dialogo) dialogo.close() })

  // ---------- Desenho ----------
  function desenhar() {
    // O CSS da pagina usa isto para alargar a area util quando a grade esta ativa
    document.body.dataset.modoCardapio = modo
    conteudo.innerHTML = ''
    if (!dados) return
    if (dados.refeicoesAtivas.length === 0) {
      conteudo.append(novo('p', 'refeicoes-vazio', 'Nenhuma refeição está sendo oferecida no momento.'))
      return
    }
    const comum = { dados, podeEditar: cozinha && Boolean(aoEditar), aoEditar }
    conteudo.append(modo === 'grade' ? criarGrade({ ...comum, aoAbrir: abrirDetalhe }) : criarLista(comum))
  }

  async function carregar() {
    const atual = ++pedido
    const { dataInicio, dataFim } = seletorPeriodo.obter()
    aviso.textContent = 'Carregando cardápio...'
    const { ok, data } = await buscar(`/aluno/cardapios?dataInicio=${dataInicio}&dataFim=${dataFim}`)
    if (atual !== pedido) return // chegou uma resposta mais nova
    if (!ok) {
      dados = null
      conteudo.innerHTML = ''
      aviso.textContent = data?.mensagem || 'Não foi possível carregar o cardápio.'
      return
    }
    aviso.textContent = ''
    dados = data
    aoPeriodo?.({ dataInicio, dataFim })
    desenhar()
  }

  const seletorPeriodo = criarSeletorPeriodo({
    raiz: seletor,
    inicial: semanaDe(hojeApi()),
    aoMudar: carregar
  })
  marcarModo()

  return {
    carregar,
    /** Mostra a semana de uma data */
    irParaSemana(data) {
      seletorPeriodo.definir(semanaDe(data))
      return carregar()
    }
  }
}
