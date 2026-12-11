/**
 * Aba "Cardapio" da cozinha: configuracao das refeicoes servidas e grade da semana
 * (segunda a sabado). A grade fica em memoria e so vai para o servidor no "Salvar".
 */
import '../styles/cardapio-semana.css'
import { REFEICOES, nomeRefeicao, toApiDate } from '../services/api.js'

const NOMES_DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const CAMPOS = [
  ['pratoPrincipal', 'Prato principal', 255],
  ['acompanhamento', 'Acompanhamento', 255],
  ['bebida', 'Bebida', 255],
  ['descricao', 'Descrição (opcional)', 1000]
]
// Descricoes montadas pelo servidor a partir dos outros campos: ficam em branco para serem refeitas
const DESCRICAO_AUTOMATICA = /^(Prato principal|Acompanhamento|Bebida|Opcao vegetariana):/

const dataLocal = (api) => {
  const [a, m, d] = api.split('-').map(Number)
  return new Date(a, m - 1, d)
}
const somarDias = (api, n) => {
  const d = dataLocal(api)
  d.setDate(d.getDate() + n)
  return toApiDate(d)
}
const segundaDe = (api) => {
  const dia = dataLocal(api).getDay()
  return somarDias(api, dia === 0 ? -6 : 1 - dia)
}
const curta = (api) => dataLocal(api).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

const vazia = () => ({ pratoPrincipal: '', acompanhamento: '', bebida: '', descricao: '', temVeg: false, pratoVeg: '', existe: false })
const preenchida = (r) => Boolean(r.pratoPrincipal || r.acompanhamento || r.bebida || r.descricao || r.temVeg)

/** Cardapio vindo da API -> valores dos campos da grade */
function daApi(c) {
  if (!c) return vazia()
  const temEstruturado = c.prato_principal || c.acompanhamento || c.bebida || c.prato_vegetariano
  return {
    pratoPrincipal: c.prato_principal || '',
    acompanhamento: c.acompanhamento || '',
    bebida: c.bebida || '',
    descricao: temEstruturado && DESCRICAO_AUTOMATICA.test(c.descricao) ? '' : c.descricao || '',
    temVeg: Boolean(c.tem_opcao_vegetariana),
    pratoVeg: c.prato_vegetariano || '',
    existe: true
  }
}

/** Cria um elemento com classe e texto */
function novo(tag, classe = '', texto = '') {
  const e = document.createElement(tag)
  if (classe) e.className = classe
  if (texto) e.textContent = texto
  return e
}

export function criarCardapioSemanal({ chamar, mensagem, ocultar, aoSalvar }) {
  const el = (id) => document.querySelector(`#${id}`)
  const aviso = () => el('semana-mensagem')

  let configuracao = null // { refeicoes, vegetarianoHabilitado }
  let semana = null // segunda-feira (YYYY-MM-DD) carregada
  let datas = []
  let diaAtivo = null
  let grade = new Map() // "data|tipo" -> valores
  let alterada = false

  const chave = (data, tipo) => `${data}|${tipo}`
  const ativas = () => (configuracao ? configuracao.refeicoes.filter((r) => r.ativo) : [])
  const registro = (data, tipo) => {
    const k = chave(data, tipo)
    if (!grade.has(k)) grade.set(k, vazia())
    return grade.get(k)
  }
  const podeDescartar = () => !alterada || window.confirm('Há alterações não salvas nesta semana. Descartar?')

  // ---------- Configuracao ----------
  function renderConfiguracao() {
    const lista = el('config-refeicoes-lista')
    lista.innerHTML = ''
    for (const r of configuracao.refeicoes) {
      const rotulo = novo('label', 'interruptor')
      const caixa = novo('input')
      caixa.type = 'checkbox'
      caixa.checked = r.ativo
      caixa.dataset.tipo = r.tipo_refeicao
      rotulo.append(caixa, novo('span', '', nomeRefeicao(r.tipo_refeicao)))
      lista.appendChild(rotulo)
    }
    el('config-vegetariano').checked = configuracao.vegetarianoHabilitado
  }

  el('config-refeicoes-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    const botao = el('config-refeicoes-salvar')
    botao.disabled = true
    const { ok, data } = await chamar('/cozinha/configuracoes/refeicoes', {
      method: 'PUT',
      body: {
        refeicoes: [...el('config-refeicoes-lista').querySelectorAll('input')]
          .map((i) => ({ tipoRefeicao: i.dataset.tipo, ativo: i.checked })),
        vegetarianoHabilitado: el('config-vegetariano').checked
      }
    })
    botao.disabled = false
    if (!ok) return mensagem(el('config-refeicoes-mensagem'), 'error', data.mensagem || 'Não foi possível salvar a configuração.')
    configuracao = data
    renderConfiguracao()
    renderDia() // mantem o que esta digitado e mostra as refeicoes que passaram a valer
    mensagem(el('config-refeicoes-mensagem'), 'success', 'Configuração salva.')
  })

  // ---------- Grade da semana ----------
  async function carregarSemana(base, diaDesejado) {
    ocultar(aviso())
    ocultar(el('config-refeicoes-mensagem'))
    const { ok, data } = await chamar(`/cozinha/cardapios/semana?dataInicio=${base}`)
    if (!ok) return mensagem(aviso(), 'error', data.mensagem || 'Não foi possível carregar a semana.')

    configuracao = data.configuracao
    semana = data.dataInicio
    datas = data.dias.map((d) => d.data)
    grade = new Map()
    for (const dia of data.dias) {
      for (const [tipo, cardapio] of Object.entries(dia.refeicoes)) grade.set(chave(dia.data, tipo), daApi(cardapio))
    }
    alterada = false
    diaAtivo = datas.includes(diaDesejado) ? diaDesejado : datas.includes(diaAtivo) ? diaAtivo : datas[0]
    el('semana-titulo').textContent = `Semana de ${curta(data.dataInicio)} a ${curta(data.dataFim)}`
    renderConfiguracao()
    renderDias()
    renderDia()
  }

  function renderDias() {
    const nav = el('semana-dias')
    nav.innerHTML = ''
    datas.forEach((data, i) => {
      const botao = novo('button', `semana-dia${data === diaAtivo ? ' selecionado' : ''}`)
      botao.type = 'button'
      botao.dataset.data = data
      const feitas = ativas().filter((r) => preenchida(registro(data, r.tipo_refeicao))).length
      botao.append(novo('strong', '', NOMES_DIAS[i]), novo('span', '', curta(data)), novo('small', '', `${feitas}/${ativas().length}`))
      botao.setAttribute('aria-pressed', String(data === diaAtivo))
      botao.addEventListener('click', () => {
        diaAtivo = data
        renderDias()
        renderDia()
      })
      nav.appendChild(botao)
    })
  }

  function marcarAlterada() {
    alterada = true
    ocultar(aviso())
    renderDias()
  }

  function campoTexto(rotulo, valor, maximo, aoMudar) {
    const label = novo('label', 'semana-campo', rotulo)
    const input = novo('input')
    input.type = 'text'
    input.maxLength = maximo
    input.value = valor
    input.addEventListener('input', () => {
      aoMudar(input.value)
      marcarAlterada()
    })
    label.appendChild(input)
    return label
  }

  function cartaoRefeicao(config) {
    const r = registro(diaAtivo, config.tipo_refeicao)
    const cartao = novo('fieldset', 'semana-refeicao')
    cartao.dataset.tipo = config.tipo_refeicao
    cartao.appendChild(novo('legend', '', nomeRefeicao(config.tipo_refeicao)))
    for (const [campo, rotulo, maximo] of CAMPOS) {
      const label = campoTexto(rotulo, r[campo], maximo, (v) => { r[campo] = v })
      label.dataset.campo = campo
      cartao.appendChild(label)
    }

    if (config.aceita_vegetariano) {
      const marca = novo('label', 'interruptor')
      const caixa = novo('input', 'semana-veg-caixa')
      caixa.type = 'checkbox'
      caixa.checked = r.temVeg
      marca.append(caixa, novo('span', '', 'Tem opção vegetariana'))
      const prato = campoTexto('Prato vegetariano', r.pratoVeg, 255, (v) => { r.pratoVeg = v })
      prato.dataset.campo = 'pratoVeg'
      prato.hidden = !r.temVeg
      caixa.addEventListener('change', () => {
        r.temVeg = caixa.checked
        prato.hidden = !caixa.checked
        marcarAlterada()
      })
      cartao.append(marca, prato)
    }
    return cartao
  }

  function renderDia() {
    const area = el('semana-refeicoes')
    area.innerHTML = ''
    renderDias()
    for (const config of ativas()) area.appendChild(cartaoRefeicao(config))
  }

  // ---------- Atalhos de preenchimento ----------
  el('semana-replicar').addEventListener('click', () => {
    const tipos = ativas().map((r) => r.tipo_refeicao).filter((t) => preenchida(registro(diaAtivo, t)))
    if (tipos.length === 0) return mensagem(aviso(), 'error', 'Preencha este dia antes de copiar.')
    const destinos = datas.filter((d) => d !== diaAtivo)
    const sobrescreve = destinos.some((d) => tipos.some((t) => preenchida(registro(d, t))))
    if (sobrescreve && !window.confirm('Alguns dias já têm cardápio. Substituir pelo deste dia?')) return
    for (const d of destinos) {
      for (const t of tipos) grade.set(chave(d, t), { ...registro(diaAtivo, t), existe: registro(d, t).existe })
    }
    marcarAlterada()
    mensagem(aviso(), 'success', 'Dia copiado para os demais. Salve para confirmar.')
  })

  el('semana-copiar-anterior').addEventListener('click', async () => {
    const { ok, data } = await chamar(`/cozinha/cardapios/semana?dataInicio=${somarDias(semana, -7)}`)
    if (!ok) return mensagem(aviso(), 'error', data.mensagem || 'Não foi possível ler a semana anterior.')
    let copiadas = 0
    data.dias.forEach((dia, i) => {
      for (const [tipo, cardapio] of Object.entries(dia.refeicoes)) {
        const atual = registro(datas[i], tipo)
        // So preenche o que esta em branco: nada do que ja foi digitado e perdido
        if (!cardapio || preenchida(atual)) continue
        grade.set(chave(datas[i], tipo), { ...daApi(cardapio), existe: atual.existe })
        copiadas += 1
      }
    })
    if (copiadas === 0) return mensagem(aviso(), 'error', 'Não há o que copiar: a semana anterior está vazia ou esta já está preenchida.')
    marcarAlterada()
    renderDia()
    mensagem(aviso(), 'success', `${copiadas} refeição(ões) copiada(s) da semana anterior. Salve para confirmar.`)
  })

  // ---------- Navegacao entre semanas ----------
  const irPara = (base) => { if (podeDescartar()) carregarSemana(base) }
  el('semana-anterior').addEventListener('click', () => irPara(somarDias(semana, -7)))
  el('semana-proxima').addEventListener('click', () => irPara(somarDias(semana, 7)))
  el('semana-atual').addEventListener('click', () => irPara(toApiDate(new Date())))

  // ---------- Salvar ----------
  el('semana-salvar').addEventListener('click', async () => {
    const itens = []
    let emBranco = 0
    for (const data of datas) {
      for (const config of ativas()) {
        const r = registro(data, config.tipo_refeicao)
        if (!preenchida(r)) {
          if (r.existe) emBranco += 1
          continue
        }
        const item = {
          data,
          tipoRefeicao: config.tipo_refeicao,
          descricao: r.descricao.trim(),
          pratoPrincipal: r.pratoPrincipal.trim() || null,
          acompanhamento: r.acompanhamento.trim() || null,
          bebida: r.bebida.trim() || null
        }
        if (config.aceita_vegetariano) {
          item.temOpcaoVegetariana = r.temVeg
          item.pratoVegetariano = r.temVeg ? r.pratoVeg.trim() || null : null
        }
        itens.push(item)
      }
    }
    if (itens.length === 0) return mensagem(aviso(), 'error', 'Preencha ao menos uma refeição.')

    const botao = el('semana-salvar')
    botao.disabled = true
    botao.textContent = 'Salvando...'
    const { ok, data } = await chamar('/cozinha/cardapios/semana', { method: 'POST', body: { itens } })
    botao.disabled = false
    botao.textContent = 'Salvar cardápio da semana'
    if (!ok) return mensagem(aviso(), 'error', data.mensagem || 'Não foi possível salvar a semana.')

    await carregarSemana(semana, diaAtivo)
    aoSalvar?.()
    const mantidas = emBranco ? ` ${emBranco} refeição(ões) em branco continuam como estavam (use "Zerar dia" para apagar).` : ''
    mensagem(aviso(), 'success', `Semana salva: ${data.criados} criado(s), ${data.atualizados} atualizado(s).${mantidas}`)
  })

  window.addEventListener('beforeunload', (event) => {
    if (alterada) event.preventDefault()
  })

  return {
    /** Abre a semana do dia escolhido no topo; com alteracoes pendentes, nao recarrega por cima */
    carregar(dia) {
      const base = dia || toApiDate(new Date())
      if (alterada && segundaDe(base) === semana) return
      if (alterada && !podeDescartar()) return
      carregarSemana(base, base)
    }
  }
}
