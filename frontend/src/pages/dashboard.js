import '../style.css'
import '../styles/painel.css'
import '../styles/cozinha.css'
import '../styles/dashboard.css'
import { api, clearSession, toApiDate } from '../services/api.js'
import { exigirSessao, logout } from '../services/sessao.js'

// Com o período incluindo hoje, os números mudam a cada check-in: recarrega em segundo plano
const ATUALIZACAO_MS = 30000
const SVG_NS = 'http://www.w3.org/2000/svg'

const CORES = {
  reservas: '#465a2c',
  atendidos: '#7b8f3a',
  pendentes: '#e19823',
  faltas: '#b3261e',
  canceladas: '#9a9d94',
  grade: '#e4e5df'
}

const numero = (n) => Number(n || 0).toLocaleString('pt-BR')
const pct = (n) => `${Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`

/** 'YYYY-MM-DD' -> Date local (sem deslocamento de fuso) */
function paraData(apiDate) {
  const [a, m, d] = apiDate.split('-').map(Number)
  return new Date(a, m - 1, d)
}

const diaCurto = (apiDate) => paraData(apiDate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
const diaLongo = (apiDate) => paraData(apiDate).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })

function svg(tag, atributos = {}, filhos = []) {
  const no = document.createElementNS(SVG_NS, tag)
  for (const [k, v] of Object.entries(atributos)) no.setAttribute(k, v)
  for (const f of filhos) no.append(f)
  return no
}

function svgTexto(x, y, texto, atributos = {}) {
  const t = svg('text', { x, y, ...atributos })
  t.textContent = texto
  return t
}

function svgTitulo(texto) {
  const t = svg('title')
  t.textContent = texto
  return t
}

/** Valor "redondo" para o topo do eixo Y (5 divisões de passo 1, 2 ou 5 x 10^n) */
function topoEixo(max) {
  if (max <= 5) return 5
  const passoMinimo = max / 5
  const potencia = 10 ** Math.floor(Math.log10(passoMinimo))
  const passo = [1, 2, 5, 10].map((p) => p * potencia).find((p) => p >= passoMinimo)
  return passo * 5
}

// ---------- Gráfico 1: evolução diária (linhas em SVG) ----------
function desenharGraficoDiario(container, serie) {
  container.replaceChildren()
  if (serie.length === 0) {
    container.append(Object.assign(document.createElement('p'), { className: 'help-text', textContent: 'Sem dias com cardápio no período.' }))
    return
  }

  const series = [
    { campo: 'reservas', rotulo: 'Reservas', cor: CORES.reservas },
    { campo: 'atendidos', rotulo: 'Atendidas', cor: CORES.atendidos },
    { campo: 'desperdicioEstimado', rotulo: 'Desperdício estimado', cor: CORES.faltas, tracejado: true }
  ]

  // Desenha na largura real do cartão, para o texto dos eixos não encolher no celular
  const L = Math.max(300, Math.round(container.clientWidth) || 720)
  const A = L < 500 ? 220 : 280
  const m = { topo: 16, dir: 16, base: 36, esq: 40 }
  const larguraUtil = L - m.esq - m.dir
  const alturaUtil = A - m.topo - m.base
  const maximo = topoEixo(Math.max(1, ...serie.flatMap((d) => series.map((s) => d[s.campo]))))
  const x = (i) => m.esq + (serie.length === 1 ? larguraUtil / 2 : (i / (serie.length - 1)) * larguraUtil)
  const y = (v) => m.topo + alturaUtil - (v / maximo) * alturaUtil

  const grafico = svg('svg', { viewBox: `0 0 ${L} ${A}`, role: 'img', 'aria-label': 'Gráfico da evolução diária de reservas, refeições atendidas e desperdício estimado' })

  // Grade e eixo Y
  for (let i = 0; i <= 5; i++) {
    const valor = (maximo / 5) * i
    grafico.append(
      svg('line', { x1: m.esq, x2: L - m.dir, y1: y(valor), y2: y(valor), stroke: CORES.grade }),
      svgTexto(m.esq - 8, y(valor) + 4, numero(valor), { 'text-anchor': 'end', class: 'eixo' })
    )
  }

  // Eixo X: um rótulo a cada ~70px
  const salto = Math.max(1, Math.ceil(serie.length / Math.max(2, Math.floor(larguraUtil / 70))))
  serie.forEach((d, i) => {
    if (i % salto === 0 || i === serie.length - 1) {
      grafico.append(svgTexto(x(i), A - 12, diaCurto(d.data), { 'text-anchor': 'middle', class: 'eixo' }))
    }
  })

  // Linhas e pontos (o <title> do ponto vira dica ao passar o mouse)
  for (const s of series) {
    const pontos = serie.map((d, i) => `${x(i)},${y(d[s.campo])}`).join(' ')
    if (serie.length > 1) {
      grafico.append(svg('polyline', {
        points: pontos, fill: 'none', stroke: s.cor, 'stroke-width': 2.5,
        'stroke-linejoin': 'round', ...(s.tracejado && { 'stroke-dasharray': '6 4' })
      }))
    }
    serie.forEach((d, i) => {
      grafico.append(svg('circle', { cx: x(i), cy: y(d[s.campo]), r: serie.length > 20 ? 3 : 4.5, fill: s.cor }, [
        svgTitulo(`${diaCurto(d.data)} – ${s.rotulo}: ${numero(d[s.campo])}`)
      ]))
    })
  }

  const legenda = document.createElement('div')
  legenda.className = 'legenda'
  for (const s of series) {
    const item = document.createElement('span')
    const cor = document.createElement('i')
    cor.style.background = s.cor
    if (s.tracejado) cor.className = 'tracejado'
    item.append(cor, s.rotulo)
    legenda.append(item)
  }

  container.append(legenda, grafico)
}

// ---------- Gráfico 2: ocupação por bloco (barras empilhadas em HTML) ----------
function desenharGraficoBlocos(container, blocos) {
  container.replaceChildren()
  if (blocos.length === 0) {
    container.append(Object.assign(document.createElement('p'), { className: 'help-text', textContent: 'Nenhum bloco de horário cadastrado.' }))
    return
  }

  for (const b of blocos) {
    const linha = document.createElement('div')
    linha.className = 'bloco-linha'

    const topo = document.createElement('div')
    topo.className = 'bloco-linha-topo'
    const nome = document.createElement('strong')
    nome.textContent = `${b.horarioInicio}–${b.horarioFim}`
    const titulo = document.createElement('span')
    titulo.textContent = b.ativo ? b.titulo : `${b.titulo} (desativado)`
    const resumo = document.createElement('span')
    resumo.className = 'bloco-linha-resumo'
    resumo.textContent = `${numero(b.reservas)}/${numero(b.capacidadeTotal)} · ocupação ${pct(b.ocupacaoPct)} · comparecimento ${pct(b.comparecimentoPct)}`
    topo.append(nome, titulo, resumo)

    // Base da barra: a capacidade do período (ou as reservas, se passaram da capacidade)
    const base = Math.max(b.capacidadeTotal, b.reservas, 1)
    const barra = document.createElement('div')
    barra.className = 'barra-empilhada'
    barra.setAttribute('role', 'img')
    barra.setAttribute('aria-label', `${b.titulo}: ${b.atendidos} atendidos, ${b.faltas} faltas, ${b.pendentes} pendentes, capacidade ${b.capacidadeTotal}`)
    for (const [campo, classe, rotulo] of [['atendidos', 'cor-atendido', 'Atendidos'], ['faltas', 'cor-falta', 'Faltas'], ['pendentes', 'cor-pendente', 'Pendentes']]) {
      if (!b[campo]) continue
      const seg = document.createElement('span')
      seg.className = classe
      seg.style.width = `${(b[campo] / base) * 100}%`
      seg.title = `${rotulo}: ${numero(b[campo])}`
      barra.append(seg)
    }

    linha.append(topo, barra)
    container.append(linha)
  }
}

// ---------- Gráfico 3: distribuição (rosca em SVG) ----------
function desenharDistribuicao(container, totais) {
  container.replaceChildren()
  const fatias = [
    { rotulo: 'Atendidos', valor: totais.atendidos, cor: CORES.atendidos },
    { rotulo: 'Faltas', valor: totais.faltas, cor: CORES.faltas },
    { rotulo: 'Pendentes', valor: totais.pendentes, cor: CORES.pendentes },
    { rotulo: 'Canceladas', valor: totais.canceladas, cor: CORES.canceladas }
  ]
  const total = fatias.reduce((t, f) => t + f.valor, 0)

  const R = 70, ESPESSURA = 26, C = 2 * Math.PI * R
  const rosca = svg('svg', { viewBox: '0 0 200 200', role: 'img', 'aria-label': 'Distribuição percentual das reservas do período' })
  rosca.append(svg('circle', { cx: 100, cy: 100, r: R, fill: 'none', stroke: CORES.grade, 'stroke-width': ESPESSURA }))

  let acumulado = 0
  for (const f of fatias) {
    if (!f.valor) continue
    const comprimento = (f.valor / total) * C
    rosca.append(svg('circle', {
      cx: 100, cy: 100, r: R, fill: 'none', stroke: f.cor, 'stroke-width': ESPESSURA,
      'stroke-dasharray': `${comprimento} ${C - comprimento}`,
      'stroke-dashoffset': -acumulado,
      transform: 'rotate(-90 100 100)'
    }, [svgTitulo(`${f.rotulo}: ${numero(f.valor)} (${pct((f.valor / total) * 100)})`)]))
    acumulado += comprimento
  }
  rosca.append(
    svgTexto(100, 98, numero(total), { 'text-anchor': 'middle', class: 'rosca-total' }),
    svgTexto(100, 118, 'reservas', { 'text-anchor': 'middle', class: 'rosca-rotulo' })
  )

  const lista = document.createElement('ul')
  lista.className = 'distribuicao-lista'
  for (const f of fatias) {
    const item = document.createElement('li')
    const cor = document.createElement('i')
    cor.style.background = f.cor
    const nome = document.createElement('span')
    nome.textContent = f.rotulo
    const valor = document.createElement('strong')
    valor.textContent = `${numero(f.valor)} · ${pct(total ? (f.valor / total) * 100 : 0)}`
    item.append(cor, nome, valor)
    lista.append(item)
  }

  container.append(rosca, lista)
}

// ---------- Página ----------
function iniciarDashboard({ token, usuario }) {
  const el = (id) => document.querySelector(`#${id}`)
  const inicio = el('data-inicio')
  const fim = el('data-fim')
  const botoesRapidos = document.querySelectorAll('.filtro-rapido')
  const mensagem = el('dashboard-mensagem')
  const carregando = el('dashboard-carregando')
  const vazio = el('dashboard-vazio')
  const conteudo = el('dashboard-conteudo')

  let temporizador = null
  let requisicaoAtual = 0

  el('user-name').textContent = usuario.nome
  el('logout-button').addEventListener('click', logout)

  function definirPeriodoRapido(dias) {
    const hoje = new Date()
    const comeco = new Date(hoje)
    comeco.setDate(hoje.getDate() - (dias - 1))
    inicio.value = toApiDate(comeco)
    fim.value = toApiDate(hoje)
    botoesRapidos.forEach((b) => b.classList.toggle('active', Number(b.dataset.dias) === dias))
  }

  function mostrarErro(texto) {
    mensagem.textContent = texto
    mensagem.className = 'message error'
  }

  function preencherKpis(d) {
    const t = d.totais
    const desp = d.desperdicioEstimado

    el('kpi-atendidos').textContent = numero(t.atendidos)
    el('kpi-atendidos-detalhe').textContent = `${numero(t.encaixes)} por encaixe · ${numero(t.pendentes)} ainda pendentes`

    el('kpi-comparecimento').textContent = pct(t.taxaComparecimentoPct)
    el('kpi-comparecimento-detalhe').textContent =
      `${numero(t.reservas)} reservas ativas · ${numero(t.atendidos)} confirmadas na entrada · ${numero(t.canceladas)} canceladas`

    el('kpi-faltas').textContent = numero(t.faltas)
    el('kpi-faltas-detalhe').textContent = `${numero(t.faltasCobertasPorEncaixe)} cobertas por encaixe`

    el('kpi-desperdicio').textContent = `${numero(desp.refeicoes)} refeições`
    el('kpi-desperdicio-detalhe').textContent =
      `${pct(desp.percentual)} das reservas · ≈ ${desp.pesoKg.toLocaleString('pt-BR')} kg`

    const alerta = el('kpi-desperdicio-alerta')
    el('kpi-desperdicio-card').classList.toggle('critico', desp.critico)
    alerta.hidden = !desp.critico
    alerta.textContent = desp.critico ? `Acima do limite de ${pct(desp.limiteCriticoPct)}` : ''

    el('nota-desperdicio').textContent =
      `Desperdício estimado = faltas não compensadas por encaixe × ${desp.pesoMedioRefeicaoG} g por refeição. ` +
      'É uma estimativa: o sistema não registra a pesagem real das sobras. ' +
      `Falta = reserva expirada (o bloco terminou sem entrada registrada). Atualizado às ${new Date(d.geradoEm).toLocaleTimeString('pt-BR')}.`
  }

  /** Carrega o dashboard. `silencioso` = atualização automática (sem tela de carregamento). */
  async function carregar({ silencioso = false } = {}) {
    clearTimeout(temporizador)
    if (!inicio.value || !fim.value) return
    if (inicio.value > fim.value) {
      mostrarErro('A data inicial deve ser anterior ou igual à data final.')
      return
    }

    const minhaRequisicao = ++requisicaoAtual
    if (!silencioso) {
      carregando.hidden = false
      conteudo.hidden = true
      vazio.hidden = true
      mensagem.className = 'message hidden'
    }

    const { ok, status, data } = await api(
      `/cozinha/dashboard?dataInicio=${inicio.value}&dataFim=${fim.value}`,
      { token }
    )
    if (minhaRequisicao !== requisicaoAtual) return // chegou uma resposta mais nova
    carregando.hidden = true

    if (status === 401) {
      clearSession()
      window.location.replace('/index.html')
      return
    }
    if (!ok) {
      if (!silencioso) {
        conteudo.hidden = true
        el('periodo-texto').textContent = ''
      }
      mostrarErro(data.mensagem || 'Não foi possível carregar os indicadores.')
    } else {
      mensagem.className = 'message hidden'
      const semRegistros = data.serieDiaria.length === 0 && data.totais.reservas === 0 && data.totais.canceladas === 0
      el('periodo-texto').textContent = data.periodo.dataInicio === data.periodo.dataFim
        ? `Período: ${diaLongo(data.periodo.dataInicio)}`
        : `Período: ${diaLongo(data.periodo.dataInicio)} a ${diaLongo(data.periodo.dataFim)} · ${data.periodo.diasComCardapio} dia(s) com cardápio`

      vazio.hidden = !semRegistros
      conteudo.hidden = semRegistros
      if (!semRegistros) {
        preencherKpis(data)
        desenharGraficoDiario(el('grafico-diario'), data.serieDiaria)
        desenharGraficoBlocos(el('grafico-blocos'), data.porBloco)
        desenharDistribuicao(el('grafico-distribuicao'), data.totais)
      }
    }

    // Se o período inclui hoje, novos check-ins mudam os números
    const hoje = toApiDate(new Date())
    if (inicio.value <= hoje && hoje <= fim.value) {
      temporizador = setTimeout(() => carregar({ silencioso: true }), ATUALIZACAO_MS)
    }
  }

  botoesRapidos.forEach((botao) => botao.addEventListener('click', () => {
    definirPeriodoRapido(Number(botao.dataset.dias))
    carregar()
  }))

  el('filtro-form').addEventListener('submit', (evento) => {
    evento.preventDefault()
    botoesRapidos.forEach((b) => b.classList.remove('active'))
    carregar()
  })

  definirPeriodoRapido(1)
  carregar()
}

// Inicialização: só a cozinha (papel administrativo) acessa o dashboard
async function iniciar() {
  const sessao = await exigirSessao(['COZINHA'])
  if (!sessao) return
  iniciarDashboard(sessao)
}

iniciar()
