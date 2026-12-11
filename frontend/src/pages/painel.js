import '../style.css'
import '../styles/painel.css'
import '../styles/passe.css'
import jsQR from 'jsqr'
import { api, clearSession, nomeRefeicao } from '../services/api.js'
import { exigirSessao, logout } from '../services/sessao.js'

const PERFIS = { COZINHA: 'Cozinha', PORTARIA: 'Portaria' }

const MULTIPLICADORES = { 1: 'minutos', 60: 'horas', 1440: 'dias' }

function iniciarPainel(sessao) {
  const { token, usuario } = sessao

  const el = (id) => document.querySelector(`#${id}`)
  const video = el('camera-video')
  const canvas = el('camera-canvas')
  const cameraStatus = el('camera-status')
  const cameraStart = el('camera-start')
  const cameraStop = el('camera-stop')
  const resultado = el('resultado')
  const resultadoTitulo = el('resultado-titulo')
  const resultadoMensagem = el('resultado-mensagem')
  const resultadoDetalhes = el('resultado-detalhes')
  const resultadoQr = el('resultado-qr')
  const confirmarEntrada = el('confirmar-entrada')

  el('user-name').textContent = usuario.nome
  el('user-role').textContent = PERFIS[usuario.tipo] || usuario.tipo
  el('link-cozinha').hidden = usuario.tipo !== 'COZINHA'

  // Sessão expirada ou inválida: volta para o login
  function tratarNaoAutorizado(status) {
    if (status === 401) {
      clearSession()
      window.location.replace('/index.html')
      return true
    }
    return false
  }

  el('logout-button').addEventListener('click', logout)

  // ---------- Abas: câmera x digitação ----------
  const tabs = {
    camera: { tab: el('tab-camera'), panel: el('panel-camera') },
    manual: { tab: el('tab-manual'), panel: el('panel-manual') }
  }

  function mostrarAba(nome) {
    for (const [chave, { tab, panel }] of Object.entries(tabs)) {
      const ativa = chave === nome
      tab.classList.toggle('active', ativa)
      tab.setAttribute('aria-selected', String(ativa))
      panel.hidden = !ativa
    }
    if (nome !== 'camera') desligarCamera()
  }

  tabs.camera.tab.addEventListener('click', () => mostrarAba('camera'))
  tabs.manual.tab.addEventListener('click', () => mostrarAba('manual'))

  // ---------- Leitura do QR Code pela câmera (RF013) ----------
  let stream = null
  let frameId = null
  let validando = false

  function setStatusCamera(texto) {
    cameraStatus.textContent = texto
  }

  async function ativarCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatusCamera('Este navegador não permite usar a câmera. Use a aba "Digitar código".')
      return
    }

    try {
      // O navegador exibe o pedido de permissão aqui
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false
      })
    } catch (err) {
      if (err.name === 'NotAllowedError') {
        setStatusCamera('Permissão da câmera negada. Libere o acesso à câmera no navegador ou use a aba "Digitar código".')
      } else if (err.name === 'NotFoundError') {
        setStatusCamera('Nenhuma câmera encontrada. Use a aba "Digitar código".')
      } else {
        setStatusCamera('Não foi possível acessar a câmera. Use a aba "Digitar código".')
      }
      stream = null
      return
    }

    video.srcObject = stream
    video.hidden = false
    await video.play()
    cameraStart.hidden = true
    cameraStop.hidden = false
    setStatusCamera('Aponte a câmera para o QR Code do passe do aluno.')
    lerQuadro()
  }

  function desligarCamera() {
    if (frameId) cancelAnimationFrame(frameId)
    frameId = null
    if (stream) stream.getTracks().forEach((track) => track.stop())
    stream = null
    video.srcObject = null
    video.hidden = true
    cameraStart.hidden = false
    cameraStop.hidden = true
  }

  function lerQuadro() {
    if (!stream) return

    if (!validando && video.readyState === video.HAVE_ENOUGH_DATA) {
      // Reduz a imagem para ficar leve de processar
      const escala = Math.min(1, 640 / video.videoWidth)
      canvas.width = Math.round(video.videoWidth * escala)
      canvas.height = Math.round(video.videoHeight * escala)

      const contexto = canvas.getContext('2d', { willReadFrequently: true })
      contexto.drawImage(video, 0, 0, canvas.width, canvas.height)
      const imagem = contexto.getImageData(0, 0, canvas.width, canvas.height)
      const qr = jsQR(imagem.data, imagem.width, imagem.height, { inversionAttempts: 'dontInvert' })

      if (qr && qr.data) {
        desligarCamera()
        validarCodigo(qr.data)
        return
      }
    }

    frameId = requestAnimationFrame(lerQuadro)
  }

  cameraStart.addEventListener('click', ativarCamera)
  cameraStop.addEventListener('click', () => {
    desligarCamera()
    setStatusCamera('Câmera desligada.')
  })

  // ---------- Validação e liberação (RF014 a RF016) ----------
  let codigoAtual = null

  function formatarData(isoDate) {
    if (!isoDate) return ''
    const [ano, mes, dia] = isoDate.split('-')
    return `${dia}/${mes}/${ano}`
  }

  function mostrarResultado(dados) {
    validando = false
    codigoAtual = null
    resultado.hidden = false
    resultadoQr.hidden = true
    confirmarEntrada.hidden = true
    resultadoDetalhes.innerHTML = ''

    const reserva = dados.reserva

    if (!dados.valido) {
      resultado.className = 'resultado negado'
      resultadoTitulo.textContent = 'Acesso negado'
      resultadoMensagem.textContent = dados.mensagem || 'Código inválido.'
    } else {
      codigoAtual = reserva.codigo
      resultado.className = 'resultado liberado'
      resultadoTitulo.textContent = 'Passe válido'
      resultadoMensagem.textContent = 'Confira os dados e libere a entrada.'
      confirmarEntrada.hidden = false
    }

    if (reserva) {
      const linhas = [
        ['Aluno', reserva.aluno.nome],
        ['Refeição', nomeRefeicao(reserva.refeicao)],
        ...(reserva.opcaoVegetariana ? [['Opção', 'Vegetariana']] : []),
        ['Bloco', `${reserva.bloco.titulo} (${reserva.bloco.horarioInicio.slice(0, 5)} - ${reserva.bloco.horarioFim.slice(0, 5)})`],
        ['Dia', formatarData(reserva.dataServico)],
        ['Código', reserva.codigo]
      ]
      if (reserva.viaEncaixe) linhas.push(['Tipo', 'Encaixe'])
      for (const [rotulo, valor] of linhas) {
        const linha = document.createElement('div')
        const dt = document.createElement('dt')
        const dd = document.createElement('dd')
        dt.textContent = rotulo
        dd.textContent = valor
        linha.append(dt, dd)
        resultadoDetalhes.appendChild(linha)
      }

      resultadoQr.src = reserva.qrCode
      resultadoQr.hidden = false
    }
  }

  async function validarCodigo(codigo) {
    validando = true
    resultado.hidden = false
    resultado.className = 'resultado'
    resultadoTitulo.textContent = 'Validando...'
    resultadoMensagem.textContent = ''
    resultadoDetalhes.innerHTML = ''
    resultadoQr.hidden = true
    confirmarEntrada.hidden = true

    const { ok, status, data } = await api('/portaria/validar', {
      method: 'POST',
      token,
      body: { codigo }
    })

    if (tratarNaoAutorizado(status)) return
    if (!ok) {
      validando = false
      resultado.className = 'resultado negado'
      resultadoTitulo.textContent = 'Erro na validação'
      resultadoMensagem.textContent = data.mensagem || 'Não foi possível validar o código.'
      return
    }
    mostrarResultado(data)
  }

  el('manual-form').addEventListener('submit', (event) => {
    event.preventDefault()
    const codigo = el('manual-code').value.trim()
    if (codigo) validarCodigo(codigo)
  })

  confirmarEntrada.addEventListener('click', async () => {
    if (!codigoAtual) return
    confirmarEntrada.disabled = true

    const { ok, status, data } = await api('/portaria/confirmar', {
      method: 'POST',
      token,
      body: { codigo: codigoAtual }
    })

    if (tratarNaoAutorizado(status)) return
    confirmarEntrada.disabled = false

    if (!ok) {
      resultado.className = 'resultado negado'
      resultadoTitulo.textContent = 'Entrada não liberada'
      resultadoMensagem.textContent = data.mensagem || 'Não foi possível confirmar a entrada.'
      confirmarEntrada.hidden = true
      return
    }

    resultado.className = 'resultado liberado'
    resultadoTitulo.textContent = 'Entrada liberada'
    resultadoMensagem.textContent = 'Entrada registrada. Pode deixar o aluno entrar.'
    confirmarEntrada.hidden = true
    codigoAtual = null
  })

  el('nova-leitura').addEventListener('click', () => {
    resultado.hidden = true
    el('manual-code').value = ''
    setStatusCamera('Pronto para a próxima leitura. Ative a câmera novamente.')
  })

  // ---------- Configuração da antecedência (RF021, somente COZINHA) ----------
  if (usuario.tipo === 'COZINHA') {
    el('config-section').hidden = false
    iniciarConfiguracao()
  }

  async function iniciarConfiguracao() {
    const valorInput = el('antecedencia-valor')
    const unidadeSelect = el('antecedencia-unidade')
    const ajuda = el('config-ajuda')
    const mensagem = el('config-mensagem')

    function mostrarMensagem(tipo, texto) {
      mensagem.textContent = texto
      mensagem.className = `message ${tipo}`
    }

    function atualizarAjuda() {
      const minutos = Number(valorInput.value) * Number(unidadeSelect.value)
      if (!Number.isFinite(minutos) || valorInput.value === '') {
        ajuda.textContent = ''
      } else if (minutos === 0) {
        ajuda.textContent = 'Reservas aceitas a qualquer momento, até o fim do bloco.'
      } else {
        ajuda.textContent = `Reservas abrem ${valorInput.value} ${MULTIPLICADORES[unidadeSelect.value]} antes do início de cada bloco.`
      }
    }

    // Mostra o valor salvo na maior unidade exata (ex.: 1440 min -> 1 dia)
    function mostrarValorSalvo(minutos) {
      let unidade = 1
      if (minutos > 0 && minutos % 1440 === 0) unidade = 1440
      else if (minutos > 0 && minutos % 60 === 0) unidade = 60
      valorInput.value = minutos / unidade
      unidadeSelect.value = String(unidade)
      atualizarAjuda()
    }

    valorInput.addEventListener('input', atualizarAjuda)
    unidadeSelect.addEventListener('change', atualizarAjuda)

    const { ok, status, data } = await api('/cozinha/configuracoes/antecedencia-reserva', { token })
    if (tratarNaoAutorizado(status)) return
    if (ok) mostrarValorSalvo(data.minutos)
    else mostrarMensagem('error', data.mensagem || 'Não foi possível carregar a configuração.')

    el('config-form').addEventListener('submit', async (event) => {
      event.preventDefault()
      const minutos = Number(valorInput.value) * Number(unidadeSelect.value)

      const resposta = await api('/cozinha/configuracoes/antecedencia-reserva', {
        method: 'PUT',
        token,
        body: { minutos }
      })

      if (tratarNaoAutorizado(resposta.status)) return
      if (!resposta.ok) {
        mostrarMensagem('error', resposta.data.mensagem || 'Não foi possível salvar.')
        return
      }
      mostrarValorSalvo(resposta.data.minutos)
      mostrarMensagem('success', 'Antecedência atualizada. Vale para as próximas reservas.')
    })
  }
}

// Inicialização: só portaria e cozinha usam o painel; aluno volta para a Home e visitante para o login
async function iniciar() {
  const sessao = await exigirSessao(['PORTARIA', 'COZINHA'])
  if (!sessao) return

  iniciarPainel(sessao)
}

iniciar()
