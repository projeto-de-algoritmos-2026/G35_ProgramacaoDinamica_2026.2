# ChronosDP — Otimizador Inteligente de Grade e Tarefas

Aplicação web moderna para planejamento de atividades com resolução automática de conflitos de horário utilizando o algoritmo de **Programação Dinâmica: Weighted Interval Scheduling** (Agendamento de Intervalos Ponderados).

---

## 👥 Autores

| Nome Completo | Matrícula |
| :--- | :--- |
| **Carlos Henrique de Paiva Munis** | `221022480` |
| **Vinícius Araújo Oliveira** | `241025425` |

---

## 🎯 Sobre o Projeto

No dia a dia, é comum acumular compromissos, reuniões e tarefas que disputam os mesmos horários, mas possuem níveis de importância diferentes. O **ChronosDP** resolve esse problema permitindo que o usuário cadastre atividades com **horário de início**, **horário de término** e **peso de prioridade (1 a 5)**.

Sempre que a lista de tarefas é atualizada, o sistema executa o algoritmo de **Weighted Interval Scheduling** em tempo $O(n \log n)$ para calcular o subconjunto ótimo de atividades **sem sobreposição** que maximiza a pontuação total do dia. Além disso, o sistema destaca em tempo real a tarefa mais urgente ou em andamento com base no relógio atual e oferece um **Inspetor Didático da Tabela DP** passo a passo.

---

## 🧠 Fundamentos do Algoritmo

Dado um conjunto de $n$ intervalos $I = \{1, 2, \dots, n\}$, onde cada intervalo $j$ possui início $s_j$, término $f_j$ e peso $w_j \in \{1, 2, 3, 4, 5\}$:

1. **Ordenação ($O(n \log n)$):** Os intervalos são ordenados de forma crescente pelo tempo de término ($f_1 \le f_2 \le \dots \le f_n$).
2. **Predecessor Compatível $p(j)$ ($O(n \log n)$):** Para cada intervalo $j$, utiliza-se **Busca Binária** para encontrar o maior índice $i < j$ tal que $f_i \le s_j$ (ou $0$, caso não exista). Intervalos colados (ex.: `10:00–11:00` e `11:00–12:00`) são tratados como compatíveis.
3. **Recorrência de Programação Dinâmica ($O(n)$):**
   $$DP[j] = \max\Big(w_j + DP[p(j)], \; DP[j - 1]\Big)$$
   Com caso base $DP[0] = 0$.
4. **Reconstrução da Solução — Traceback ($O(n)$):** Percorre-se a tabela $DP$ iterativamente de $n$ até $1$ verificando se $w_j + DP[p(j)] \ge DP[j - 1]$ para identificar exatamente quais tarefas compõem a **Grade Ótima** e quais foram descartadas por conflito.

---

## ✨ Funcionalidades

- **Otimização Automática ($O(n \log n)$):** Cálculo exato da Grade Ótima e identificação das tarefas conflitantes com a justificativa do conflito.
- **Painel "Foco Agora":** Mostra a tarefa em andamento com barra de progresso em tempo real, a próxima atividade da grade ótima ou o maior peso pendente do dia.
- **Timeline Visual do Dia:** Linha do tempo gráfica (`06:00`–`23:59`, com expansão automática se houver atividades na madrugada) posicionando blocos proporcionalmente à duração e separando visualmente tarefas aprovadas e conflitantes em faixas sem sobreposição.
- **Persistência, Cenário de Teste e JSON:** Salvamento automático em `localStorage`, botão para carregar cenário de exemplo com 8 tarefas e exportação/importação da agenda em `.json`.
- **Modo Didático — Inspetor da Tabela DP:** Drawer interativo que exibe os intervalos ordenados por término, os valores de $p(j)$, a fórmula substituída passo a passo ($w_j + DP[p(j)]$ vs. $DP[j - 1]$) e a reconstrução final (*traceback*).
- **Controles de Conclusão, Filtros e Edição Rápida:** Checkbox de conclusão com contador (`concluídas/total`), filtros por status (`Todas`, `Pendentes`, `Concluídas`) e peso (`1` a `5`), edição rápida inline de horários e confirmação segura ao limpar toda a grade.
- **UX Responsiva e Atalhos de Teclado:** Layout adaptado para desktop, tablet e mobile, estados vazios orientativos e atalhos (`Enter`, `N`, `D`, `←`/`→`, `Alt+1..5`, `Esc`).

---

## 🛠️ Stack Tecnológica

- **Estrutura & Estilo:** HTML5 Semântico + CSS3 Moderno (Variáveis CSS, Flexbox/Grid, Dark Mode responsivo).
- **Lógica & Algoritmo:** TypeScript estrito (`strict: true`) modularizado em ES Modules.
- **Persistência & Backup:** `localStorage` do navegador (`chronosdp.tasks.v1`) + exportação e importação em `.json`.
- **Testes Automatizados:** Node.js Test Runner nativo (`node:test` + `node:assert/strict`) com 33 testes em 9 suítes, incluindo validação contra oráculo de força bruta $O(2^n)$.
- **Deploy:** GitHub Actions para **GitHub Pages** e configuração pronta para **Vercel**.

---

## 📸 Capturas de Tela

### Tela Principal — Painel "Foco Agora", Formulário e Grade Ótima
![Tela principal do ChronosDP](./docs/tela-principal.jpg)

### Timeline Visual do Dia (Aprovadas vs. Conflitantes)
![Timeline visual do ChronosDP](./docs/timeline.png)

### Modo Didático — Inspetor da Tabela DP Passo a Passo
![Inspetor da Tabela DP do ChronosDP](./docs/inspetor-dp.jpg)

---

## 📁 Estrutura de Pastas

```text
G35_ProgramacaoDinamica_2026.2/
├── .github/
│   └── workflows/
│       └── deploy-pages.yml  # CI/CD: typecheck, testes, build e deploy no GitHub Pages
├── css/
│   └── styles.css            # Design system Dark Mode, cards, drawer DP e responsividade
├── docs/
│   ├── tela-principal.jpg    # Print da visão principal (Foco Agora, formulário e grade ótima)
│   ├── timeline.png          # Print da timeline visual do dia
│   └── inspetor-dp.jpg       # Print do modal didático Inspetor da Tabela DP
├── src/
│   ├── app.ts                # Controlador principal, eventos, atalhos e estado da UI
│   ├── datasets.ts           # Cenário de exemplo pré-definido (8 tarefas com conflitos WIS)
│   ├── filters.ts            # Filtros por status/peso e estatísticas de conclusão
│   ├── scheduler.ts          # Weighted Interval Scheduling (Ordenação, p(j), DP, Traceback)
│   ├── storage.ts            # Persistência em localStorage e exportação/importação JSON
│   ├── time.ts               # Conversão HH:MM <-> minutos e validação de intervalos/pesos
│   ├── timeline.ts           # Cálculo de layout proporcional e faixas da timeline diária
│   ├── types.ts              # Definições de tipos e interfaces de domínio
│   └── ui.ts                 # Renderização do foco, listas, timeline e inspetor DP
├── tests/
│   ├── filters.test.ts       # Testes unitários dos filtros e estatísticas
│   ├── scheduler.test.ts     # Testes de borda, DP vs guloso, inspetor DP e força bruta
│   ├── storage.test.ts       # Testes de localStorage, datasets e importação/exportação JSON
│   ├── time.test.ts          # Testes de conversão e validação de horários/pesos
│   └── timeline.test.ts      # Testes de proporção e empacotamento de faixas da timeline
├── index.html                # Estrutura principal da aplicação
├── package.json              # Scripts de build, typecheck e testes
├── tsconfig.json             # Configuração do compilador TypeScript (build -> dist/)
├── tsconfig.test.json        # Configuração TypeScript para execução dos testes
├── vercel.json               # Configuração de deploy estático na Vercel
└── README.md                 # Documentação do projeto
```

---

## 🚀 Como Executar Localmente

Pré-requisito: **Node.js 20+** (com `npm`).

```bash
# 1. Instalar dependências de desenvolvimento (TypeScript e tipos do Node)
npm install

# 2. Compilar TypeScript (src/ -> dist/)
npm run build

# 3. Executar verificação de tipos e suíte de testes unitários
npm run typecheck
npm test

# 4. Servir a aplicação localmente (ES Modules exigem servidor HTTP)
npx serve .
# ou com Python:
# python -m http.server 8000
```

Abra o endereço exibido (ex.: `http://localhost:8000`) no navegador.

---

## ⌨️ Atalhos de Teclado

| Atalho | Ação |
| :--- | :--- |
| `Enter` | Adiciona/salva tarefa no formulário ou na edição rápida de horário |
| `N` ou `/` | Foca o campo de título para cadastrar uma nova tarefa |
| `D` | Abre o modal **Inspetor da Tabela DP** |
| `←` / `→` | Navega passo a passo pelo preenchimento da tabela `DP[j]` (com o inspetor aberto) |
| `Alt + 1..5` | Seleciona rapidamente o peso de prioridade (`1` a `5`) |
| `Esc` | Fecha o inspetor DP ou cancela edição / confirmação em andamento |

---

## 🌐 Deploy

### GitHub Pages (Automático)
O workflow [deploy-pages.yml](.github/workflows/deploy-pages.yml) executa `typecheck`, `test` e `build` automaticamente a cada push na branch `main` e publica `index.html`, `css/` e `dist/`.
Para ativar no repositório GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

### Vercel
O arquivo [vercel.json](vercel.json) já está configurado com `buildCommand: "npm run build"`. Basta importar o repositório no painel da Vercel e publicar.
