/**
 * Sessao compartilhada entre as telas: valida o login com o servidor, redireciona
 * por perfil e faz o logout (revoga o token na API e limpa a sessao da aba).
 */
import { api, getSession, saveSession, clearSession } from './api.js'

export { getSession, saveSession, clearSession }

/** Pagina inicial de cada perfil */
export function destinoDoPerfil(tipo) {
  const destinos = { ALUNO: '/home.html', COZINHA: '/cozinha.html', PORTARIA: '/painel.html' }
  return destinos[tipo] || '/index.html'
}

/** Vai para outra pagina substituindo o historico (o botao voltar nao volta para a tela anterior) */
function irPara(caminho) {
  window.location.replace(caminho)
}

/**
 * Valida a sessao com GET /auth/me.
 * - Sem sessao ou token recusado (401): limpa a sessao e vai para o login.
 * - Perfil que nao pode usar a pagina: vai para a tela do perfil.
 * - Sem conexao com a API: usa a sessao guardada, para a tela continuar aberta.
 * Devolve { token, usuario } ou null quando a pagina nao deve continuar.
 */
export async function exigirSessao(tiposPermitidos) {
  const sessao = getSession()
  if (!sessao?.token) {
    irPara('/index.html')
    return null
  }

  const { ok, status, data } = await api('/auth/me', { token: sessao.token })

  if (status === 401) {
    clearSession()
    irPara('/index.html')
    return null
  }

  const usuario = ok ? data.usuario : sessao.usuario
  const atualizada = { token: sessao.token, usuario }
  saveSession(atualizada)

  if (tiposPermitidos && !tiposPermitidos.includes(usuario.tipo)) {
    irPara(destinoDoPerfil(usuario.tipo))
    return null
  }
  return atualizada
}

/**
 * Encerra a sessao: chama POST /auth/logout antes de limpar a sessao.
 * Se a chamada falhar (sem rede, token ja expirado), limpa a sessao mesmo assim.
 */
export async function logout() {
  const sessao = getSession()
  if (sessao?.token) {
    try {
      await api('/auth/logout', { method: 'POST', token: sessao.token })
    } catch {
      // ignora: a sessao local e limpa de qualquer forma
    }
  }
  clearSession()
  irPara('/index.html')
}

/** Liga todos os elementos com o atributo data-logout ao logout compartilhado */
export function ligarBotoesSair() {
  document.querySelectorAll('[data-logout]').forEach((elemento) => {
    elemento.addEventListener('click', (event) => {
      event.preventDefault()
      logout()
    })
  })
}
