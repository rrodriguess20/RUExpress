# feat/cozinha-usuarios-expiracao-entrada

Resumo das mudanças deste commit no RU Express.

## 1. Criação de usuários pela cozinha

A cozinha passou a criar contas pelo painel, em uma nova aba **Usuários**.

- **Um usuário:** formulário com nome, e-mail, senha (vazia = `ru123456`) e perfil (Aluno, Portaria ou Cozinha). Usa o `POST /api/cozinha/usuarios` que já existia.
- **Vários usuários por arquivo `.txt`:** novo endpoint `POST /api/cozinha/usuarios/importar`.
  - Formato: cada usuário é um item, separado por `;` ou quebra de linha. E-mail e senha ficam separados por ` - `.
    - Com senha: `teste@aluno.ifce.edu.br - ru123456; teste2@aluno.ifce.edu.br - ru123456;`
    - Sem senha (usa `ru123456`): `teste@aluno.ifce.edu.br; teste2@aluno.ifce.edu.br;`
  - Cada item é criado separadamente: um erro (e-mail inválido, já cadastrado, senha curta) não impede os outros. A resposta traz `criados`, `erros` (item, texto e motivo) e `senhaPadraoAplicada`.
  - Limite de 500 itens por arquivo. O corpo da requisição aceita até 1 MB.
  - Nome provisório: como o `.txt` não traz nome, ele sai da parte do e-mail antes do `@` (`joao.silva@...` vira "Joao Silva").
- Regra do formato em `backend/src/domain/importacaoUsuarios.js`.
- Arquivo de exemplo: `backend/test/exemplo-usuarios.txt`.

**Se o formato mudar:** atualizar `importacaoUsuarios.js`, os testes em `backend/test/importacaoUsuarios.test.js`, o exemplo na tela e a seção da documentação da API.

## 2. Expiração e regra de entrada

Antes, a portaria aceitava o QR de uma reserva mesmo depois do fim do bloco, e nada marcava as reservas vencidas.

- **Entrada só durante o horário do bloco** (do `horario_inicio` até o `horario_fim`, no dia de serviço):
  - Antes do início: motivo `bloco_nao_iniciado`.
  - Depois do fim: motivo `reserva_expirada`.
- **Expiração automática:** ao validar, consultar ou agir sobre reservas, as reservas `CONFIRMADA` cujo bloco já terminou viram `EXPIRADA`. Expiradas não aparecem como passe, não contam como ocupação e não podem ser canceladas nem trocadas.
- **Novo status `EXPIRADA`** (migration 009), mostrado como "Expirada" no histórico do aluno e com filtro próprio na cozinha.
- **Entrada registrada → `UTILIZADA`:** quando a portaria libera a entrada (ou a cozinha concede um encaixe), a reserva vira `UTILIZADA`.
- **Utilizada continua válida** para o passe do dia, para a ocupação do bloco, para os indicadores e para a regra de uma reserva por dia.
- **Cancelar e reagendar bloqueados** depois da entrada registrada: a API responde 409 e a Home esconde os botões, mostrando "Entrada registrada. Não é possível cancelar nem reagendar esta refeição.".
- **Entrada registrada no passe:** `GET /api/aluno/reservas/minha` devolve `entradaRegistrada`.

## 3. Reservas da cozinha

- Ordenação da lista de reservas da cozinha pela **mais recente** (data de criação, do mais novo para o mais antigo). Antes ordenava por dia e horário crescente.
- Filtros e paginação já existentes continuam funcionando. O filtro de status ganhou `EXPIRADA` e `UTILIZADA`.
- Ajuste de layout: os campos dos filtros não estouram mais o cartão.

## 4. Cozinha: salvar cardápio

- O botão **Salvar cardápio** mostrava a confirmação e a apagava na sequência, porque a recarga do cardápio escondia a mensagem. Agora o cardápio é recarregado antes e a confirmação fica visível. O botão também fica desabilitado durante o envio.

## 5. Aluno: reagendar e cancelar

- Na Home, o cartão da reserva tem os botões **Reagendar** e **Cancelar reserva**.
  - Cancelar pede confirmação e chama `POST /api/aluno/reservas/cancelar`.
  - Reagendar abre a lista de horários do dia que ainda aceitam reserva (com vagas, sem o bloco atual) e chama `PUT /api/aluno/reservas/trocar-bloco`.
- Removido o "E" fixo do cabeçalho da Home.

## 6. Backend: outras mudanças nesta branch

- Validação de IDs (`blocoId`, `usuarioId`, `novoBlocoId`) como inteiros positivos, com 400.
- Não é possível cancelar nem trocar depois do fim do bloco, nem cancelar uma reserva já cancelada (409).
- Dependência `express-rate-limit` para limitar login e cadastro (30 requisições por IP a cada 15 minutos).
- Script `npm test` com os testes de `backend/test/`.

## 7. Migrations a rodar no Supabase

Rodar na ordem, se ainda não estiverem aplicadas:

| Migration | O que faz |
| --- | --- |
| `005_configuracoes_reserva.sql` | Tabela `configuracoes` (antecedência das reservas) |
| `006_cardapio_vegetariano.sql` | Coluna `opcao_vegetariana` no cardápio |
| `007_tokens_revogados.sql` | Tabela `tokens_revogados` (logout). Invalida os tokens antigos |
| `008_email_minusculo_unico.sql` | E-mails em minúsculas e índice único em `lower(email)` |
| `009_status_reserva_expirada.sql` | Novo valor `EXPIRADA` no enum de status. **Obrigatória antes de usar esta branch** |
| `010_reservas_utilizadas.sql` | Corrige reservas com entrada registrada para `UTILIZADA` |

## 8. Testes realizados

- `npm test` no backend: 20 testes unitários (formato da importação e regra de horário). Todos passam.
- Teste de regressão da API com banco em memória: 42 verificações, todas passando.
- Consultas e migrations 007 a 010 verificadas no banco dentro de transações que foram desfeitas.
- Não foram testados no navegador: a tela de importação e o fluxo de expiração pelo horário real.

## 9. Pendências conhecidas

- Decisão de matrícula: o login usa apenas e-mail. Depende da equipe.
- Link "Esqueceu sua senha?" ainda não tem função.
- Histórico do aluno continua ordenado por dia, não pela data de criação.
