import './style.css'
import './styles/login.css'

const loginForm = document.querySelector('#login-form')
const passwordInput = document.querySelector('#password')
const togglePasswordButton = document.querySelector('#toggle-password')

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

  const senha = passwordInput.value

  try {
    const response = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        senha
      })
    })

    const data = await response.json()

    if (!response.ok) {
      alert(data.mensagem || 'Não foi possível realizar o login.')
      return
    }

    alert(data.mensagem || 'Login realizado com sucesso!')

    // Necessário para as rotas protegidas atuais de cozinha/portaria
    sessionStorage.setItem('cozinhaSenha', senha)

    window.location.href = '/home.html'
  } catch (error) {
    console.error('Erro ao realizar login:', error)

    alert(
      'Não foi possível conectar ao servidor. Verifique se o backend está rodando.'
    )
  }
})