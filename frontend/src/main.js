
import './style.css'
import './styles/login.css'

const loginForm = document.querySelector('#login-form')
const passwordInput = document.querySelector('#password')
const togglePasswordButton = document.querySelector('#toggle-password')

const userInput =
  document.querySelector('#identifier') ||
  document.querySelector('#email') ||
  document.querySelector('#matricula') ||
  loginForm.querySelector('input[type="email"], input[type="text"]')

const API_URL = 'http://localhost:3000/api'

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

  const email = userInput?.value.trim()
  const senha = passwordInput.value

  if (!email) {
    alert('Informe seu e-mail.')
    return
  }

  if (!senha) {
    alert('Informe sua senha.')
    return
  }

  try {
    const response = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email,
        senha
      })
    })

    const data = await response.json()

    if (!response.ok || data.status === 'ERRO') {
      alert(data.mensagem || 'Não foi possível realizar o login.')
      return
    }

    // Identifica o usuário atual no frontend
    sessionStorage.setItem('currentUser', data.usuario.email)
    sessionStorage.setItem('usuarioId', String(data.usuario.id))

    // Não armazenar a senha do usuário no sessionStorage.
    // As rotas administrativas da cozinha usam outra credencial.

    alert(data.mensagem || 'Login realizado com sucesso!')

    window.location.href = '/home.html'
  } catch (error) {
    console.error('Erro ao realizar login:', error)

    alert(
      'Não foi possível conectar ao servidor. Verifique se o backend está rodando.'
    )
  }
})

