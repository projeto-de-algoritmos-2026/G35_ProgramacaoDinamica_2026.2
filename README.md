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

Sempre que a lista de tarefas é atualizada, o sistema executa o algoritmo de **Weighted Interval Scheduling** em tempo $O(n \log n)$ para calcular o subconjunto ótimo de atividades **sem sobreposição** que maximiza a pontuação total do dia. Além disso, o sistema destaca em tempo real a tarefa mais urgente ou em andamento com base no relógio atual.

---

## 🧠 Fundamentos do Algoritmo

Dado um conjunto de $n$ intervalos $I = \{1, 2, \dots, n\}$, onde cada intervalo $j$ possui início $s_j$, término $f_j$ e peso $w_j \in \{1, 2, 3, 4, 5\}$:

1. **Ordenação:** Os intervalos são ordenados de forma crescente pelo tempo de término ($f_1 \le f_2 \le \dots \le f_n$).
2. **Predecessor Compatível $p(j)$:** Para cada intervalo $j$, utiliza-se **Busca Binária** para encontrar o maior índice $i < j$ tal que $f_i \le s_j$ (ou $0$, caso não exista).
3. **Recorrência de Programação Dinâmica:**
   $$DP[j] = \max\Big(w_j + DP[p(j)], \; DP[j - 1]\Big)$$
   Com caso base $DP[0] = 0$.
4. **Reconstrução da Solução (Traceback):** Percorre-se a tabela $DP$ de $n$ até $1$ verificando se $w_j + DP[p(j)] \ge DP[j - 1]$ para identificar exatamente quais tarefas compõem a **Grade Ótima** e quais foram descartadas por conflito.

---

## 🛠️ Stack Tecnológica

- **Estrutura & Estilo:** HTML5 Semântico + CSS3 Moderno (Variáveis CSS, Flexbox/Grid, Dark Mode) ou Tailwind CSS.
- **Lógica & Algoritmo:** TypeScript puro modularizado (`ES Modules`).
- **Persistência:** `localStorage` do navegador + funcionalidade de Exportar/Importar backup em `.json`.
- **Visualização:** Timeline interativa em CSS Grid/Canvas + inspetor visual da tabela $DP[]$.

---

## 📁 Estrutura de Pastas

```text
chronos-dp/
├── index.html              # Estrutura principal da interface
├── tsconfig.json           # Configuração do compilador TypeScript
├── css/
│   └── styles.css          # Design system, temas, cards e timeline
├── src/
│   ├── app.ts              # Controlador principal, validação e eventos da UI
│   ├── types.ts            # Definições de tipos e interfaces da aplicação
│   ├── ui.ts               # Renderização do card de foco, formulário e listas
│   ├── scheduler.ts        # Implementação do Weighted Interval Scheduling + Traceback
│   └── storage.ts          # Persistência no localStorage e Import/Export JSON
├── dist/                   # Arquivos JavaScript compilados pelo tsc (gerado na build)
└── README.md               # Documentação do projeto
