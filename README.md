<p align="center">
  <img styles="border-radius: 20px;" src="./docs/assets/logo.jpeg" alt="Logo RU Express" width="140"/>
</p>

<h1 align="center">RU Express</h1>

<p align="center">
  Sistema web e mobile para agendamento de acesso, controle de fluxo e monitoramento de refeições em Restaurantes Universitários.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/status-em%20desenvolvimento-E19823" />
  <img src="https://img.shields.io/badge/arquitetura-cliente--servidor%20%2B%20camadas-465A2C" />
  <img src="https://img.shields.io/badge/licen%C3%A7a-MIT-7B8F3A" />
</p>

---

## 📋 Sobre o projeto

O **RU Express** é uma solução idealizada pela **APS Tech Ltda.** para otimizar a gestão de acesso aos Restaurantes Universitários (RU). O sistema centraliza:

- **Agendamento de acesso** organizado em filas por blocos de horário;
- **Controle de fluxo** (check-in e check-out) nas instalações físicas do restaurante;
- **Contabilização e monitoramento** de refeições servidas.

O objetivo é reduzir o tempo de fila, dar visibilidade ao aluno sobre o cardápio e a ocupação antes de sair de casa, e dar à equipe da cozinha/portaria um painel único para operar o atendimento.

Projeto desenvolvido para a disciplina de Análise e Projeto de Sistemas (IFCE - Aracati).

## ✨ Funcionalidades

**Aluno**
- Consultar o cardápio do dia
- Visualizar a grade de blocos de horário com vagas restantes
- Reservar, trocar ou cancelar um bloco
- Gerar um passe com QR Code e acompanhar a contagem regressiva até a janela de entrada
- Estimativa de tempo de espera com base na ocupação do bloco

**Cozinha / Portaria**
- Acesso ao painel protegido por senha
- Leitura de QR Code (câmera ou entrada manual do código)
- Liberação de acesso e concessão de encaixes
- Edição do cardápio do dia e configuração dos blocos (horário, duração, vagas)
- Indicadores agregados do dia (total reservado, total validado, encaixes)

## 🏗️ Arquitetura

O sistema segue o modelo **Cliente-Servidor** (aplicação web/mobile como cliente, back-end centralizado via API), com o servidor organizado internamente em **Arquitetura em Camadas**:

```
Cliente Aluno ─┐
Cliente Cozinha ─┼──▶  Apresentação (MVC — API REST / WebSocket)
Cliente Portaria ┘             │
                                ▼
                          Aplicação (casos de uso e serviços)
                                │
                                ▼
                          Domínio (regras de negócio puras)
                                │
                                ▼
                       Infraestrutura (persistência e integrações)
                                │
                                ▼
                          Banco de Dados (Supabase / PostgreSQL)
```

| Camada | Responsabilidade |
|---|---|
| **Apresentação (MVC)** | Recebe requisições HTTP/WebSocket dos clientes, delega para a Aplicação e devolve a resposta formatada. Não contém regra de negócio. |
| **Aplicação** | Coordena a sequência de passos de cada caso de uso, orquestrando Domínio e Infraestrutura. |
| **Domínio** | Regras de negócio puras (ex.: controle de vagas, elegibilidade de reserva), sem dependência de tecnologia externa. |
| **Infraestrutura** | Fala com o mundo externo: banco de dados, geração de QR Code, hash de senha, comunicação de rede. |

Toda escrita (reservar, cancelar, validar entrada) passa pelo servidor, garantindo transações atômicas em um único ponto e evitando duplicação de regras de negócio entre os diferentes perfis de usuário.

## 🛠️ Tecnologias

| Camada | Tecnologia |
|---|---|
| Frontend (Cliente) | HTML, CSS, JavaScript, [Vite](https://vitejs.dev/) |
| Backend (Servidor) | [Node.js](https://nodejs.org/) |
| Banco de Dados | [Supabase](https://supabase.com/) (PostgreSQL) |

## 🎨 Identidade visual

| Cor | Hex | Uso |
|---|---|---|
| 🟢 Verde Escuro | `#465A2C` | Cor base, elementos estruturais e tipografia |
| 🟢 Verde Médio | `#7B8F3A` | Feedback positivo (confirmações, check-ins) |
| 🟡 Amarelo Envelhecido | `#E19823` | Destaque e chamadas para ação (CTAs) |

## 🚀 Como executar o projeto

> ⚠️ Ajuste os comandos abaixo conforme a estrutura final de pastas e scripts do repositório.

### Pré-requisitos
- [Node.js](https://nodejs.org/) (versão 18 ou superior)
- Uma conta e projeto criados no [Supabase](https://supabase.com/)

### Clonando o repositório
```bash
git clone https://github.com/<sua-organizacao>/ru-express.git
cd ru-express
```

### Backend
```bash
cd backend
npm install
cp .env.example .env   # preencha com suas credenciais do Supabase
npm run dev
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

## 📁 Estrutura do projeto

```
ru-express/
├── backend/          # API Node.js (Apresentação, Aplicação, Domínio, Infraestrutura)
├── frontend/         # Cliente web (HTML, CSS, JS + Vite)
├── docs/             # Documentação e artefatos do projeto (requisitos, arquitetura, diagramas)
└── README.md
```

## 👥 Equipe

| Nome |
|---|
| Joaquim Cabral |
| Josué Rocha |
| Kildery Rodrigues |
| Pedro Lucas |
| Rebeca Rodrigues |

## 📄 Licença

Este projeto é distribuído sob a licença MIT. Veja o arquivo [LICENSE](./LICENSE) para mais detalhes.
