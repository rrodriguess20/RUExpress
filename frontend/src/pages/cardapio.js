import '../style.css'
import '../styles/home.css'
import '../styles/refeicoes.css'
import { api, clearSession } from '../services/api.js'
import { exigirSessao, ligarBotoesSair } from '../services/sessao.js'
import { criarVisualizadorCardapio } from '../components/visualizadorCardapio.js'
import { formatarBR } from '../components/datas.js'

async function iniciar() {
  const sessao = await exigirSessao(['ALUNO'])
  if (!sessao) return

  ligarBotoesSair()

  const periodo = document.querySelector('#cardapio-data')
  const visualizador = criarVisualizadorCardapio({
    raiz: document.querySelector('#cardapio-visualizador'),
    perfil: 'aluno',
    buscar: async (caminho) => {
      const resposta = await api(caminho, { token: sessao.token })
      if (resposta.status === 401) {
        clearSession()
        window.location.replace('/index.html')
      }
      return resposta
    },
    aoPeriodo: ({ dataInicio, dataFim }) => {
      periodo.textContent = dataInicio === dataFim
        ? formatarBR(dataInicio)
        : `${formatarBR(dataInicio)} a ${formatarBR(dataFim)}`
    }
  })
  visualizador.carregar()
}

iniciar()
