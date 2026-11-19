import './style.css'
import './styles/login.css'
import { api, saveSession } from './services/api.js'
import { destinoDoPerfil } from './services/sessao.js'
import './styles/cadastro.css'

const loginForm = document.querySelector('#login-form')
const passwordInput = document.querySelector('#password')
const togglePasswordButton = document.querySelector('#toggle-password')

const userInput =
  document.querySelector('#identifier') ||
  document.querySelector('#email') ||
  document.querySelector('#matricula') ||
  loginForm.querySelector('input[type="email"], input[type="text"]')

// Mostrar/ocultar senha
togglePasswordButton.addEventListener('click', () => {
  const isPasswordHidden = passwordInput.type === 'password'

  passwordInput.type = isPasswordHidden ? 'text' : 'password'

  togglePasswordButton.classList.toggle(
    'password-visible',
    isPasswordHidden
  )

  togglePasswordButton.setAttribute(
    'aria-label',
    isPasswordHidden ? 'Ocultar senha' : 'Mostrar senha'
  )
})

// Login
loginForm.addEventListener('submit', async (event) => {
  event.preventDefault()

  const senha = passwordInput.value
  const usuario = userInput?.value.trim()

  if (!usuario) {
    alert('Informe sua matrícula ou e-mail.')
    return
  }

  // A API identifica o login por e-mail + senha (RF012) e devolve o token Bearer
  const { ok, data } = await api('/auth/login', {
    method: 'POST',
    body: { email: usuario, senha }
  })

  if (!ok) {
    alert(data.mensagem || 'Não foi possível realizar o login.')
    return
  }

  saveSession({ token: data.token, usuario: data.usuario })

  // Alunos vão para a Home; cozinha vai para o painel da cozinha; portaria para o painel de validação
  // replace: o botao voltar do navegador nao volta para o login
  window.location.replace(destinoDoPerfil(data.usuario.tipo))
})