# RU Express - Backend (conectado ao Supabase/Postgres)

> **Status desta etapa:** a API agora faz **consultas reais** ao Postgres (Supabase) através da
> camada `src/infrastructure/repositories/`. As regras de negócio essenciais (RF004-RF010,
> RF012-RF023) estão implementadas diretamente nos controllers por enquanto — ainda não há uma
> separação formal em camadas de Domínio/Aplicação (isso pode ser extraído depois sem mudar o
> contrato da API).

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
   - **1. Autenticação e Usuários** — cria um usuário e testa o login (guarda `{{usuarioId}}`).
   - **2. Cozinha - Preparar o dia** — cria o cardápio do dia e um bloco de horário (o bloco é
     gerado com horário "agora + 20 min", via *pre-request script*, pra nunca estar encerrado
     quando você testar). Guarda `{{blocoId}}`.
   - **3. Aluno** — consulta cardápio/blocos, reserva (guarda `{{codigoReserva}}`), testa o limite
     de uma reserva por dia (RF006).
   - **4. Portaria** — valida e confirma o código (check-in).
   - **5. Cozinha - Acompanhamento** — ocupação, encaixes, indicadores, cancela a reserva de teste
     e por último zera o dia.
4. Rode tudo de uma vez com **Run collection**, ou peça pra eu rodar via `newman` se quiser ver o
   relatório antes.