import '../style.css'
import '../styles/painel.css'
import '../styles/reservas-cozinha.css'
import { api, clearSession, nomeRefeicao } from '../services/api.js'
import { exigirSessao, logout } from '../services/sessao.js'

const TAMANHO_PAGINA = 15

/** Rotulo e classe visual de cada status da reserva */
const STATUS = {
  CONFIRMADA: { texto: 'Confirmada', classe: 'confirmada' },
  UTILIZADA: { texto: 'Utilizada', classe: 'confirmada' },
  CANCELADA: { texto: 'Cancelada', classe: 'cancelada' },
  EXPIRADA: { texto: 'Expirada', classe: 'expirada' },
}

const el = (id) => document.querySelector(`#${id}`)

function formatarData(isoDate) {
  if (!isoDate) return ''
  const [ano, mes, dia] = isoDate.split('-')
  return `${dia}/${mes}/${ano}`
}

function hora(valor) {
  return valor ? valor.slice(0, 5) : ''
}

function celula(texto) {
  const td = document.createElement('td')
  td.textContent = texto
  return td
}

async function iniciar() {
  const sessao = await exigirSessao(['COZINHA'])
  if (!sessao) return

  const { token } = sessao
  let pagina = 1
  let totalPaginas = 1

  el('user-name').textContent = sessao.usuario.nome
  el('logout-button').addEventListener('click', logout)

  /** Monta a query string so com os filtros preenchidos */
  function parametros() {
    const p = new URLSearchParams({ pagina: String(pagina), limite: String(TAMANHO_PAGINA) })
    if (el('f-de').value) p.set('de', el('f-de').value)
    if (el('f-ate').value) p.set('ate', el('f-ate').value)
    if (el('f-status').value) p.set('status', el('f-status').value)
    if (el('f-refeicao').value) p.set('refeicao', el('f-refeicao').value)
    if (el('f-bloco').value) p.set('blocoId', el('f-bloco').value)
    if (el('f-aluno').value) p.set('usuarioId', el('f-aluno').value)
    return p.toString()
  }

  function mostrarErro(texto) {
    el('f-mensagem').textContent = texto
    el('f-mensagem').hidden = !texto
  }

  async function carregarBlocos() {
    const { ok, data } = await api('/cozinha/blocos-horario', { token })
    if (!ok) return
    const select = el('f-bloco')
    for (const b of data.blocos) {
      const opcao = document.createElement('option')
      opcao.value = String(b.id)
      opcao.textContent = `${nomeRefeicao(b.refeicao)} · ${b.titulo} · ${hora(b.horario_inicio)} – ${hora(b.horario_fim)}`
      select.appendChild(opcao)
    }
  }

  async function buscarAlunos() {
    const busca = el('f-busca-aluno').value.trim()
    const select = el('f-aluno')
    select.innerHTML = ''
    const padrao = document.createElement('option')
    padrao.value = ''
    padrao.textContent = 'Todos os alunos'
    select.appendChild(padrao)

    if (!busca) return
    const { ok, data } = await api(`/cozinha/usuarios?tipo=ALUNO&busca=${encodeURIComponent(busca)}&limite=20`, { token })
    if (!ok) return mostrarErro(data.mensagem || 'Não foi possível buscar alunos.')

    for (const aluno of data.usuarios) {
      const opcao = document.createElement('option')
      opcao.value = String(aluno.id)
      opcao.textContent = `${aluno.nome} · ${aluno.email}`
      select.appendChild(opcao)
    }
    select.value = data.usuarios.length ? String(data.usuarios[0].id) : ''
  }

  async function carregar() {
    mostrarErro('')
    const { ok, status, data } = await api(`/cozinha/reservas?${parametros()}`, { token })

    if (status === 401) {
      clearSession()
      window.location.replace('/index.html')
      return
    }
    if (!ok) {
      mostrarErro(data.mensagem || 'Não foi possível carregar as reservas.')
      return
    }

    const corpo = el('reservas-corpo')
    corpo.innerHTML = ''

    for (const r of data.itens) {
      const linha = document.createElement('tr')
      linha.appendChild(celula(formatarData(r.data_servico)))
      linha.appendChild(celula(r.aluno_nome))
      linha.appendChild(celula(r.vegetariana ? `${nomeRefeicao(r.refeicao)} · vegetariana` : nomeRefeicao(r.refeicao)))
      linha.appendChild(celula(`${r.bloco_titulo} · ${hora(r.horario_inicio)} – ${hora(r.horario_fim)}`))

      const tdStatus = document.createElement('td')
      const chip = document.createElement('span')
      const situacao = STATUS[r.status] || { texto: r.status, classe: 'expirada' }
      chip.className = `chip-status ${situacao.classe}`
      chip.textContent = situacao.texto
      tdStatus.appendChild(chip)
      linha.appendChild(tdStatus)

      linha.appendChild(celula(r.check_in ? 'Entrou' : '—'))
      linha.appendChild(celula(r.codigo_qr))
      corpo.appendChild(linha)
    }

    totalPaginas = data.totalPaginas || 1
    el('resumo').textContent = `${data.total} reserva(s) encontrada(s).`
    el('pag-info').textContent = `Página ${data.pagina} de ${totalPaginas}`
    el('pag-anterior').disabled = pagina <= 1
    el('pag-proxima').disabled = pagina >= totalPaginas
  }

  el('filtros').addEventListener('submit', (event) => {
    event.preventDefault()
    pagina = 1
    carregar()
  })

  el('f-limpar').addEventListener('click', () => {
    el('filtros').reset()
    el('f-aluno').innerHTML = '<option value="">Todos os alunos</option>'
    pagina = 1
    carregar()
  })

  el('f-buscar-aluno').addEventListener('click', buscarAlunos)
  el('f-busca-aluno').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      buscarAlunos()
    }
  })

  el('pag-anterior').addEventListener('click', () => {
    if (pagina > 1) {
      pagina -= 1
      carregar()
    }
  })
  el('pag-proxima').addEventListener('click', () => {
    if (pagina < totalPaginas) {
      pagina += 1
      carregar()
    }
  })

  await carregarBlocos()
  carregar()
}

iniciar()
