import './style.css'
import './styles/login.css'

const passwordInput = document.querySelector('#password')
const togglePasswordButton = document.querySelector('#toggle-password')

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