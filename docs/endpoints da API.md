# RU Express: endpoints da API

Nov 4, 2026 · @Pedro

A API tem 39 endpoints, todos sob `http://localhost:3000`. Eles se dividem em consultas públicas, reservas do aluno, portaria e cozinha.

## Como usar

Todos os perfis entram com e-mail e senha em `POST /api/auth/login`. O login devolve um token JWT, que vai no header `Authorization: Bearer <token>` das rotas protegidas. Os corpos de envio e resposta são JSON.

| Área | Prefixo | Quem acessa |
| --- | --- | --- |
| Sistema | `/health` | Público |
| Autenticação | `/api/auth` | Público (`/me` exige login) |
| Consultas do aluno | `/api/aluno` (GET) | Público |
| Reservas do aluno | `/api/aluno/reservas` | ALUNO |
| Portaria | `/api/portaria` | PORTARIA ou COZINHA |
| Cozinha | `/api/cozinha` | COZINHA |

Datas usam o formato `YYYY-MM-DD` e horários `HH:MM`. Respostas de sucesso trazem `"status": "OK"`; erros trazem `"status": "ERRO"` e uma `mensagem`.

## Sistema e autenticação

| Método | Rota | Acesso | O que faz |
| --- | --- | --- | --- |
| GET | `/health` | Público | Confirma que o servidor está no ar |
| GET | `/health/db` | Público | Testa a conexão com o banco (503 se falhar) |
| POST | `/api/auth/login` | Público | Login com `email` e `senha`. Devolve `token`, `tipoToken`, `expiraEm` e `usuario`. Erro de credencial: 401 com a mesma mensagem para e-mail inexistente e senha errada |
| POST | `/api/auth/registrar` | Público | Auto-cadastro de aluno (`nome`, `email`, `senha`). Pedir `tipo` COZINHA ou PORTARIA dá 403 |
| GET | `/api/auth/me` | Qualquer perfil logado | Devolve o usuário do token |

Logout: `POST /api/auth/logout` (com Bearer) revoga o token. Depois disso o mesmo token responde 401.

Cadastro: `POST /api/auth/registrar` (nome, e-mail, senha). O e-mail e salvo em minusculas e nao pode repetir (ignorando maiusculas: 409). Nome sem `<` nem `>`; senha com pelo menos 6 caracteres e nao so espacos; e-mail com dominio de pelo menos 2 letras (400).

## Aluno

| Método | Rota | Acesso | O que faz |
| --- | --- | --- | --- |
| GET | `/api/aluno/cardapio?data=` | Público | Cardápio de um dia (RF001): descrição, prato principal, acompanhamento e bebida. 404 se não houver cardápio na data |
| GET | `/api/aluno/cardapios` | Público | Lista cardápios. Query opcional: `de`, `ate`, `ordem` (asc/desc), `limite` (1 a 100), `pagina` |
| GET | `/api/aluno/blocos?data=` | Público | Grade de blocos do dia com vagas ocupadas e restantes (RF002/RF003). Só mostra blocos ativos |
| GET | `/api/aluno/blocos/estimativa-espera?data=&blocoId=` | Público | Estimativa de espera em minutos a partir da ocupação do bloco (RF011) |
| POST | `/api/aluno/reservas` | ALUNO | Reserva um bloco (`data`, `blocoId`, `tipoRefeicao`). A reserva é do aluno logado e devolve o código e o `qrCode` (imagem PNG em data URL do QR). 409 se já tem reserva no dia, o bloco encerrou, ainda não abriu (ver antecedência) ou está lotado (RF004 a RF007) |
| GET | `/api/aluno/reservas/historico?pagina=&limite=` | ALUNO | Refeições de dias anteriores do aluno logado, mais recentes primeiro, com cardápio, bloco, status e entrada (`check_in`). Paginado (`limite` até 100) |
| GET | `/api/aluno/reservas/minha?data=` | ALUNO | Passe do dia: reserva ativa do aluno com o `qrCode`, o bloco e o horário de entrada. 404 se não houver reserva na data (RF007/RF008) |
| PUT | `/api/aluno/reservas/trocar-bloco` | ALUNO | Troca a própria reserva para outro bloco (`data`, `codigo`, `novoBlocoId`) (RF009) |
| POST | `/api/aluno/reservas/cancelar` | ALUNO | Cancela a própria reserva pelo `codigo` (RF010) |

Trocar ou cancelar reserva de outro aluno dá 403.

## Portaria

Regra de entrada: o QR so vale durante o horario do bloco (do `horario_inicio` ate o `horario_fim`, no dia de servico). Antes do inicio retorna `bloco_nao_iniciado`; depois do fim a reserva vira `EXPIRADA` e retorna `reserva_expirada`.

Status possiveis da reserva: `CONFIRMADA`, `UTILIZADA` (entrada registrada), `CANCELADA` (pelo aluno) e `EXPIRADA` (o bloco terminou sem entrada). Reservas expiradas nao podem ser canceladas nem trocadas.

Acesso: PORTARIA ou COZINHA.

| Método | Rota | O que faz |
| --- | --- | --- |
| POST | `/api/portaria/validar` | Confere o `codigo` (QR lido ou digitado, sem diferenciar maiúsculas) sem registrar entrada. Responde `valido`, `motivo` (`valido`, `codigo_nao_encontrado`, `reserva_cancelada`, `reserva_de_outro_dia`, `codigo_ja_utilizado`, `reserva_expirada` ou `bloco_nao_iniciado`), uma `mensagem` e a `reserva` com aluno, bloco, dia e `qrCode` (RF013 a RF015) |
| POST | `/api/portaria/confirmar` | Registra a entrada (check-in) do `codigo`. Quem confirmou fica gravado como o usuário logado. 409 se a reserva está cancelada ou o código já foi usado (RF016) |

## Cozinha: cardápio

Acesso: COZINHA. Prefixo `/api/cozinha`.

| Método | Rota | O que faz |
| --- | --- | --- |
| POST | `/cardapios` | Cria cardápio. Exige `data` e ao menos um texto (`descricao`, `pratoPrincipal`, `acompanhamento`, `bebida`). Sem `descricao`, ela é montada com os outros campos. 201; 409 se a data já tem cardápio |
| GET | `/cardapios` | Lista com `de`, `ate`, `ordem`, `limite` (1 a 100, padrão 30) e `pagina`. Devolve `total` e `totalPaginas` |
| GET | `/cardapios/:id` | Busca um cardápio pelo id. 404 se não existir |
| PUT | `/cardapios/:id` | Substitui tudo: exige `data` e `descricao`; opcionais ausentes viram nulos |
| PATCH | `/cardapios/:id` | Altera só o que for enviado; `null` ou texto vazio limpa os campos opcionais |
| DELETE | `/cardapios/:id` | Exclui. Se houver reservas, dá 409 com `reservasVinculadas`; com `?forcar=true` apaga o cardápio e as reservas junto |
| PUT | `/cardapio` | Salvar por data (RF020): cria ou edita o cardápio da `data`. Campo ausente mantém o valor atual |

## Cozinha: blocos de horário

Blocos são os turnos reutilizados todo dia (por exemplo, 11:00 a 11:15 com 40 vagas). Acesso: COZINHA.

| Método | Rota | O que faz |
| --- | --- | --- |
| POST | `/blocos-horario` | Cria bloco: `titulo`, `horarioInicio`, `horarioFim`, `capacidadeMaxima` (1 a 10000); `ativo` opcional (padrão true). O fim deve ser depois do início |
| GET | `/blocos-horario` | Lista os blocos por horário. Filtro opcional `?ativo=true` ou `false` |
| GET | `/blocos-horario/:id` | Busca um bloco pelo id |
| PUT | `/blocos-horario/:id` | Substitui os 4 campos obrigatórios; `ativo` ausente volta para true |
| PATCH | `/blocos-horario/:id` | Altera só o que for enviado. `{"ativo": false}` desativa o bloco |
| DELETE | `/blocos-horario/:id` | Exclui. Se o bloco já teve reservas, dá 409 com `reservasVinculadas`; use PATCH para desativar |
| POST | `/configuracao` | Cria um bloco de horário (RF021), forma antiga e mais simples de criar |
| GET | `/blocos?data=` | Grade do dia com ocupação em tempo real (RF017). Exige cardápio cadastrado na data |

Bloco desativado some da grade do dia, mas as reservas antigas continuam.

## Cozinha: usuários

A senha é guardada com hash e nunca aparece nas respostas. É por aqui que a cozinha cria contas COZINHA e PORTARIA.

| Método | Rota | O que faz |
| --- | --- | --- |
| POST | `/usuarios` | Cria usuário: `nome`, `email`, `senha` (6 a 72 caracteres); `tipo` opcional (ALUNO por padrão, COZINHA ou PORTARIA). 409 se o e-mail já existe |
| GET | `/usuarios` | Lista com `tipo`, `busca` (trecho de nome ou e-mail), `pagina` e `limite` (1 a 100) |
| GET | `/usuarios/:id` | Busca um usuário pelo id |
| PUT | `/usuarios/:id` | Substitui `nome`, `email` e `tipo`; a senha só muda se for enviada |
| PATCH | `/usuarios/:id` | Altera só o que for enviado, inclusive a `senha` |
| DELETE | `/usuarios/:id` | Exclui. 409 se o usuário tem reservas ou validou check-ins, ou se for a própria conta logada |

## Cozinha: painel (RF017 a RF023)

| Método | Rota | O que faz |
| --- | --- | --- |
| POST | `/api/cozinha/blocos-horario/gerar` | Gera a grade do dia: `horarioAbertura` (HH:MM), `duracaoMinutos` (5 a 480), `quantidade` (1 a 50), `capacidadeMaxima`, `substituirGrade` (padrão true: desativa a grade ativa atual). 400 se passar da meia-noite (RF021) |
| PATCH | `/api/cozinha/blocos-horario/:id` | Altera vagas (`capacidadeMaxima`) ou desativa (`ativo: false`) um bloco (RF021) |
| PATCH | `/api/cozinha/cardapios/:id` | Edita o cardápio; `opcaoVegetariana` faz parte dos campos. Campo enviado como `null` é apagado (RF020) |
| GET | `/api/cozinha/blocos?data=` | Ocupação em tempo real de cada bloco (RF017), com `janela` |
| GET | `/api/cozinha/encaixes?data=` | Encaixes disponíveis (RF018) |
| POST | `/api/cozinha/encaixes` | Concede encaixe (RF019) |
| GET | `/api/cozinha/indicadores?data=` | Total reservado, entradas validadas e encaixes (RF023) |
| GET | `/api/cozinha/dashboard?dataInicio=&dataFim=` | Dashboard de indicadores do período (RF017, RF018, RF023). Sem datas = hoje; período de até 366 dias. Devolve `totais` (reservas, atendidos, faltas, pendentes, canceladas, encaixes, `taxaComparecimentoPct`), `desperdicioEstimado` (faltas não cobertas por encaixe × `PESO_MEDIO_REFEICAO_G`; estimativa, não pesagem), `serieDiaria` e `porBloco`. Falta = reserva `EXPIRADA`; atendido = `UTILIZADA` |
| POST | `/api/cozinha/zerar-dia` | Apaga o dia: cardápio, reservas e check-ins (RF022) |

## Cozinha: reservas

| Método | Rota | O que faz |
| --- | --- | --- |
| POST | `/api/cozinha/usuarios/importar` | Cria varios usuarios de uma vez. Body: `{ "conteudo": "<texto do .txt>", "tipo": "ALUNO" }` (tipo opcional: ALUNO, PORTARIA ou COZINHA). Cada item e criado separadamente; a resposta traz `criados`, `erros` (item, texto e motivo) e `senhaPadraoAplicada`. Formato do arquivo: itens separados por `;` ou quebra de linha; email e senha separados por ` - `; sem senha, usa `ru123456`. Maximo de 500 itens por arquivo |
| GET | `/api/cozinha/reservas?de=&ate=&usuarioId=&blocoId=&status=&pagina=&limite=` | Lista reservas com filtros (dia de servico entre `de` e `ate`, aluno, bloco, `CONFIRMADA` ou `CANCELADA`). Paginado (`limite` ate 100). Acesso so COZINHA; ALUNO e PORTARIA recebem 403 |

## Cozinha: antecedência das reservas

| Método | Rota | O que faz |
| --- | --- | --- |
| GET | `/api/cozinha/configuracoes/antecedencia-reserva` | Quantos `minutos` antes do início do bloco o aluno já pode reservar. Padrão: 1440 (24 h) |
| PUT | `/api/cozinha/configuracoes/antecedencia-reserva` | Altera com `{ "minutos": 120 }` (inteiro de 0 a 10080). `0` = aceita a qualquer momento até o fim do bloco. Reservas e trocas respeitam esse valor (RF021) |

A grade de `GET /api/aluno/blocos` traz `janela.estado` por bloco: `AINDA_FECHADA`, `ABERTA` ou `ENCERRADA`, e `janela.abreEm`.

## Cozinha: operação do dia

| Método | Rota | O que faz |
| --- | --- | --- |
| GET | `/encaixes?data=` | Soma das vagas que sobraram em blocos já encerrados, candidatas a encaixe (RF018) |
| POST | `/encaixes` | Concede encaixe: `data`, `usuarioId` (o aluno), `blocoId`, `tipoRefeicao`. Cria a reserva avulsa e já confirma a entrada, registrando a cozinha logada. 409 se o bloco não tem vagas (RF019) |
| POST | `/zerar-dia` | Apaga o cardápio da `data` e, junto, as reservas e check-ins do dia (RF022) |
| GET | `/indicadores?data=` | Indicadores do dia: `totalReservado`, `totalEncaixes` e `totalConfirmadoEntrada` (RF023) |

## Códigos de resposta e erros

| Código | Quando acontece |
| --- | --- |
| 200 / 201 | Sucesso (201 quando algo é criado) |
| 400 | Dado inválido ou ausente: data fora do formato, id não numérico, JSON quebrado, campo obrigatório faltando |
| 401 | Sem token, token inválido ou expirado, usuário do token excluído, ou e-mail/senha errados no login |
| 403 | Perfil sem permissão, ou tentativa de mexer em reserva de outro aluno |
| 404 | Registro não encontrado (cardápio, bloco, usuário, reserva) |
| 409 | Conflito: data ou e-mail repetido, reserva duplicada no dia, bloco lotado ou encerrado, exclusão de algo com histórico |
| 503 | `/health/db` não conseguiu falar com o banco |

O token vale até expirar (8 horas por padrão). Não há logout nem revogação.
