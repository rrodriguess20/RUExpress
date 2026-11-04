# RU Express - Backend (conectado ao Supabase/Postgres)

> **Status desta etapa:** a API agora faz **consultas reais** ao Postgres (Supabase) através da
> camada `src/infrastructure/repositories/`. As regras de negócio essenciais (RF004-RF010,
> RF012-RF023) estão implementadas diretamente nos controllers por enquanto — ainda não há uma
> separação formal em camadas de Domínio/Aplicação (isso pode ser extraído depois sem mudar o
> contrato da API).


### Decisão sobre autenticação (RF012)

O login de verdade está descrito na seção **Login e perfis de acesso** (no fim deste arquivo).

## Cardápio do dia (`cardapios`): campos `prato_principal`, `acompanhamento` e `bebida`

A tabela `cardapios` agora tem 3 colunas de texto opcionais além de `descricao` (que continua `NOT NULL`).
O endpoint `PUT /api/cozinha/cardapio` (RF020) aceita:

```json
{
  "data": "2026-10-20",
  "descricao": "Almoco do dia",
  "pratoPrincipal": "Frango grelhado",
  "acompanhamento": "Arroz, feijao e salada",
  "bebida": "Suco de caju"
}
```

Regras:
- `data` é obrigatória, mais **ao menos um** entre `descricao`, `pratoPrincipal`, `acompanhamento`, `bebida` (senão `400`).
  Os quatro precisam ser texto (senão `400`).
- **Criação** (não existe cardápio na data) sem `descricao`: ela é montada automaticamente, ex.
  `Prato principal: Carne de sol. Acompanhamento: Baiao de dois. Bebida: Suco de acerola`.
- **Edição** (já existe cardápio na data): campo **ausente mantém o valor atual**. Dá para mandar só
  `{"data": "...", "bebida": "Suco de laranja"}` sem apagar o resto. A `descricao` existente nunca é
  sobrescrita automaticamente: se você mudar os campos estruturados e quiser a descrição atualizada,
  envie `descricao` também.
- Quem só envia `descricao` (como antes) continua funcionando; os 3 campos novos ficam `null`.

`GET /api/aluno/cardapio?data=` (RF001) devolve o registro inteiro, agora com
`prato_principal`, `acompanhamento` e `bebida` (nomes das colunas, em snake_case, como o resto da resposta).

## Como rodar

```bash
cd backend
npm install
cp .env.example .env
```

Edite o `.env` e troque `[YOUR-PASSWORD]` pela senha real do banco (Supabase > Project Settings >
Database > Connection string):
```
DATABASE_URL=postgresql://postgres:SUA_SENHA_AQUI@db.rkwiwzdyhbxtvjdjimgs.supabase.co:5432/postgres
DB_SSL=true
```

Depois rode as migrações pendentes (veja a seção acima) no SQL Editor do Supabase, e suba o
servidor:
```bash
npm start
```

Teste a conexão primeiro:
```
GET http://localhost:3000/health/db
```
Se retornar `{ "status": "OK", ... }` com a hora atual do banco, a conexão está funcionando.

## Como testar com o Postman

1. Importe `postman/RU-Express-Supabase.postman_collection.json` e
   `postman/RU-Express-Supabase.postman_environment.json`.
2. Selecione o ambiente **"RU Express - Supabase"**.
3. Rode as pastas **em ordem (0 → 5)** — agora existe uma ordem real de dependência:
   - **0. Sistema** — health check geral e do banco.
   - **1. Autenticação (e-mail e senha)** — cadastra o aluno, faz login dos 3 perfis e guarda os tokens (`{{tokenCozinha}}`, `{{tokenPortaria}}`, `{{tokenAluno}}`).
   - **2. Cozinha - Preparar o dia** — cria o cardápio do dia e um bloco de horário (o bloco é
     gerado com horário "agora + 20 min", via *pre-request script*, pra nunca estar encerrado
     quando você testar). Guarda `{{blocoId}}`.
   - **3. Aluno** — consulta cardápio/blocos, reserva (guarda `{{codigoReserva}}`), testa o limite
     de uma reserva por dia (RF006).
   - **4. Portaria** — valida e confirma o código (check-in).
   - **5. Cozinha - Acompanhamento** — ocupação, encaixes, indicadores, cancela a reserva de teste
     e por último zera o dia.

---

## CRUD do cardápio

Autenticação das rotas da cozinha: login de um usuário COZINHA (header `Authorization: Bearer <token>`, veja a seção de login). As rotas de leitura do aluno são públicas.

| Método | Rota | O que faz |
|---|---|---|
| POST | `/api/cozinha/cardapios` | **Create.** Exige `data` + ao menos um texto (`descricao`, `pratoPrincipal`, `acompanhamento`, `bebida`). Sem `descricao`, ela é montada com os outros campos. Retorna 201; 409 se a data já tem cardápio |
| GET | `/api/cozinha/cardapios` e `/api/aluno/cardapios` | **Read (lista).** Query: `de`, `ate` (YYYY-MM-DD), `ordem` (`asc`/`desc`), `limite` (1–100, padrão 30), `pagina`. Retorna `total`, `pagina`, `limite`, `totalPaginas`, `cardapios` |
| GET | `/api/cozinha/cardapios/:id` | **Read (um).** 404 se não existir |
| GET | `/api/aluno/cardapio?data=` | RF001 (inalterado) |
| PUT | `/api/cozinha/cardapios/:id` | **Update total.** Exige `data` e `descricao`; opcionais ausentes viram `null` |
| PATCH | `/api/cozinha/cardapios/:id` | **Update parcial.** Só altera o que for enviado; `null` ou `""` limpa um campo opcional; `descricao` não pode ser limpa; `data` pode mudar (409 se já usada) |
| DELETE | `/api/cozinha/cardapios/:id` | **Delete.** Se houver reservas vinculadas responde 409 com `detalhes.reservasVinculadas`. Com `?forcar=true` apaga o cardápio e, em cascata, as reservas e check-ins |
| PUT | `/api/cozinha/cardapio` | Legado (RF020): cria/edita por data; campo ausente mantém o valor atual |

Erros: 400 (validação), 401 (senha), 404 (não encontrado), 409 (conflito). Corpo: `{ "status": "ERRO", "mensagem": "..." }`.

Mudança de formato: a coluna `data` agora é devolvida como `"YYYY-MM-DD"` (antes saía como timestamp ISO, o que podia mostrar o dia anterior por causa do fuso).

No Postman, a pasta **6. Cardapio (CRUD)** roda o ciclo completo (usa datas aleatórias de 2099 e se limpa no final).

---

## CRUD de blocos de horário

Blocos são os turnos reutilizados todo dia (ex.: "11h–11h15", 40 vagas). Rotas da cozinha (login COZINHA, header `Authorization: Bearer <token>`):

| Método | Rota | O que faz |
|---|---|---|
| POST | `/api/cozinha/blocos-horario` | **Create.** Exige `titulo`, `horarioInicio`, `horarioFim` (`HH:MM` ou `HH:MM:SS`), `capacidadeMaxima` (inteiro 1–10000). `ativo` opcional (padrão `true`). Fim deve ser depois do início |
| GET | `/api/cozinha/blocos-horario` | **Read (lista)**, ordenada por horário. Filtro opcional `?ativo=true` ou `?ativo=false` |
| GET | `/api/cozinha/blocos-horario/:id` | **Read (um).** 404 se não existir |
| PUT | `/api/cozinha/blocos-horario/:id` | **Update total.** Exige os 4 campos; `ativo` ausente volta para `true` |
| PATCH | `/api/cozinha/blocos-horario/:id` | **Update parcial.** Só altera o que for enviado; o intervalo de horário é revalidado contra os valores atuais. `{ "ativo": false }` desativa o bloco |
| DELETE | `/api/cozinha/blocos-horario/:id` | **Delete.** Se já houve reservas nesse bloco (qualquer dia) responde 409 com `detalhes.reservasVinculadas`; nesse caso use o PATCH para desativar |

Bloco inativo some da grade do dia (`GET /api/aluno/blocos?data=`), mas as reservas antigas continuam intactas. Os endpoints antigos `POST /api/cozinha/configuracao` e `GET /api/cozinha/blocos?data=` continuam funcionando.

No Postman, a pasta **7. Blocos de horario (CRUD)** executa o ciclo completo e se limpa no final. O caso de 409 no DELETE (bloco com reservas) deve ser testado à mão: faça uma reserva no bloco e tente excluí-lo.

---

## CRUD de usuários

Gestão de usuários pela cozinha (login COZINHA, header `Authorization: Bearer <token>`). A senha é guardada com hash (bcrypt) e **nunca** aparece nas respostas.

| Método | Rota | O que faz |
|---|---|---|
| POST | `/api/cozinha/usuarios` | **Create.** Exige `nome`, `email` e `senha` (6 a 72 caracteres). `tipo` opcional: `ALUNO` (padrão), `COZINHA` ou `PORTARIA`. 409 se o e-mail já existe |
| GET | `/api/cozinha/usuarios` | **Read (lista).** Query: `tipo`, `busca` (trecho de nome ou e-mail), `pagina`, `limite` (1–100, padrão 30). Retorna `total`, `pagina`, `limite`, `totalPaginas`, `usuarios` |
| GET | `/api/cozinha/usuarios/:id` | **Read (um).** 404 se não existir |
| PUT | `/api/cozinha/usuarios/:id` | **Update total.** Exige `nome`, `email` e `tipo`; a `senha` só muda se for enviada |
| PATCH | `/api/cozinha/usuarios/:id` | **Update parcial.** Só altera o que for enviado (inclusive `senha`, para trocar a senha) |
| DELETE | `/api/cozinha/usuarios/:id` | **Delete.** 409 com `detalhes.reservasVinculadas` / `validacoesVinculadas` se o usuário tem reservas ou validou check-ins (histórico preservado) |

`POST /api/auth/login` e `POST /api/auth/registrar` estão descritos na seção de login. A cozinha logada não pode excluir a própria conta (409).

No Postman, a pasta **8. Usuarios (CRUD)** executa o ciclo completo com e-mails novos a cada rodada. O 409 do DELETE (usuário com reservas) deve ser testado à mão: faça uma reserva para o usuário (pasta Aluno) e tente excluí-lo antes de rodar o "Zerar dia", que apaga as reservas.


---

## Login e perfis de acesso

Todos os perfis (ALUNO, COZINHA, PORTARIA) entram com **e-mail e senha**. O login devolve um **token JWT**, que vai no header `Authorization: Bearer <token>` das rotas protegidas. O antigo header `x-cozinha-senha` e a variável `COZINHA_SENHA` **foram removidos**.

### Configuração (`.env`)

| Variável | Para que serve |
|---|---|
| `JWT_SECRET` | Segredo que assina os tokens. Obrigatório em produção; sem ele, em desenvolvimento, os logins expiram a cada reinício do servidor |
| `JWT_EXPIRA` | Validade do token (`8h`, `30m`, `7d`...). Padrão `8h` |
| `SEED_COZINHA_EMAIL` / `SEED_COZINHA_SENHA` / `SEED_COZINHA_NOME` | Conta inicial da cozinha: criada ao subir o servidor **se ainda não existir nenhum usuário COZINHA**. É por ela que você faz o primeiro login e cria os demais usuários. Troque a senha padrão (`ru123456`) em produção |

### Endpoints

| Método | Rota | Quem | O que faz |
|---|---|---|---|
| POST | `/api/auth/login` | público | Body `{ "email", "senha" }`. Devolve `token`, `tipoToken`, `expiraEm` e `usuario`. Credenciais erradas: 401 `Email ou senha invalidos.` (a mesma mensagem para e-mail inexistente e senha errada). O e-mail não diferencia maiúsculas de minúsculas |
| POST | `/api/auth/registrar` | público | Auto-cadastro de **aluno**. Pedir `tipo` COZINHA ou PORTARIA devolve 403 |
| GET | `/api/auth/me` | qualquer perfil logado | Devolve o usuário do token |

Como criar cada perfil:
- **ALUNO:** `POST /api/auth/registrar`.
- **COZINHA e PORTARIA:** a cozinha logada usa `POST /api/cozinha/usuarios` (com `"tipo": "PORTARIA"` ou `"COZINHA"`). A primeira conta COZINHA vem do seed acima.

### Quem acessa o quê

| Área | Perfil exigido |
|---|---|
| `GET /api/aluno/cardapio`, `/cardapios`, `/blocos`, `/blocos/estimativa-espera` | público (sem login) |
| `/api/aluno/reservas`, `/reservas/trocar-bloco`, `/reservas/cancelar` | ALUNO |
| `/api/portaria/*` | PORTARIA ou COZINHA |
| `/api/cozinha/*` | COZINHA |

Respostas: **401** sem token, token inválido/expirado ou usuário do token excluído; **403** perfil sem permissão.

### O que mudou nas rotas existentes

- **Reservas:** o usuário da reserva é sempre o do token; `usuarioId` não é mais necessário no body (se vier diferente do seu, 403). Só o dono da reserva pode trocar o bloco ou cancelar (outro usuário recebe 403).
- **Portaria (`/portaria/confirmar`) e encaixe (`/cozinha/encaixes`):** `validado_por` passa a ser o usuário logado. O campo `validadoPor` do body é ignorado. Em `/cozinha/encaixes`, `usuarioId` continua sendo o aluno que recebe o encaixe.
- O perfil é lido do banco a cada requisição: mudar o `tipo` de alguém ou excluí-lo vale na hora, mesmo com um token antigo.

### Testando no Postman

Rode a pasta **1. Autenticação (e-mail e senha)** primeiro: ela faz login da cozinha (conta do seed, variáveis `emailCozinha`/`senhaCozinha` do ambiente), cria a portaria, loga os 3 perfis e guarda os tokens. As demais pastas usam esses tokens. Se mudar o e-mail/senha do seed no `.env`, ajuste as variáveis do ambiente do Postman.

Limites desta etapa: o token vale até expirar (não há logout nem revogação; trocar a senha não invalida tokens já emitidos) e não há bloqueio por tentativas de login erradas.
