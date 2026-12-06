import { FocusState, PriorityWeight, ScheduleResult, Task } from "./types.js";

export interface UIElements {
  clockDisplay: HTMLElement;
  clearAllBtn: HTMLButtonElement;
  focusSection: HTMLElement;
  formTitle: HTMLElement;
  cancelEditBtn: HTMLButtonElement;
  taskForm: HTMLFormElement;
  editingTaskId: HTMLInputElement;
  taskTitle: HTMLInputElement;
  startTime: HTMLInputElement;
  endTime: HTMLInputElement;
  taskWeight: HTMLInputElement;
  weightButtons: HTMLButtonElement[];
  formError: HTMLElement;
  submitTaskBtn: HTMLButtonElement;
  optimalScoreBadge: HTMLElement;
  rejectedCountBadge: HTMLElement;
  optimalList: HTMLElement;
  rejectedList: HTMLElement;
}

function queryElement<T extends HTMLElement>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) {
    throw new Error(`Elemento obrigatório não encontrado no DOM: ${selector}`);
  }
  return el;
}

export function getUIElements(): UIElements {
  return {
    clockDisplay: queryElement<HTMLElement>("#clockDisplay"),
    clearAllBtn: queryElement<HTMLButtonElement>("#clearAllBtn"),
    focusSection: queryElement<HTMLElement>("#focusSection"),
    formTitle: queryElement<HTMLElement>("#formTitle"),
    cancelEditBtn: queryElement<HTMLButtonElement>("#cancelEditBtn"),
    taskForm: queryElement<HTMLFormElement>("#taskForm"),
    editingTaskId: queryElement<HTMLInputElement>("#editingTaskId"),
    taskTitle: queryElement<HTMLInputElement>("#taskTitle"),
    startTime: queryElement<HTMLInputElement>("#startTime"),
    endTime: queryElement<HTMLInputElement>("#endTime"),
    taskWeight: queryElement<HTMLInputElement>("#taskWeight"),
    weightButtons: Array.from(document.querySelectorAll<HTMLButtonElement>(".weight-btn")),
    formError: queryElement<HTMLElement>("#formError"),
    submitTaskBtn: queryElement<HTMLButtonElement>("#submitTaskBtn"),
    optimalScoreBadge: queryElement<HTMLElement>("#optimalScoreBadge"),
    rejectedCountBadge: queryElement<HTMLElement>("#rejectedCountBadge"),
    optimalList: queryElement<HTMLElement>("#optimalList"),
    rejectedList: queryElement<HTMLElement>("#rejectedList"),
  };
}

export function setSelectedWeight(ui: UIElements, weight: PriorityWeight): void {
  ui.taskWeight.value = String(weight);
  ui.weightButtons.forEach((btn) => {
    const isMatch = Number(btn.dataset.weight) === weight;
    btn.classList.toggle("active", isMatch);
    btn.setAttribute("aria-pressed", String(isMatch));
  });
}

export function showFormError(ui: UIElements, message: string): void {
  ui.formError.textContent = message;
  ui.formError.classList.remove("hidden");
}

export function clearFormError(ui: UIElements): void {
  ui.formError.textContent = "";
  ui.formError.classList.add("hidden");
}

export function populateFormForEdit(ui: UIElements, task: Task): void {
  ui.formTitle.textContent = "Editar Tarefa";
  ui.submitTaskBtn.textContent = "Salvar alterações";
  ui.cancelEditBtn.classList.remove("hidden");
  ui.editingTaskId.value = task.id;
  ui.taskTitle.value = task.title;
  ui.startTime.value = task.startTime;
  ui.endTime.value = task.endTime;
  setSelectedWeight(ui, task.weight);
  clearFormError(ui);
  ui.taskTitle.focus();
}

export function resetFormMode(ui: UIElements): void {
  ui.formTitle.textContent = "Nova Tarefa";
  ui.submitTaskBtn.textContent = "Adicionar à grade";
  ui.cancelEditBtn.classList.add("hidden");
  ui.editingTaskId.value = "";
  ui.taskForm.reset();
  setSelectedWeight(ui, 3);
  clearFormError(ui);
}

export function renderClock(ui: UIElements, now: Date = new Date()): void {
  ui.clockDisplay.textContent = now.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function renderFocusCard(ui: UIElements, focus: FocusState): void {
  if (!focus.task || focus.mode === "empty") {
    ui.focusSection.innerHTML = `
      <div class="focus-top">
        <span class="focus-tag">Foco Agora</span>
      </div>
      <div class="focus-main">
        <div class="focus-title">Nenhuma atividade na grade ainda</div>
        <div class="focus-meta">${focus.detailText}</div>
      </div>
    `;
    return;
  }

  const tagText =
    focus.mode === "in_progress"
      ? "Em andamento agora"
      : focus.mode === "upcoming"
        ? "Próxima tarefa da grade ótima"
        : "Maior prioridade pendente";

  const tagClass = focus.mode === "in_progress" ? "focus-tag active-now" : "focus-tag";
  const progressBar =
    focus.mode === "in_progress" && typeof focus.progressPercent === "number"
      ? `<div class="progress-track" aria-label="Progresso da tarefa atual">
           <div class="progress-fill" style="width: ${Math.max(0, Math.min(100, focus.progressPercent))}%"></div>
         </div>`
      : "";

  ui.focusSection.innerHTML = `
    <div class="focus-top">
      <span class="${tagClass}">${tagText}</span>
      <span class="weight-badge w-${focus.task.weight}">Peso ${focus.task.weight}/5</span>
    </div>
    <div class="focus-main">
      <div class="focus-title">${escapeHtml(focus.task.title)}</div>
      <div class="focus-meta">
        ${focus.task.startTime} – ${focus.task.endTime} · ${escapeHtml(focus.detailText)}
      </div>
    </div>
    ${progressBar}
  `;
}

export function renderScheduleLists(ui: UIElements, schedule: ScheduleResult): void {
  ui.optimalScoreBadge.textContent = `Pontuação total: ${schedule.maxWeight}`;
  ui.rejectedCountBadge.textContent =
    `${schedule.rejectedTasks.length} ${schedule.rejectedTasks.length === 1 ? "tarefa" : "tarefas"}`;

  if (schedule.selectedTasks.length === 0) {
    ui.optimalList.innerHTML = `
      <div class="empty-state">
        Adicione tarefas com horário de início, fim e peso de 1 a 5 para calcular a grade ótima.
      </div>
    `;
  } else {
    ui.optimalList.innerHTML = schedule.selectedTasks
      .map(
        (task) => `
          <article class="task-item ${task.completed ? "completed" : ""}" data-task-id="${task.id}">
            <div class="task-info">
              <div class="task-title-row">
                <span class="task-name">${escapeHtml(task.title)}</span>
                <span class="weight-badge w-${task.weight}">Peso ${task.weight}</span>
              </div>
              <span class="task-time">${task.startTime} – ${task.endTime}</span>
            </div>
            <div class="task-actions">
              <label class="check-label">
                <input type="checkbox" class="toggle-complete" ${task.completed ? "checked" : ""} />
                Feita
              </label>
              <button type="button" class="btn btn-sm btn-ghost edit-task-btn">Editar</button>
              <button type="button" class="btn btn-sm btn-ghost delete-task-btn">Excluir</button>
            </div>
          </article>
        `
      )
      .join("");
  }

  if (schedule.rejectedTasks.length === 0) {
    ui.rejectedList.innerHTML = `
      <div class="empty-state">Nenhum conflito de horário detectado.</div>
    `;
  } else {
    ui.rejectedList.innerHTML = schedule.rejectedTasks
      .map(({ task, conflictingWith }) => {
        const names = conflictingWith.map((c) => c.title).join(", ");
        const conflictText = names
          ? `Conflita com seleção de maior pontuação (${escapeHtml(names)})`
          : "Superada por combinação de maior peso total";

        return `
          <article class="task-item rejected ${task.completed ? "completed" : ""}" data-task-id="${task.id}">
            <div class="task-info">
              <div class="task-title-row">
                <span class="task-name">${escapeHtml(task.title)}</span>
                <span class="weight-badge w-${task.weight}">Peso ${task.weight}</span>
              </div>
              <span class="task-time">${task.startTime} – ${task.endTime}</span>
              <span class="conflict-reason">${conflictText}</span>
            </div>
            <div class="task-actions">
              <button type="button" class="btn btn-sm btn-ghost edit-task-btn">Editar</button>
              <button type="button" class="btn btn-sm btn-ghost delete-task-btn">Excluir</button>
            </div>
          </article>
        `;
      })
      .join("");
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
