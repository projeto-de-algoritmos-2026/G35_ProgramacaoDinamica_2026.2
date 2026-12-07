import {
  DpInspectionStep,
  FocusState,
  PriorityWeight,
  ScheduleResult,
  Task,
  TaskFilterState,
} from "./types.js";
import { computeCompletionStats, filterTasks } from "./filters.js";
import { computeTimelineLayout, TimelineBlock } from "./timeline.js";
import { minutesToTime } from "./time.js";

export interface ScheduleListRenderOptions {
  filter: TaskFilterState;
  quickEditTaskId: string | null;
  quickEditError: string | null;
  totalTaskCount: number;
}

export interface UIElements {
  clockDisplay: HTMLElement;
  inspectDpBtn: HTMLButtonElement;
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
  loadSampleBtn: HTMLButtonElement;
  exportJsonBtn: HTMLButtonElement;
  importJsonBtn: HTMLButtonElement;
  importJsonInput: HTMLInputElement;
  optimalCompletionBadge: HTMLElement;
  optimalScoreBadge: HTMLElement;
  statusFilterButtons: HTMLButtonElement[];
  weightFilterSelect: HTMLSelectElement;
  rejectedCountBadge: HTMLElement;
  optimalList: HTMLElement;
  rejectedList: HTMLElement;
  timelineWindowCaption: HTMLElement;
  timelineContainer: HTMLElement;
  dpModalBackdrop: HTMLElement;
  dpModal: HTMLElement;
  closeDpModalBtn: HTMLButtonElement;
  dpStepResetBtn: HTMLButtonElement;
  dpStepPrevBtn: HTMLButtonElement;
  dpStepNextBtn: HTMLButtonElement;
  dpStepAllBtn: HTMLButtonElement;
  dpStepIndicator: HTMLElement;
  dpFormulaBox: HTMLElement;
  dpTableContainer: HTMLElement;
  dpTracebackSummary: HTMLElement;
  statusToast: HTMLElement;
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
    inspectDpBtn: queryElement<HTMLButtonElement>("#inspectDpBtn"),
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
    loadSampleBtn: queryElement<HTMLButtonElement>("#loadSampleBtn"),
    exportJsonBtn: queryElement<HTMLButtonElement>("#exportJsonBtn"),
    importJsonBtn: queryElement<HTMLButtonElement>("#importJsonBtn"),
    importJsonInput: queryElement<HTMLInputElement>("#importJsonInput"),
    optimalCompletionBadge: queryElement<HTMLElement>("#optimalCompletionBadge"),
    optimalScoreBadge: queryElement<HTMLElement>("#optimalScoreBadge"),
    statusFilterButtons: Array.from(
      document.querySelectorAll<HTMLButtonElement>("[data-status-filter]")
    ),
    weightFilterSelect: queryElement<HTMLSelectElement>("#weightFilterSelect"),
    rejectedCountBadge: queryElement<HTMLElement>("#rejectedCountBadge"),
    optimalList: queryElement<HTMLElement>("#optimalList"),
    rejectedList: queryElement<HTMLElement>("#rejectedList"),
    timelineWindowCaption: queryElement<HTMLElement>("#timelineWindowCaption"),
    timelineContainer: queryElement<HTMLElement>("#timelineContainer"),
    dpModalBackdrop: queryElement<HTMLElement>("#dpModalBackdrop"),
    dpModal: queryElement<HTMLElement>("#dpModal"),
    closeDpModalBtn: queryElement<HTMLButtonElement>("#closeDpModalBtn"),
    dpStepResetBtn: queryElement<HTMLButtonElement>("#dpStepResetBtn"),
    dpStepPrevBtn: queryElement<HTMLButtonElement>("#dpStepPrevBtn"),
    dpStepNextBtn: queryElement<HTMLButtonElement>("#dpStepNextBtn"),
    dpStepAllBtn: queryElement<HTMLButtonElement>("#dpStepAllBtn"),
    dpStepIndicator: queryElement<HTMLElement>("#dpStepIndicator"),
    dpFormulaBox: queryElement<HTMLElement>("#dpFormulaBox"),
    dpTableContainer: queryElement<HTMLElement>("#dpTableContainer"),
    dpTracebackSummary: queryElement<HTMLElement>("#dpTracebackSummary"),
    statusToast: queryElement<HTMLElement>("#statusToast"),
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

export function syncFilterControls(ui: UIElements, filter: TaskFilterState): void {
  ui.statusFilterButtons.forEach((btn) => {
    const isMatch = btn.dataset.statusFilter === filter.status;
    btn.classList.toggle("active", isMatch);
    btn.setAttribute("aria-pressed", String(isMatch));
  });
  ui.weightFilterSelect.value = String(filter.weight);
}

export function updateClearAllButton(
  ui: UIElements,
  taskCount: number,
  confirming: boolean
): void {
  ui.clearAllBtn.disabled = taskCount === 0;
  ui.clearAllBtn.classList.toggle("btn-danger-outline", confirming);
  ui.clearAllBtn.classList.toggle("btn-ghost", !confirming);
  ui.clearAllBtn.textContent = confirming ? "Confirmar limpeza?" : "Limpar tudo";
}

export function updateExportButton(ui: UIElements, taskCount: number): void {
  ui.exportJsonBtn.disabled = taskCount === 0;
}

function renderQuickEditSection(task: Task, errorMessage: string | null): string {
  const errorHtml = errorMessage
    ? `<div class="quick-edit-error" role="alert">${escapeHtml(errorMessage)}</div>`
    : "";

  return `
    <div class="quick-edit-row">
      <div class="quick-edit-field">
        <label for="quick-start-${task.id}">Novo início</label>
        <input id="quick-start-${task.id}" type="time" class="quick-start-input" value="${task.startTime}" required />
      </div>
      <div class="quick-edit-field">
        <label for="quick-end-${task.id}">Novo término</label>
        <input id="quick-end-${task.id}" type="time" class="quick-end-input" value="${task.endTime}" required />
      </div>
      <div class="quick-edit-actions">
        <button type="button" class="btn btn-sm btn-primary save-quick-time-btn">Salvar</button>
        <button type="button" class="btn btn-sm btn-ghost cancel-quick-time-btn">Cancelar</button>
      </div>
      ${errorHtml}
    </div>
  `;
}

export function renderScheduleLists(
  ui: UIElements,
  schedule: ScheduleResult,
  options: ScheduleListRenderOptions
): void {
  const stats = computeCompletionStats(schedule.selectedTasks);
  ui.optimalCompletionBadge.textContent = `${stats.completed}/${stats.total} concluídas`;
  ui.optimalScoreBadge.textContent = `Pontuação total: ${schedule.maxWeight}`;
  ui.rejectedCountBadge.textContent =
    `${schedule.rejectedTasks.length} ${schedule.rejectedTasks.length === 1 ? "tarefa" : "tarefas"}`;

  const visibleOptimalTasks = filterTasks(schedule.selectedTasks, options.filter);

  if (schedule.selectedTasks.length === 0) {
    ui.optimalList.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">Sua grade ótima está vazia</p>
        <p class="empty-state-desc">
          Adicione tarefas com horário de início, término e peso de 1 a 5 para calcular automaticamente a melhor combinação sem conflitos.
        </p>
        <div class="empty-state-actions">
          <button type="button" class="btn btn-sm btn-secondary focus-new-task-btn">
            Cadastrar primeira tarefa
          </button>
          <button type="button" class="btn btn-sm btn-ghost load-sample-empty-btn">
            Carregar cenário teste
          </button>
        </div>
      </div>
    `;
  } else if (visibleOptimalTasks.length === 0) {
    const emptyFilterMsg =
      options.filter.status === "completed"
        ? "Nenhuma tarefa da grade ótima foi concluída ainda."
        : options.filter.status === "pending"
          ? "Todas as tarefas filtradas da grade ótima já foram concluídas!"
          : "Nenhuma tarefa da grade ótima corresponde ao peso selecionado.";

    ui.optimalList.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">Nenhum resultado para o filtro atual</p>
        <p class="empty-state-desc">${emptyFilterMsg}</p>
        <button type="button" class="btn btn-sm btn-ghost reset-filters-btn">Limpar filtros</button>
      </div>
    `;
  } else {
    ui.optimalList.innerHTML = visibleOptimalTasks
      .map((task) => {
        const isQuickEditing = options.quickEditTaskId === task.id;
        const quickEditHtml = isQuickEditing
          ? renderQuickEditSection(task, options.quickEditError)
          : "";

        return `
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
              <button type="button" class="btn btn-sm btn-ghost quick-time-btn" aria-expanded="${isQuickEditing}">
                Horário
              </button>
              <button type="button" class="btn btn-sm btn-ghost edit-task-btn">Editar</button>
              <button type="button" class="btn btn-sm btn-ghost delete-task-btn">Excluir</button>
            </div>
            ${quickEditHtml}
          </article>
        `;
      })
      .join("");
  }

  if (schedule.rejectedTasks.length === 0) {
    const emptyTitle =
      options.totalTaskCount === 0
        ? "Nenhuma atividade cadastrada"
        : "Zero conflitos de horário";
    const emptyRejectedMsg =
      options.totalTaskCount === 0
        ? "Quando houver sobreposição entre tarefas, as descartadas aparecerão aqui com a justificativa do conflito."
        : "Todas as atividades cadastradas são compatíveis entre si e entraram na grade ótima.";

    ui.rejectedList.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">${emptyTitle}</p>
        <p class="empty-state-desc">${emptyRejectedMsg}</p>
      </div>
    `;
  } else {
    ui.rejectedList.innerHTML = schedule.rejectedTasks
      .map(({ task, conflictingWith }) => {
        const names = conflictingWith.map((c) => c.title).join(", ");
        const conflictText = names
          ? `Conflita com seleção de maior pontuação (${escapeHtml(names)})`
          : "Superada por combinação de maior peso total";
        const isQuickEditing = options.quickEditTaskId === task.id;
        const quickEditHtml = isQuickEditing
          ? renderQuickEditSection(task, options.quickEditError)
          : "";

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
              <button type="button" class="btn btn-sm btn-ghost quick-time-btn" aria-expanded="${isQuickEditing}">
                Horário
              </button>
              <button type="button" class="btn btn-sm btn-ghost edit-task-btn">Editar</button>
              <button type="button" class="btn btn-sm btn-ghost delete-task-btn">Excluir</button>
            </div>
            ${quickEditHtml}
          </article>
        `;
      })
      .join("");
  }
}

export function setDpModalOpen(ui: UIElements, isOpen: boolean): void {
  ui.dpModalBackdrop.classList.toggle("hidden", !isOpen);
  document.body.style.overflow = isOpen ? "hidden" : "";
  if (isOpen) {
    ui.dpModal.focus();
  }
}

export function renderDpInspector(
  ui: UIElements,
  schedule: ScheduleResult,
  steps: readonly DpInspectionStep[],
  activeStep: number
): void {
  const total = steps.length;
  const clampedStep = Math.max(0, Math.min(activeStep, total));

  ui.dpStepIndicator.textContent = `Passo ${clampedStep} de ${total}`;
  ui.dpStepResetBtn.disabled = total === 0 || clampedStep === 0;
  ui.dpStepPrevBtn.disabled = total === 0 || clampedStep === 0;
  ui.dpStepNextBtn.disabled = total === 0 || clampedStep === total;
  ui.dpStepAllBtn.disabled = total === 0 || clampedStep === total;

  if (total === 0) {
    ui.dpFormulaBox.innerHTML = `
      <strong>Caso base:</strong>
      <span class="dp-formula-code">DP[0] = 0</span>
    `;
    ui.dpTableContainer.innerHTML = `
      <div class="empty-state">
        Cadastre ao menos uma tarefa na grade para inspecionar a ordenação, os valores de p(j) e o preenchimento passo a passo de DP[j].
      </div>
    `;
    ui.dpTracebackSummary.innerHTML = `
      <span>Adicione atividades para visualizar o caminho de reconstrução (<em>traceback</em>).</span>
    `;
    return;
  }

  const currentStep = clampedStep > 0 ? steps[clampedStep - 1] : null;
  const highlightedPredecessor = currentStep ? currentStep.predecessorIndex : -1;

  if (!currentStep) {
    ui.dpFormulaBox.innerHTML = `
      <strong>Inicialização (Caso base j = 0):</strong>
      <span class="dp-formula-code">DP[0] = 0 · Avance com "Próximo passo" ou seta → para preencher DP[1..${total}].</span>
    `;
  } else {
    const predDp = schedule.dpTable[currentStep.predecessorIndex] ?? 0;
    const chosenLabel =
      currentStep.decision === "include"
        ? `Incluir "${escapeHtml(currentStep.task.title)}" (${currentStep.includeValue} ≥ ${currentStep.excludeValue})`
        : `Manter DP[${currentStep.index - 1}] (${currentStep.excludeValue} > ${currentStep.includeValue})`;

    ui.dpFormulaBox.innerHTML = `
      <strong>Passo j = ${currentStep.index} — ${escapeHtml(currentStep.task.title)} (${currentStep.task.startTime}–${currentStep.task.endTime}):</strong>
      <span class="dp-formula-code">
        DP[${currentStep.index}] = max(w${currentStep.index} + DP[p(${currentStep.index})], DP[${currentStep.index - 1}])
        = max(${currentStep.task.weight} + DP[${currentStep.predecessorIndex}], ${currentStep.excludeValue})
        = max(${currentStep.task.weight} + ${predDp}, ${currentStep.excludeValue})
        = ${currentStep.dpValue}
      </span>
      <span class="panel-caption">Decisão local: ${chosenLabel}</span>
    `;
  }

  const baseRowClass =
    clampedStep === 0 ? "is-current" : highlightedPredecessor === 0 ? "is-predecessor" : "";

  const rowsHtml = steps
    .map((step) => {
      const isComputed = step.index <= clampedStep;
      const isCurrent = step.index === clampedStep;
      const isPredecessor = step.index === highlightedPredecessor;
      const rowClasses = [
        isCurrent ? "is-current" : "",
        isPredecessor ? "is-predecessor" : "",
        !isComputed ? "is-future" : "",
      ]
        .filter(Boolean)
        .join(" ");

      const predecessorLabel =
        step.predecessorIndex === 0
          ? "0 (nenhum)"
          : `${step.predecessorIndex} (${escapeHtml(step.predecessorTask?.title ?? "")})`;

      const predDp = schedule.dpTable[step.predecessorIndex] ?? 0;
      const includeExpr = isComputed ? `${step.task.weight} + ${predDp} = ${step.includeValue}` : "—";
      const excludeExpr = isComputed ? `${step.excludeValue}` : "—";
      const dpExpr = isComputed ? `<strong>${step.dpValue}</strong>` : "—";

      let statusHtml = `<span class="dp-status-pill pending">Aguardando</span>`;
      if (clampedStep === total) {
        statusHtml = step.inOptimalSolution
          ? `<span class="dp-status-pill selected">Selecionada</span>`
          : `<span class="dp-status-pill discarded">Descartada</span>`;
      } else if (isComputed) {
        statusHtml =
          step.decision === "include"
            ? `<span class="dp-status-pill selected">Inclui (local)</span>`
            : `<span class="dp-status-pill pending">Mantém DP[${step.index - 1}]</span>`;
      }

      return `
        <tr class="${rowClasses}">
          <td>${step.index}</td>
          <td class="dp-cell-title" title="${escapeHtml(step.task.title)}">${escapeHtml(step.task.title)}</td>
          <td>${step.task.startTime} – ${step.task.endTime}</td>
          <td><span class="weight-badge w-${step.task.weight}">${step.task.weight}</span></td>
          <td>${predecessorLabel}</td>
          <td>${includeExpr}</td>
          <td>${excludeExpr}</td>
          <td>${dpExpr}</td>
          <td>${statusHtml}</td>
        </tr>
      `;
    })
    .join("");

  ui.dpTableContainer.innerHTML = `
    <table class="dp-table">
      <thead>
        <tr>
          <th>j</th>
          <th>Tarefa (ordenada por término)</th>
          <th>Intervalo</th>
          <th>wⱼ</th>
          <th>p(j)</th>
          <th>wⱼ + DP[p(j)]</th>
          <th>DP[j − 1]</th>
          <th>DP[j]</th>
          <th>Traceback</th>
        </tr>
      </thead>
      <tbody>
        <tr class="${baseRowClass}">
          <td>0</td>
          <td><em>Caso base (vazio)</em></td>
          <td>—</td>
          <td>—</td>
          <td>0</td>
          <td>—</td>
          <td>—</td>
          <td><strong>0</strong></td>
          <td><span class="dp-status-pill pending">Base</span></td>
        </tr>
        ${rowsHtml}
      </tbody>
    </table>
  `;

  if (clampedStep < total) {
    ui.dpTracebackSummary.innerHTML = `
      <span>
        Conclua o preenchimento até <strong>j = ${total}</strong> (ou clique em <strong>Ver tudo</strong>) para exibir a reconstrução completa da Grade Ótima.
      </span>
    `;
  } else {
    const selectedSummary = schedule.selectedTasks
      .map((t) => `${escapeHtml(t.title)} (${t.startTime}–${t.endTime}, w=${t.weight})`)
      .join(" → ");

    ui.dpTracebackSummary.innerHTML = `
      <div><strong>Reconstrução (Traceback de j = ${total} até 0):</strong> pontuação ótima <strong>DP[${total}] = ${schedule.maxWeight}</strong></div>
      <div>Grade Ótima: ${selectedSummary || "Nenhuma tarefa selecionada"}</div>
    `;
  }
}

function renderTimelineBlock(block: TimelineBlock): string {
  const { task, status, leftPercent, widthPercent, conflictingTitles } = block;
  const statusLabel = status === "optimal" ? "Aprovada na grade ótima" : "Descartada por conflito";
  const conflictSuffix =
    status === "rejected" && conflictingTitles.length > 0
      ? ` · Conflita com: ${conflictingTitles.join(", ")}`
      : "";
  const tooltip = `${task.title} (${task.startTime}–${task.endTime}, Peso ${task.weight}) · ${statusLabel}${conflictSuffix}`;

  return `
    <button
      type="button"
      class="timeline-block ${status} ${task.completed ? "completed" : ""}"
      data-task-id="${escapeHtml(task.id)}"
      style="left: ${leftPercent.toFixed(4)}%; width: ${widthPercent.toFixed(4)}%;"
      title="${escapeHtml(tooltip)}"
      aria-label="${escapeHtml(tooltip)}"
    >
      <span class="timeline-block-title">${escapeHtml(task.title)}</span>
      <span class="timeline-block-meta">${task.startTime}–${task.endTime} · w=${task.weight}</span>
    </button>
  `;
}

export function renderTimeline(
  ui: UIElements,
  schedule: ScheduleResult,
  now: Date = new Date()
): void {
  const layout = computeTimelineLayout(schedule, now);
  const startLabel = minutesToTime(layout.windowStartMinutes);
  ui.timelineWindowCaption.textContent = `${startLabel} – 23:59 · blocos proporcionais à duração (clique em um bloco para editar)`;

  if (schedule.selectedTasks.length === 0 && schedule.rejectedTasks.length === 0) {
    ui.timelineContainer.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">Linha do tempo vazia</p>
        <p class="empty-state-desc">
          Adicione atividades ou carregue o cenário teste para visualizar os blocos aprovados e conflitantes posicionados ao longo do dia.
        </p>
      </div>
    `;
    return;
  }

  const axisHtml = layout.ticks
    .map((tick, idx) => {
      const edgeClass =
        idx === 0 ? "is-start" : idx === layout.ticks.length - 1 ? "is-end" : "";
      return `
        <span class="timeline-tick ${edgeClass}" style="left: ${tick.leftPercent.toFixed(4)}%;">
          ${tick.label}
        </span>
      `;
    })
    .join("");

  const gridLinesHtml = layout.ticks
    .slice(1, -1)
    .map(
      (tick) =>
        `<span class="timeline-gridline" style="left: ${tick.leftPercent.toFixed(4)}%;" aria-hidden="true"></span>`
    )
    .join("");

  const nowOverlayHtml =
    layout.nowPercent !== null
      ? `<div class="timeline-row timeline-now-overlay" aria-hidden="true">
           <div></div>
           <div class="timeline-now-track">
             <div class="timeline-now-line" style="left: ${layout.nowPercent.toFixed(4)}%;">
               <span class="timeline-now-badge">Agora ${layout.nowLabel ?? ""}</span>
             </div>
           </div>
         </div>`
      : "";

  const optimalTrackBlocksHtml = layout.optimalBlocks.map(renderTimelineBlock).join("");

  const rejectedTracksHtml =
    layout.rejectedLanes.length === 0
      ? `<div class="timeline-lane timeline-lane-empty">
           ${gridLinesHtml}
           <span class="timeline-empty-lane-msg">Nenhum conflito neste dia</span>
         </div>`
      : layout.rejectedLanes
          .map(
            (lane) => `
              <div class="timeline-lane">
                ${gridLinesHtml}
                ${lane.map(renderTimelineBlock).join("")}
              </div>
            `
          )
          .join("");

  ui.timelineContainer.innerHTML = `
    <div class="timeline-scroll">
      <div class="timeline-canvas">
        <div class="timeline-row timeline-axis-row">
          <div class="timeline-row-label">Horário</div>
          <div class="timeline-axis">${axisHtml}</div>
        </div>

        <div class="timeline-lanes-wrapper">
          ${nowOverlayHtml}

          <div class="timeline-row">
            <div class="timeline-row-label">
              <span>Grade Ótima</span>
              <span class="timeline-row-count">${layout.optimalBlocks.length}</span>
            </div>
            <div class="timeline-lane timeline-lane-optimal">
              ${gridLinesHtml}
              ${optimalTrackBlocksHtml}
            </div>
          </div>

          <div class="timeline-row">
            <div class="timeline-row-label">
              <span>Conflitantes</span>
              <span class="timeline-row-count">${schedule.rejectedTasks.length}</span>
            </div>
            <div class="timeline-lanes-stack">
              ${rejectedTracksHtml}
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function showStatusToast(ui: UIElements, message: string): void {
  ui.statusToast.textContent = message;
  ui.statusToast.classList.remove("hidden");
}

export function hideStatusToast(ui: UIElements): void {
  ui.statusToast.classList.add("hidden");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
