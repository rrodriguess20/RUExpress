# RU Express - Backend (Esqueleto da API)

> **Status desta etapa:** apenas o **esqueleto da API** está implementado. Rotas, middlewares e
> controllers existem e funcionam de ponta a ponta, mas **nenhuma regra de negócio** foi escrita
> ainda — as camadas de **Aplicação**, **Domínio** e **Infraestrutura** (definidas na arquitetura
> do projeto) ainda não existem neste código. Cada endpoint válido apenas confirma que recebeu a
> requisição e devolve `{ "status": "OK", ... }`, ecoando os dados enviados.
>
> Isso permite testar e validar no Postman que todas as rotas, a autenticação da cozinha (RF012)
> e a validação de campos obrigatórios estão funcionando **antes** de implementar a lógica real.

## Como rodar

```bash
cd backend
npm install
cp .env.example .env
npm start
```

O terminal deve mostrar:
```
Servidor RU Express (esqueleto da API) rodando em http://localhost:3000
```

## O que foi corrigido nesta reorganização

- **`src/config/index.js`** (novo, mínimo) — porta, senha da cozinha e CORS, lidos do `.env`.
- **`src/presentation/utils/respostaPadrao.js`** (novo) — helper usado por todos os controllers
  para devolver a resposta `OK` padronizada.
- **Controllers** — reescritos para não depender de nenhum `Service`. Cada método só valida que
  chegou até ali e devolve o `OK` com os dados recebidos.
- **`authMiddleware.js`** — simplificado para comparar o header `x-cozinha-senha` diretamente com
  `COZINHA_SENHA` do `.env` (sem hash ainda — isso entra quando a Infraestrutura for implementada).
- **`validacao.js`** (novo middleware) — confere se os campos obrigatórios de cada rota foram
  enviados (`400` se faltar algo), para o Postman já mostrar erros de contrato desde já.
- **`errorHandler.js`** — simplificado (sem depender de erros de domínio que ainda não existem);
  adicionado um `notFound` para rotas inexistentes responderem `404` em JSON.
- **`app.js` / `server.js`** — reescritos para montar os controllers diretamente.

## Como testar com o Postman

1. Suba o servidor (`npm start`).
2. Importe os dois arquivos da pasta `postman/`:
   - `RU-Express-API.postman_collection.json`
   - `RU-Express-Local.postman_environment.json`
3. Selecione o ambiente **"RU Express - Local"** no Postman.
4. Rode os requests na ordem das pastas (**0 → 3**). Como não há regra de negócio ainda, **não
   existe ordem obrigatória de dependência** entre os endpoints (diferente de quando o domínio for
   implementado) — pode rodar cada um isoladamente ou usar **Run collection** para rodar tudo de
   uma vez.
5. Toda resposta de sucesso tem o formato:
   ```json
   {
     "status": "OK",
     "rf": "RF004-RF007",
     "mensagem": "Endpoint de reserva de bloco esta funcionando.",
     "entradaRecebida": { "data": "2026-09-28", "blocoId": "bloco-1", "nomeAluno": "Ana", "tipoRefeicao": "almoco" }
   }
   ```
   Isso comprova que a rota, a validação de entrada e o formato de saída do endpoint estão corretos.

### O que já é validado de verdade

- **RF012 (senha da cozinha)**: rotas de `/api/cozinha/*` e `/api/portaria/*` retornam `401` sem o
  header `x-cozinha-senha` ou com senha errada, e só passam com a senha certa (`COZINHA_SENHA` do
  `.env`, padrão `ru123`).
- **Validação de campos obrigatórios**: qualquer requisição sem os campos que o endpoint espera
  (ex.: `data`, `blocoId`) retorna `400` com a lista do que falta.
- **Rota inexistente**: retorna `404` em JSON, não um HTML de erro do Express.

### O que ainda é placeholder (de propósito)

- Não existe persistência: os dados enviados não são salvos em lugar nenhum.
- Não existe checagem de regra de negócio (bloco lotado, reserva duplicada, janela de horário
  etc.) — isso é responsabilidade das camadas de Domínio/Aplicação, que serão implementadas nas
  próximas etapas.
- O `codigo` de uma reserva, QR Code, WebSocket em tempo real etc. ainda não são gerados.

## Endpoints disponíveis

| Perfil | Método | Rota | RF |
|---|---|---|---|
| Aluno | GET | `/api/aluno/cardapio?data=` | RF001 |
| Aluno | GET | `/api/aluno/blocos?data=` | RF002/RF003 |
| Aluno | GET | `/api/aluno/blocos/estimativa-espera?data=&blocoId=` | RF011 |
| Aluno | POST | `/api/aluno/reservas` | RF004-RF007 |
| Aluno | PUT | `/api/aluno/reservas/trocar-bloco` | RF009 |
| Aluno | POST | `/api/aluno/reservas/cancelar` | RF010 |
| Cozinha | POST | `/api/auth/login` | RF012 |
| Cozinha | PUT | `/api/cozinha/cardapio` | RF020 |
| Cozinha | POST | `/api/cozinha/configuracao` | RF021 |
| Cozinha | GET | `/api/cozinha/blocos` | RF017 |
| Cozinha | GET | `/api/cozinha/encaixes` | RF018 |
| Cozinha/Portaria | POST | `/api/cozinha/encaixes` | RF019 |
| Cozinha | POST | `/api/cozinha/zerar-dia` | RF022 |
| Cozinha | GET | `/api/cozinha/indicadores` | RF023 |
| Portaria | POST | `/api/portaria/validar` | RF013/RF014/RF015 |
| Portaria | POST | `/api/portaria/confirmar` | RF016 |

Rotas de `cozinha` e `portaria` exigem o header `x-cozinha-senha`.

Requisitos funcionais (casos de uso)

	Aluno
		[RF001] - Exibir o cardápio do dia
		[RF002] - Exibir a grade de blocos do dia com horário e vagas restantes por bloco.
		[RF003] - Visualizar estado de cada bloco
		[RF004] - Permitir reservar um bloco informando nome e tipo de refeição
		[RF005] - Impedir reserva em bloco lotado ou já encerrado
		[RF006] - Limitar o aluno a uma reserva ativa por dia de serviço
		[RF007] - Gerar e exibir passe com QR Code contendo o código única da reserva
		[RF008] - Exibir contagem regressiva até a janela e o intervalo de entrada válido
		[RF009] - Permitir trocar de bloco enquanto houver vaga e o bloco não estiver encerrado
		[RF010] - Permitir cancelar a reserva
		[RF011] - Estimar o tempo de espera pela ocupação do bloco

	Portaria / Cozinha
		[RF012] - Exigir senha para acessar o painel da cozinha.
		[RF013] - Permissão da câmera para ler QR Code.
		[RF014] - Aceitar entrada manual do código gerado.
		[RF015] - Responder validação do código com estado do código / QR Code.
		[RF016] - Ao liberar aluno, marcar como confirmado
		[RF017] - Exibir a ocupação em tempo real de cada bloco
		[RF018] - Contabilizar encaixes disponíveis a partir de janelas encerradas
		[RF019] - Permitir conceder encaixe
		[RF020] - Editar o cardápio do dia, incluindo opção vegetariana
		[RF021] - Editar horário de abertura, duração do bloco, quantidade de blocos e vagas por bloco
		[RF022] - Zerar / Limpeza do dia
		[RF023] - Exibir indicadores agregados do dia: total reservado, total validade e encaixes
