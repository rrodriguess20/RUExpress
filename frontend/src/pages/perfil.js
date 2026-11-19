import '../style.css'
import '../styles/home.css'
import '../styles/refeicoes.css'
import '../styles/perfil.css'
import { exigirSessao, ligarBotoesSair, logout } from '../services/sessao.js'

const PERFIS = { ALUNO: 'Aluno', COZINHA: 'Cozinha', PORTARIA: 'Portaria' }

const el = (id) => document.querySelector(`#${id}`)

function mostrarPerfil(dados) {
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

async function iniciar() {
  // Valida a sessao com /auth/me; o usuario vem atualizado do servidor
  const sessao = await exigirSessao(['ALUNO'])
  if (!sessao) return

  mostrarPerfil(sessao.usuario)
  ligarBotoesSair()
  el('sair-botao').addEventListener('click', () => {
    if (window.confirm('Deseja sair da sua conta?')) logout()
  })
}

iniciar()
