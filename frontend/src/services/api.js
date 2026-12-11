/**
 * Cliente da API do RU Express e da sessao de login (guardada na sessionStorage da aba).
 */

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

const SESSION_KEY = 'ruSession'

/** Sessao atual: { token, usuario: { id, nome, email, tipo } } ou null */
export function getSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null')
  } catch {
    return null
  }
}

export function saveSession(session) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY)
}

/** Data de hoje no formato YYYY-MM-DD (fuso local) */
export function toApiDate(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-')
}

/** Chama a API. Devolve { ok, status, data }; nunca lanca erro por status HTTP. */
export async function api(path, { method = 'GET', body, token } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  let response
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    })
  } catch {
    return {
      ok: false,
      status: 0,
      data: { mensagem: 'Não foi possível conectar ao servidor. Verifique se o backend está rodando.' }
    }
  }

  const data = await response.json().catch(() => ({}))
  return { ok: response.ok, status: response.status, data }
}

/** Refeicoes (turnos) do dia, na ordem em que acontecem. `id` e o valor usado pela API. */
export const REFEICOES = [
  { id: 'MERENDA_MANHA', nome: 'Merenda da manhã' },
  { id: 'ALMOCO', nome: 'Almoço' },
  { id: 'MERENDA_TARDE', nome: 'Merenda da tarde' },
  { id: 'JANTAR', nome: 'Janta' }
]

/** Nome de exibicao de uma refeicao ('ALMOCO' -> 'Almoço') */
export function nomeRefeicao(id) {
  const refeicao = REFEICOES.find((r) => r.id === id)
  return refeicao ? refeicao.nome : id || ''
}
