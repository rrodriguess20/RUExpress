
import { clearSession } from '../services/api.js'

// Logout compartilhado por todas as páginas do estudante.
export function setupLogout() {
  document.querySelectorAll('[data-logout]').forEach((button) => {
    button.addEventListener('click', () => {
      clearSession()
      window.location.replace('/index.html')
    })
  })
}
