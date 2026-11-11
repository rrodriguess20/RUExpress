import { setupLogout } from '../utils/logout.js'
import '../style.css'
import '../styles/home.css'
import '../styles/refeicoes.css'
import '../styles/perfil.css'
import { api, getSession, clearSession } from '../services/api.js'

import '../styles/logout.css'
setupLogout()

const PERFIS = { ALUNO: 'Aluno', COZINHA: 'Cozinha', PORTARIA: 'Portaria' }

function mostrarPerfil({ token, usuario }) {
  const el = (id) => document.querySelector(`#${id}`)

  const preencher = (dados) => {
    el('perfil-nome').textContent = dados.nome
    el('perfil-email').textContent = dados.email
    el('perfil-tipo').textContent = PERFIS[dados.tipo] || dados.tipo
    el('perfil-criado').textContent = dados.criado_em
      ? new Date(dados.criado_em).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
      : '–'
    el('perfil-avatar').textContent = dados.nome
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((parte) => parte[0].toUpperCase())
      .join('')
  }

  // Mostra o que já está na sessão e atualiza com os dados do servidor
  preencher(usuario)

  api('/auth/me', { token }).then(({ ok, status, data }) => {
    if (status === 401) {
      clearSession()
      window.location.href = '/index.html'
      return
    }
    if (ok) preencher(data.usuario)
  })

  el('sair-botao').addEventListener('click', () => {
    if (!window.confirm('Deseja sair da sua conta?')) return
    clearSession()
    window.location.href = '/index.html'
  })
}

const sessao = getSession()

if (!sessao) {
  window.location.href = '/index.html'
} else {
  mostrarPerfil(sessao)
}