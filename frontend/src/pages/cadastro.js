import '../style.css'
import '../styles/cadastro.css'
import { api } from '../services/api.js'

const form = document.querySelector('#cadastro-form')
const nome = document.querySelector('#cad-nome')
const email = document.querySelector('#cad-email')
const senha = document.querySelector('#cad-senha')
const confirma = document.querySelector('#cad-confirma')
const mensagem = document.querySelector('#cad-mensagem')
const botao = document.querySelector('#cad-enviar')

// Mesmas regras da API (src/application/UsuarioService.js)
const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/

function mostrar(tipo, texto) {
  // textContent: o texto digitado nunca e interpretado como HTML
  mensagem.textContent = texto
  mensagem.className = `cadastro-mensagem ${tipo}`
  mensagem.hidden = false
}

/** Devolve a primeira mensagem de erro encontrada, ou null se estiver tudo certo */
function validar() {
  const nomeLimpo = nome.value.trim()
  const emailLimpo = email.value.trim().toLowerCase()

  if (!nomeLimpo) return 'Informe seu nome.'
  if (/[<>]/.test(nomeLimpo)) return 'O nome não pode conter os caracteres < ou >.'
  if (!REGEX_EMAIL.test(emailLimpo)) return 'Informe um e-mail válido.'
  if (senha.value.trim() === '') return 'A senha não pode ser só espaços.'
  if (senha.value.length < 6) return 'A senha deve ter pelo menos 6 caracteres.'
  if (senha.value.length > 72) return 'A senha deve ter no máximo 72 caracteres.'
  if (senha.value !== confirma.value) return 'A confirmação não é igual à senha.'
  return null
}

form.addEventListener('submit', async (event) => {
  event.preventDefault()

  const erro = validar()
  if (erro) {
    mostrar('erro', erro)
    return
  }

  botao.disabled = true
  botao.textContent = 'Criando conta...'

  const { ok, status, data } = await api('/auth/registrar', {
    method: 'POST',
    body: {
      nome: nome.value.trim(),
      email: email.value.trim().toLowerCase(),
      senha: senha.value
    }
  })

  if (ok) {
    mostrar('sucesso', 'Conta criada com sucesso! Redirecionando para o login...')
    form.reset()
    setTimeout(() => window.location.replace('/index.html'), 1500)
    return
  }

  // 409: e-mail ja cadastrado; 400: dado invalido; 429: muitas tentativas
  if (status === 409) mostrar('erro', 'Já existe uma conta com este e-mail.')
  else if (status === 400 || status === 429) mostrar('erro', data.mensagem || 'Não foi possível criar a conta.')
  else mostrar('erro', data.mensagem || 'Não foi possível criar a conta. Tente novamente.')

  botao.disabled = false
  botao.textContent = 'Criar conta'
})
