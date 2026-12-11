import '../style.css'
import '../styles/painel.css'
import '../styles/cozinha.css'
import '../styles/passe.css'
import { api, clearSession, toApiDate, REFEICOES, nomeRefeicao } from '../services/api.js'
import { exigirSessao, logout } from '../services/sessao.js'

const ATUALIZACAO_MS = 10000

function iniciarCozinha({ token, usuario }) {
  const el = (id) => document.querySelector(`#${id}`)
  const dia = el('dia')
  const diaExtenso = el('dia-extenso')

  el('user-name').textContent = usuario.nome

  el('logout-button').addEventListener('click', logout)

  /** Chamada à API; se a sessão expirou, volta para o login */
  async function chamar(caminho, opcoes = {}) {
    const resposta = await api(caminho, { token, ...opcoes })
    if (resposta.status === 401) {
      clearSession()
      window.location.replace('/index.html')
    }
    return resposta
  }

  function mensagem(elemento, tipo, texto) {
    elemento.textContent = texto
    elemento.className = `message ${tipo}`
  }

  function ocultar(elemento) {
    elemento.className = 'message hidden'
  }

  const hora = (valor) => (valor ? valor.slice(0, 5) : '')

  function formatarDataHora(iso) {
    const d = new Date(iso)
    const p = (n) => String(n).padStart(2, '0')
    return `${p(d.getDate())}/${p(d.getMonth() + 1)} às ${p(d.getHours())}:${p(d.getMinutes())}`
  }

  function formatarDia(apiDate) {
    const [a, m, d] = apiDate.split('-').map(Number)
    return new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })
  }

  // ---------- Seleção de abas ----------
  const abas = document.querySelectorAll('.cozinha-tabs [data-tab]')
  const secoes = document.querySelectorAll('[data-section]')
  let abaAtual = 'ocupacao'

  function mostrarAba(nome) {
    abaAtual = nome
    abas.forEach((aba) => {
      const ativa = aba.dataset.tab === nome
      aba.classList.toggle('active', ativa)
      aba.setAttribute('aria-selected', String(ativa))
    })
    secoes.forEach((s) => { s.hidden = s.dataset.section !== nome })
    carregarAba(nome)
  }

  abas.forEach((aba) => aba.addEventListener('click', () => mostrarAba(aba.dataset.tab)))

  // ---------- Dia de serviço ----------
  dia.value = toApiDate(new Date())
  dia.addEventListener('change', () => carregarAba(abaAtual))

  function carregarAba(nome) {
    diaExtenso.textContent = dia.value ? formatarDia(dia.value) : ''
    if (nome === 'ocupacao') carregarOcupacao()
    if (nome === 'encaixes') carregarEncaixe()
    if (nome === 'indicadores') carregarIndicadores()
    if (nome === 'cardapio') carregarCardapio()
    if (nome === 'blocos') carregarBlocos()
    if (nome === 'zerar') ocultar(el('zerar-mensagem'))
  }

  // ---------- RF017 / RF018: ocupação em tempo real ----------
  const lista = el('ocupacao-lista')

  function cartaoDoBloco(bloco) {
    const ocupadas = bloco.vagas_ocupadas
    const cap = bloco.capacidade_maxima
    const pct = cap > 0 ? Math.min(100, Math.round((ocupadas / cap) * 100)) : 0
    let chip = { texto: 'Aberto', classe: 'aberto' }
    if (bloco.janela.estado === 'ENCERRADA') chip = { texto: 'Encerrado', classe: '' }
    else if (bloco.janela.estado === 'AINDA_FECHADA') chip = { texto: `Abre ${formatarDataHora(bloco.janela.abreEm)}`, classe: 'fechado' }
    else if (bloco.vagas_restantes <= 0) chip = { texto: 'Lotado', classe: 'lotado' }

    const cartao = document.createElement('article')
    cartao.className = 'bloco'
    cartao.innerHTML = `
      <div class="bloco-topo">
        <strong></strong>
        <span class="chip ${chip.classe}"></span>
      </div>
      <div class="barra ${pct >= 100 ? 'cheia' : ''}"><span style="width:${pct}%"></span></div>
      <div class="bloco-meta">
        <span></span><span></span>
      </div>
    `
    cartao.querySelector('.bloco-topo strong').textContent = `${nomeRefeicao(bloco.refeicao)} · ${hora(bloco.horario_inicio)} – ${hora(bloco.horario_fim)} · ${bloco.titulo}`
    cartao.querySelector('.chip').textContent = chip.texto
    const [ocupadasEl, restantesEl] = cartao.querySelectorAll('.bloco-meta span')
    ocupadasEl.textContent = `${ocupadas} de ${cap} ocupadas`
    restantesEl.textContent = `${Math.max(bloco.vagas_restantes, 0)} vagas restantes`
    return cartao
  }

  async function carregarOcupacao() {
    const [grade, encaixes] = await Promise.all([
      chamar(`/cozinha/blocos?data=${dia.value}`),
      chamar(`/cozinha/encaixes?data=${dia.value}`),
    ])
    if (abaAtual !== 'ocupacao') return

    if (!grade.ok) {
      lista.innerHTML = ''
      lista.append(semCardapio(grade.data.mensagem))
      el('encaixes-disponiveis').textContent = '–'
      return
    }
    lista.innerHTML = ''
    if (grade.data.blocos.length === 0) lista.append(semCardapio('Nenhum bloco ativo. Gere a grade na aba Blocos.'))
    grade.data.blocos.forEach((b) => lista.appendChild(cartaoDoBloco(b)))
    el('encaixes-disponiveis').textContent = encaixes.ok ? encaixes.data.encaixesDisponiveis : '–'
    el('ultima-atualizacao').textContent = `Última atualização: ${new Date().toLocaleTimeString('pt-BR')}`
  }

  function semCardapio(texto) {
    const p = document.createElement('p')
    p.className = 'help-text'
    p.textContent = texto
    return p
  }

  // Atualização automática enquanto a aba de ocupação estiver aberta
  setInterval(() => {
    if (abaAtual === 'ocupacao' && !document.hidden) carregarOcupacao()
  }, ATUALIZACAO_MS)

  // ---------- RF019: encaixe ----------
  let alunoEscolhido = null
  const alunosLista = el('encaixe-alunos')
  const confirmarEncaixe = el('encaixe-confirmar')

  function atualizarBotaoEncaixe() {
    confirmarEncaixe.disabled = !(alunoEscolhido && el('encaixe-bloco').value)
  }

  async function carregarEncaixe() {
    const grade = await chamar(`/cozinha/blocos?data=${dia.value}`)
    const select = el('encaixe-bloco')
    select.innerHTML = ''
    if (!grade.ok) {
      const opcao = document.createElement('option')
      opcao.textContent = 'Sem cardápio para este dia'
      opcao.value = ''
      select.appendChild(opcao)
    } else {
      for (const b of grade.data.blocos) {
        const opcao = document.createElement('option')
        opcao.value = b.id
        opcao.textContent = `${nomeRefeicao(b.refeicao)} · ${hora(b.horario_inicio)} – ${hora(b.horario_fim)} (${Math.max(b.vagas_restantes, 0)} vagas)`
        select.appendChild(opcao)
      }
    }
    atualizarBotaoEncaixe()
  }

  el('encaixe-bloco').addEventListener('change', atualizarBotaoEncaixe)

  async function buscarAlunos() {
    const busca = el('encaixe-busca').value.trim()
    if (!busca) return
    const { ok, data } = await chamar(`/cozinha/usuarios?tipo=ALUNO&busca=${encodeURIComponent(busca)}&limite=10`)
    alunosLista.innerHTML = ''
    if (!ok) return mensagem(el('encaixe-mensagem'), 'error', data.mensagem || 'Não foi possível buscar alunos.')
    ocultar(el('encaixe-mensagem'))
    if (data.usuarios.length === 0) {
      const li = document.createElement('li')
      li.className = 'help-text'
      li.textContent = 'Nenhum aluno encontrado.'
      alunosLista.appendChild(li)
    }
    for (const aluno of data.usuarios) {
      const li = document.createElement('li')
      const botao = document.createElement('button')
      botao.type = 'button'
      botao.innerHTML = '<strong></strong><br /><small></small>'
      botao.querySelector('strong').textContent = aluno.nome
      botao.querySelector('small').textContent = aluno.email
      botao.addEventListener('click', () => {
        alunoEscolhido = aluno
        alunosLista.querySelectorAll('button').forEach((b) => b.classList.remove('escolhido'))
        botao.classList.add('escolhido')
        el('encaixe-escolhido').textContent = `Aluno selecionado: ${aluno.nome}`
        atualizarBotaoEncaixe()
      })
      li.appendChild(botao)
      alunosLista.appendChild(li)
    }
  }

  el('encaixe-buscar').addEventListener('click', buscarAlunos)
  el('encaixe-busca').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      buscarAlunos()
    }
  })

  el('encaixe-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    if (!alunoEscolhido) return
    confirmarEncaixe.disabled = true
    const { ok, data } = await chamar('/cozinha/encaixes', {
      method: 'POST',
      body: {
        data: dia.value,
        usuarioId: alunoEscolhido.id,
        blocoId: Number(el('encaixe-bloco').value),
        tipoRefeicao: 'almoco'
      }
    })
    if (ok) {
      mensagem(el('encaixe-mensagem'), 'success', `Encaixe concedido a ${alunoEscolhido.nome}. Entrada já confirmada.`)
      alunoEscolhido = null
      el('encaixe-escolhido').textContent = ''
      await carregarEncaixe()
    } else {
      mensagem(el('encaixe-mensagem'), 'error', data.mensagem || 'Não foi possível conceder o encaixe.')
      atualizarBotaoEncaixe()
    }
  })

  // ---------- RF023: indicadores ----------
  async function carregarIndicadores() {
    const { ok, data } = await chamar(`/cozinha/indicadores?data=${dia.value}`)
    el('ind-reservado').textContent = ok ? data.totalReservado : '–'
    el('ind-validados').textContent = ok ? data.totalConfirmadoEntrada : '–'
    el('ind-encaixes').textContent = ok ? data.totalEncaixes : '–'
    const porRefeicao = el('ind-por-refeicao')
    porRefeicao.innerHTML = ''
    if (!ok || !data.porRefeicao) return
    for (const r of REFEICOES) {
      const n = data.porRefeicao[r.id] || { totalReservado: 0, totalConfirmadoEntrada: 0, totalEncaixes: 0 }
      const linha = document.createElement('tr')
      for (const valor of [r.nome, n.totalReservado, n.totalConfirmadoEntrada, n.totalEncaixes]) {
        const celula = document.createElement('td')
        celula.textContent = valor
        linha.appendChild(celula)
      }
      linha.dataset.refeicao = r.id
      porRefeicao.appendChild(linha)
    }
  }

  // ---------- RF020: cardápio ----------
  let cardapioId = null
  const CAMPOS_CARDAPIO = { descricao: 'cardapio-descricao', pratoPrincipal: 'cardapio-prato', acompanhamento: 'cardapio-acomp', bebida: 'cardapio-bebida', opcaoVegetariana: 'cardapio-veg' }

  async function carregarCardapio() {
    ocultar(el('cardapio-mensagem'))
    const { ok, data } = await chamar(`/aluno/cardapio?data=${dia.value}`)
    const c = ok ? data.cardapio : {}
    cardapioId = ok ? c.id : null
    for (const [campo, id] of Object.entries(CAMPOS_CARDAPIO)) {
      const valorBanco = { descricao: c.descricao, pratoPrincipal: c.prato_principal, acompanhamento: c.acompanhamento, bebida: c.bebida, opcaoVegetariana: c.opcao_vegetariana }[campo]
      el(id).value = valorBanco || ''
    }
  }

  el('cardapio-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    const corpo = { data: dia.value }
    for (const [campo, id] of Object.entries(CAMPOS_CARDAPIO)) {
      const valor = el(id).value.trim()
      // Descrição nunca pode ficar vazia; os demais campos vazios são apagados
      if (campo === 'descricao') { if (valor) corpo.descricao = valor }
      else corpo[campo] = valor || null
    }

    const botaoSalvar = event.submitter || event.target.querySelector('button[type="submit"]')
    botaoSalvar.disabled = true
    botaoSalvar.textContent = 'Salvando...'

    const resposta = cardapioId
      ? await chamar(`/cozinha/cardapios/${cardapioId}`, { method: 'PATCH', body: corpo })
      : await chamar('/cozinha/cardapios', { method: 'POST', body: corpo })

    botaoSalvar.disabled = false
    botaoSalvar.textContent = 'Salvar cardápio'

    if (resposta.ok) {
      // Recarrega antes de mostrar a confirmacao: carregarCardapio esconde a mensagem
      await carregarCardapio()
      mensagem(el('cardapio-mensagem'), 'success', 'Cardápio salvo.')
    } else {
      mensagem(el('cardapio-mensagem'), 'error', resposta.data.mensagem || 'Não foi possível salvar o cardápio.')
    }
  })

  // ---------- RF021: blocos e vagas ----------
  function atualizarPrevia() {
    const [h, m] = el('grade-abertura').value.split(':').map(Number)
    const duracao = Number(el('grade-duracao').value)
    const qtd = Number(el('grade-quantidade').value)
    if (!Number.isFinite(h) || !duracao || !qtd) return
    const minutosFim = h * 60 + m + duracao * qtd
    if (minutosFim > 1439) {
      el('grade-previa').textContent = 'A grade passa da meia-noite. Reduza a quantidade ou a duração.'
      return
    }
    const p = (n) => String(n).padStart(2, '0')
    el('grade-previa').textContent = `${qtd} blocos de ${duracao} min, das ${p(h)}:${p(m)} às ${p(Math.floor(minutosFim / 60))}:${p(minutosFim % 60)}.`
  }

  ;['grade-abertura', 'grade-duracao', 'grade-quantidade'].forEach((id) => el(id).addEventListener('input', atualizarPrevia))
  // Sugere um horario de abertura tipico para cada refeicao (a cozinha pode mudar)
  const ABERTURA_SUGERIDA = { MERENDA_MANHA: '09:00', ALMOCO: '11:00', MERENDA_TARDE: '15:00' }
  el('grade-refeicao').addEventListener('change', (event) => {
    el('grade-abertura').value = ABERTURA_SUGERIDA[event.target.value] || el('grade-abertura').value
    atualizarPrevia()
  })

  async function carregarBlocos() {
    ocultar(el('grade-mensagem'))
    atualizarPrevia()
    const { ok, data } = await chamar('/cozinha/blocos-horario?ativo=true')
    const container = el('blocos-ativos')
    container.innerHTML = ''
    if (!ok) return container.append(semCardapio(data.mensagem))
    if (data.blocos.length === 0) return container.append(semCardapio('Nenhum bloco ativo.'))

    for (const b of data.blocos) {
      const cartao = document.createElement('article')
      cartao.className = 'bloco'
      cartao.innerHTML = `
        <div class="bloco-topo"><strong></strong></div>
        <div class="bloco-edit">
          <label>Vagas <input type="number" min="1" max="10000" /></label>
          <button type="button" class="ghost-button">Salvar vagas</button>
          <button type="button" class="ghost-button">Desativar</button>
        </div>
      `
      cartao.querySelector('strong').textContent = `${nomeRefeicao(b.refeicao)} · ${b.titulo} · ${hora(b.horario_inicio)} – ${hora(b.horario_fim)}`
      const input = cartao.querySelector('input')
      input.value = b.capacidade_maxima
      const [salvar, desativar] = cartao.querySelectorAll('button')
      salvar.addEventListener('click', async () => {
        const r = await chamar(`/cozinha/blocos-horario/${b.id}`, { method: 'PATCH', body: { capacidadeMaxima: Number(input.value) } })
        mensagem(el('grade-mensagem'), r.ok ? 'success' : 'error', r.ok ? `${b.titulo}: vagas atualizadas.` : r.data.mensagem)
      })
      desativar.addEventListener('click', async () => {
        const r = await chamar(`/cozinha/blocos-horario/${b.id}`, { method: 'PATCH', body: { ativo: false } })
        mensagem(el('grade-mensagem'), r.ok ? 'success' : 'error', r.ok ? `${b.titulo} desativado.` : r.data.mensagem)
        if (r.ok) carregarBlocos()
      })
      container.appendChild(cartao)
    }
  }

  el('grade-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    const corpo = {
      horarioAbertura: el('grade-abertura').value,
      duracaoMinutos: Number(el('grade-duracao').value),
      quantidade: Number(el('grade-quantidade').value),
      capacidadeMaxima: Number(el('grade-capacidade').value),
      refeicao: el('grade-refeicao').value,
      substituirGrade: true
    }
    const nomeGrade = nomeRefeicao(corpo.refeicao)
    const confirmar = window.confirm(`Gerar a grade de ${nomeGrade}? Os blocos ativos de ${nomeGrade} serão desativados e substituídos (as outras refeições não mudam).`)
    if (!confirmar) return

    const { ok, data } = await chamar('/cozinha/blocos-horario/gerar', { method: 'POST', body: corpo })
    if (ok) {
      mensagem(el('grade-mensagem'), 'success', `Grade de ${nomeGrade} gerada com ${data.blocos.length} blocos.`)
      carregarBlocos()
    } else {
      mensagem(el('grade-mensagem'), 'error', data.mensagem || 'Não foi possível gerar a grade.')
    }
  })

  // ---------- RF022: zerar o dia ----------
  el('zerar-botao').addEventListener('click', async () => {
    const mensagemZerar = el('zerar-mensagem')
    const confirmar = window.confirm(`Zerar o dia ${dia.value}? O cardápio, as reservas e os check-ins desse dia serão apagados. Esta ação não pode ser desfeita.`)
    if (!confirmar) return

    const { ok, data } = await chamar('/cozinha/zerar-dia', { method: 'POST', body: { data: dia.value } })
    mensagem(mensagemZerar, ok ? 'success' : 'error', ok ? 'Dia zerado.' : data.mensagem)
    if (ok) carregarOcupacao()
  })

  // ---------- Criacao de usuarios: um e em lote (.txt) ----------
  const SENHA_PADRAO = 'ru123456'

  el('usuario-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    const senha = el('usuario-senha').value.trim() || SENHA_PADRAO
    const botao = event.submitter || event.target.querySelector('button[type="submit"]')
    botao.disabled = true

    const { ok, data } = await chamar('/cozinha/usuarios', {
      method: 'POST',
      body: {
        nome: el('usuario-nome').value.trim(),
        email: el('usuario-email').value.trim().toLowerCase(),
        senha,
        tipo: el('usuario-tipo').value
      }
    })
    botao.disabled = false

    if (ok) {
      mensagem(el('usuario-mensagem'), 'success', `Usuário criado: ${data.usuario ? data.usuario.email : ''}`)
      el('usuario-form').reset()
    } else {
      mensagem(el('usuario-mensagem'), 'error', data.mensagem || 'Não foi possível criar o usuário.')
    }
  })

  /** Lista uma linha de resultado (texto montado com textContent) */
  function linhaResultado(texto, classe = '') {
    const li = document.createElement('li')
    li.className = classe
    li.textContent = texto
    return li
  }

  el('importacao-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    const arquivo = el('importacao-arquivo').files[0]
    if (!arquivo) {
      mensagem(el('importacao-mensagem'), 'error', 'Escolha um arquivo .txt.')
      return
    }

    const botao = event.submitter || event.target.querySelector('button[type="submit"]')
    botao.disabled = true
    const conteudo = await arquivo.text()
    const { ok, data } = await chamar('/cozinha/usuarios/importar', {
      method: 'POST',
      body: { conteudo, tipo: el('importacao-tipo').value }
    })
    botao.disabled = false

    const resultado = el('importacao-resultado')
    const criados = el('importacao-criados')
    const erros = el('importacao-erros')
    criados.innerHTML = ''
    erros.innerHTML = ''

    if (!ok) {
      mensagem(el('importacao-mensagem'), 'error', data.mensagem || 'Não foi possível importar o arquivo.')
      resultado.hidden = true
      return
    }

    mensagem(el('importacao-mensagem'), 'success', data.mensagem)
    el('importacao-resumo').textContent = `Resultado: ${data.criados.length} criado(s) de ${data.total} item(ns).`
    for (const u of data.criados) criados.appendChild(linhaResultado(`${u.email} (${u.nome})`))
    el('importacao-erros-titulo').hidden = data.erros.length === 0
    for (const e of data.erros) erros.appendChild(linhaResultado(`Item ${e.item} · ${e.texto} · ${e.motivo}`, 'erro'))
    if (data.senhaPadraoAplicada > 0) {
      erros.appendChild(linhaResultado(`${data.senhaPadraoAplicada} usuário(s) receberam a senha padrão ${SENHA_PADRAO}.`, 'aviso'))
      el('importacao-erros-titulo').hidden = false
    }
    resultado.hidden = false
  })

  // ---------- Troca de senha de uma conta ----------
  const PERFIS = { ALUNO: 'Aluno', PORTARIA: 'Portaria', COZINHA: 'Cozinha' }
  const listaSenha = el('senha-usuarios')
  let usuarioDaSenha = null

  function escolherUsuarioDaSenha(usuario) {
    usuarioDaSenha = usuario
    el('senha-escolhido').textContent = usuario ? `Conta selecionada: ${usuario.email}` : ''
    el('senha-botao').disabled = !usuario
  }

  async function buscarUsuariosDaSenha() {
    const busca = el('senha-busca').value.trim()
    if (!busca) return
    escolherUsuarioDaSenha(null)
    listaSenha.innerHTML = ''
    const { ok, data } = await chamar(`/cozinha/usuarios?busca=${encodeURIComponent(busca)}&limite=10`)
    if (!ok) return mensagem(el('senha-mensagem'), 'error', data.mensagem || 'Não foi possível buscar usuários.')
    ocultar(el('senha-mensagem'))
    listaSenha.innerHTML = ''
    if (data.usuarios.length === 0) {
      const li = linhaResultado('Nenhum usuário encontrado.', 'help-text')
      listaSenha.appendChild(li)
    }
    for (const usuario of data.usuarios) {
      const li = document.createElement('li')
      const botao = document.createElement('button')
      botao.type = 'button'
      botao.innerHTML = '<strong></strong><br /><small></small>'
      botao.querySelector('strong').textContent = `${usuario.nome} · ${PERFIS[usuario.tipo] || usuario.tipo}`
      botao.querySelector('small').textContent = usuario.email
      botao.addEventListener('click', () => {
        listaSenha.querySelectorAll('button').forEach((b) => b.classList.remove('escolhido'))
        botao.classList.add('escolhido')
        ocultar(el('senha-mensagem'))
        escolherUsuarioDaSenha(usuario)
      })
      li.appendChild(botao)
      listaSenha.appendChild(li)
    }
  }

  el('senha-buscar').addEventListener('click', buscarUsuariosDaSenha)
  el('senha-busca').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      buscarUsuariosDaSenha()
    }
  })

  el('senha-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    if (!usuarioDaSenha) return
    const aviso = el('senha-mensagem')
    const senha = el('senha-nova').value
    if (senha !== el('senha-confirma').value) return mensagem(aviso, 'error', 'As duas senhas não são iguais.')
    if (senha === SENHA_PADRAO) return mensagem(aviso, 'error', 'Escolha uma senha diferente da senha padrão.')

    el('senha-botao').disabled = true
    const { ok, data } = await chamar(`/cozinha/usuarios/${usuarioDaSenha.id}`, { method: 'PATCH', body: { senha } })
    if (!ok) {
      el('senha-botao').disabled = false
      return mensagem(aviso, 'error', data.mensagem || 'Não foi possível trocar a senha.')
    }
    const email = usuarioDaSenha.email
    el('senha-form').reset()
    listaSenha.innerHTML = ''
    escolherUsuarioDaSenha(null)
    mensagem(aviso, 'success', `Senha trocada: ${email}`)
  })

  mostrarAba('ocupacao')
}

// Inicialização: só a cozinha usa este painel
async function iniciar() {
  const sessao = await exigirSessao(['COZINHA'])
  if (!sessao) return

  iniciarCozinha(sessao)
}

iniciar()
