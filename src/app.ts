import {
  clearFormError,
  getUIElements,
  hideStatusToast,
  populateFormForEdit,
  renderClock,
  renderDpInspector,
  renderFocusCard,
  renderScheduleLists,
  renderTimeline,
  resetFormMode,
  setDpModalOpen,
  setSelectedWeight,
  showFormError,
  showStatusToast,
  syncFilterControls,
  UIElements,
  updateClearAllButton,
  updateExportButton,
} from "./ui.js";
import { createSampleScenarioTasks } from "./datasets.js";
import {
  loadTasksFromStorage,
  parseImportedTasksJson,
  saveTasksToStorage,
  serializeTasksExport,
} from "./storage.js";
import { CompletionFilter, FocusState, PriorityWeight, ScheduleResult, Task, TaskFilterState } from "./types.js";
import { buildDpInspectionSteps, solveWeightedIntervalScheduling } from "./scheduler.js";
import { isValidTimeRange, isValidTimeString, isValidWeight, timeToMinutes, validateTaskInput } from "./time.js";

function computeFocusState(schedule: ScheduleResult, allTasks: Task[], now: Date): FocusState {
  if (allTasks.length === 0) {
    return {
      mode: "empty",
      task: null,
      detailText: "Cadastre uma atividade ao lado para começar.",
    };
  }

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const activeOptimal = schedule.selectedTasks.filter((t) => !t.completed);

  // 1. Tarefa da grade ótima em andamento agora
  const currentTask = activeOptimal.find(
    (t) => timeToMinutes(t.startTime) <= currentMinutes && currentMinutes < timeToMinutes(t.endTime)
  );

  if (currentTask) {
    const start = timeToMinutes(currentTask.startTime);
    const end = timeToMinutes(currentTask.endTime);
    const totalDuration = Math.max(1, end - start);
    const elapsed = currentMinutes - start;
    const remainingMinutes = end - currentMinutes;

    return {
      mode: "in_progress",
      task: currentTask,
      progressPercent: (elapsed / totalDuration) * 100,
      detailText: `Restam ${remainingMinutes} min`,
    };
  }

  // 2. Próxima tarefa da grade ótima a iniciar hoje
  const upcomingTask = activeOptimal.find((t) => timeToMinutes(t.startTime) > currentMinutes);
  if (upcomingTask) {
    const diffMinutes = timeToMinutes(upcomingTask.startTime) - currentMinutes;
    const hours = Math.floor(diffMinutes / 60);
    const mins = diffMinutes % 60;
    const eta = hours > 0 ? `Começa em ${hours}h ${mins}min` : `Começa em ${mins} min`;

    return {
      mode: "upcoming",
      task: upcomingTask,
      detailText: eta,
    };
  }

  // 3. Fallback: maior peso pendente (caso todas as janelas já tenham passado)
  const pendingByPriority = [...allTasks]
    .filter((t) => !t.completed)
    .sort((a, b) => b.weight - a.weight || timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  if (pendingByPriority.length > 0) {
    return {
      mode: "high_weight_fallback",
      task: pendingByPriority[0],
      detailText: "Fora da janela atual · maior peso pendente",
    };
  }

  return {
    mode: "empty",
    task: null,
    detailText: "Todas as tarefas cadastradas foram concluídas.",
  };
}

class ChronosApp {
  private tasks: Task[] = [];
  private ui: UIElements;
  private isDpInspectorOpen = false;
  private dpActiveStep = 0;
  private lastSchedule: ScheduleResult = solveWeightedIntervalScheduling([]);
  private filter: TaskFilterState = { status: "all", weight: 0 };
  private quickEditTaskId: string | null = null;
  private quickEditError: string | null = null;
  private confirmingClearAll = false;
  private clearAllConfirmTimer: number | null = null;
  private toastTimer: number | null = null;
  private lastClockMinute = -1;

  constructor() {
    this.ui = getUIElements();
    this.tasks = loadTasksFromStorage();
    this.bindEvents();
    this.refreshView();
    setInterval(() => {
      const now = new Date();
      renderClock(this.ui, now);
      this.refreshFocusOnly(now);
    }, 1000);
  }

  private bindEvents(): void {
    // Seletor de peso 1..5
    this.ui.weightButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const w = Number(btn.dataset.weight);
        if (isValidWeight(w)) {
          setSelectedWeight(this.ui, w);
        }
      });
    });

    // Submit do formulário (criar ou atualizar)
    this.ui.taskForm.addEventListener("submit", (event) => {
      event.preventDefault();
      this.handleFormSubmit();
    });

    // Cancelar edição
    this.ui.cancelEditBtn.addEventListener("click", () => {
      resetFormMode(this.ui);
    });

    // Limpar todas as tarefas com confirmação segura em dois cliques (Task 4.2)
    this.ui.clearAllBtn.addEventListener("click", () => {
      if (this.tasks.length === 0) return;

      if (!this.confirmingClearAll) {
        this.confirmingClearAll = true;
        updateClearAllButton(this.ui, this.tasks.length, true);
        this.clearAllConfirmTimer = window.setTimeout(() => {
          this.resetClearAllConfirmation();
        }, 4000);
        return;
      }

      this.quickEditTaskId = null;
      this.quickEditError = null;
      this.resetClearAllConfirmation();
      resetFormMode(this.ui);
      this.commitTasks([]);
      this.notify("Todas as tarefas foram removidas.");
    });

    // Cenário de teste e Exportar/Importar JSON (Tasks 3.2 e 3.3)
    this.ui.loadSampleBtn.addEventListener("click", () => {
      this.loadSampleScenario();
    });

    this.ui.exportJsonBtn.addEventListener("click", () => {
      this.exportTasksAsJson();
    });

    this.ui.importJsonBtn.addEventListener("click", () => {
      this.ui.importJsonInput.click();
    });

    this.ui.importJsonInput.addEventListener("change", () => {
      void this.handleImportJsonFile();
    });

    // Clique nos blocos da Timeline Visual abre a tarefa no formulário (Task 3.4)
    this.ui.timelineContainer.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      const block = target.closest<HTMLElement>("[data-task-id]");
      const taskId = block?.dataset.taskId;
      if (!taskId) return;

      const found = this.tasks.find((t) => t.id === taskId);
      if (!found) return;

      this.quickEditTaskId = null;
      this.quickEditError = null;
      populateFormForEdit(this.ui, found);
      this.ui.taskTitle.scrollIntoView({ behavior: "smooth", block: "center" });
    });

    // Filtros da Grade Ótima (Task 4.2)
    this.ui.statusFilterButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const status = btn.dataset.statusFilter as CompletionFilter | undefined;
        if (status === "all" || status === "pending" || status === "completed") {
          this.filter = { ...this.filter, status };
          this.refreshView();
        }
      });
    });

    this.ui.weightFilterSelect.addEventListener("change", () => {
      const value = Number(this.ui.weightFilterSelect.value);
      const weight = value === 0 ? 0 : isValidWeight(value) ? value : 0;
      this.filter = { ...this.filter, weight };
      this.refreshView();
    });

    // Modal / Drawer "Inspecionar Tabela DP" (Task 4.1)
    this.ui.inspectDpBtn.addEventListener("click", () => {
      this.openDpInspector();
    });

    this.ui.closeDpModalBtn.addEventListener("click", () => {
      this.closeDpInspector();
    });

    this.ui.dpModalBackdrop.addEventListener("click", (event) => {
      if (event.target === this.ui.dpModalBackdrop) {
        this.closeDpInspector();
      }
    });

    this.ui.dpStepResetBtn.addEventListener("click", () => {
      this.dpActiveStep = 0;
      this.renderDpInspectorView();
    });

    this.ui.dpStepPrevBtn.addEventListener("click", () => {
      this.dpActiveStep = Math.max(0, this.dpActiveStep - 1);
      this.renderDpInspectorView();
    });

    this.ui.dpStepNextBtn.addEventListener("click", () => {
      this.dpActiveStep = Math.min(this.lastSchedule.sortedTasks.length, this.dpActiveStep + 1);
      this.renderDpInspectorView();
    });

    this.ui.dpStepAllBtn.addEventListener("click", () => {
      this.dpActiveStep = this.lastSchedule.sortedTasks.length;
      this.renderDpInspectorView();
    });

    // Atalhos globais de teclado (Task 4.3)
    document.addEventListener("keydown", (event) => {
      if (this.isDpInspectorOpen) {
        if (event.key === "Escape") {
          event.preventDefault();
          this.closeDpInspector();
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          this.dpActiveStep = Math.min(this.lastSchedule.sortedTasks.length, this.dpActiveStep + 1);
          this.renderDpInspectorView();
        } else if (event.key === "ArrowLeft") {
          event.preventDefault();
          this.dpActiveStep = Math.max(0, this.dpActiveStep - 1);
          this.renderDpInspectorView();
        }
        return;
      }

      if (event.key === "Escape") {
        if (this.quickEditTaskId) {
          event.preventDefault();
          this.quickEditTaskId = null;
          this.quickEditError = null;
          this.refreshView();
        } else if (this.ui.editingTaskId.value) {
          event.preventDefault();
          resetFormMode(this.ui);
          this.notify("Edição cancelada.");
        } else if (this.confirmingClearAll) {
          event.preventDefault();
          this.resetClearAllConfirmation();
        }
        return;
      }

      const target = event.target as HTMLElement | null;
      const isTypingField =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if (event.altKey && !event.ctrlKey && !event.metaKey) {
        const num = Number(event.key);
        if (isValidWeight(num)) {
          event.preventDefault();
          setSelectedWeight(this.ui, num);
        }
        return;
      }

      if (isTypingField || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === "n" || event.key === "/") {
        event.preventDefault();
        this.focusTaskForm();
      } else if (key === "d") {
        event.preventDefault();
        this.openDpInspector();
      }
    });

    // Delegação de eventos nas listas (concluir, editar rápido, editar, excluir, limpar filtros)
    const listsContainer = document.querySelector(".lists-column");
    listsContainer?.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;

      if (target.classList.contains("focus-new-task-btn")) {
        this.focusTaskForm();
        return;
      }

      if (target.classList.contains("load-sample-empty-btn")) {
        this.loadSampleScenario();
        return;
      }

      if (target.classList.contains("reset-filters-btn")) {
        this.filter = { status: "all", weight: 0 };
        this.refreshView();
        return;
      }

      const card = target.closest<HTMLElement>("[data-task-id]");
      if (!card) return;

      const taskId = card.dataset.taskId;
      if (!taskId) return;

      if (target.classList.contains("quick-time-btn")) {
        this.quickEditTaskId = this.quickEditTaskId === taskId ? null : taskId;
        this.quickEditError = null;
        this.refreshView();
        if (this.quickEditTaskId) {
          const input = document.querySelector<HTMLInputElement>(`#quick-start-${taskId}`);
          input?.focus();
        }
      } else if (target.classList.contains("save-quick-time-btn")) {
        this.saveQuickTimeEdit(card, taskId);
      } else if (target.classList.contains("cancel-quick-time-btn")) {
        this.quickEditTaskId = null;
        this.quickEditError = null;
        this.refreshView();
      } else if (target.classList.contains("edit-task-btn")) {
        const found = this.tasks.find((t) => t.id === taskId);
        if (found) {
          this.quickEditTaskId = null;
          this.quickEditError = null;
          populateFormForEdit(this.ui, found);
        }
      } else if (target.classList.contains("delete-task-btn")) {
        const nextTasks = this.tasks.filter((t) => t.id !== taskId);
        if (this.ui.editingTaskId.value === taskId) {
          resetFormMode(this.ui);
        }
        if (this.quickEditTaskId === taskId) {
          this.quickEditTaskId = null;
          this.quickEditError = null;
        }
        this.resetClearAllConfirmation();
        this.commitTasks(nextTasks);
      }
    });

    listsContainer?.addEventListener("keydown", (event) => {
      const keyEvent = event as KeyboardEvent;
      const target = keyEvent.target as HTMLElement;
      if (!target.classList.contains("quick-start-input") && !target.classList.contains("quick-end-input")) {
        return;
      }

      const card = target.closest<HTMLElement>("[data-task-id]");
      const taskId = card?.dataset.taskId;
      if (!card || !taskId) return;

      if (keyEvent.key === "Enter") {
        keyEvent.preventDefault();
        this.saveQuickTimeEdit(card, taskId);
      } else if (keyEvent.key === "Escape") {
        keyEvent.preventDefault();
        this.quickEditTaskId = null;
        this.quickEditError = null;
        this.refreshView();
      }
    });

    listsContainer?.addEventListener("change", (event) => {
      const target = event.target as HTMLInputElement;
      if (!target.classList.contains("toggle-complete")) return;

      const card = target.closest<HTMLElement>("[data-task-id]");
      const taskId = card?.dataset.taskId;
      if (!taskId) return;

      const nextTasks = this.tasks.map((t) =>
        t.id === taskId ? { ...t, completed: target.checked } : t
      );
      this.commitTasks(nextTasks);
    });
  }

  private handleFormSubmit(): void {
    clearFormError(this.ui);

    const title = this.ui.taskTitle.value.trim();
    const startTime = this.ui.startTime.value;
    const endTime = this.ui.endTime.value;
    const rawWeight = Number(this.ui.taskWeight.value);

    const validation = validateTaskInput({
      title,
      startTime,
      endTime,
      weight: rawWeight,
    });

    if (!validation.valid) {
      showFormError(this.ui, validation.errors[0]);
      if (!title) {
        this.ui.taskTitle.focus();
      } else if (isValidTimeString(startTime) && isValidTimeString(endTime)) {
        this.ui.endTime.focus();
      }
      return;
    }

    const weight = rawWeight as PriorityWeight;
    const editingId = this.ui.editingTaskId.value;

    if (editingId) {
      const nextTasks = this.tasks.map((t) =>
        t.id === editingId ? { ...t, title, startTime, endTime, weight } : t
      );
      resetFormMode(this.ui);
      this.commitTasks(nextTasks);
      this.notify(`Tarefa "${title}" atualizada.`);
    } else {
      const newTask: Task = {
        id: crypto.randomUUID(),
        title,
        startTime,
        endTime,
        weight,
        completed: false,
      };
      const nextTasks = [...this.tasks, newTask];
      resetFormMode(this.ui);
      this.ui.taskTitle.focus();
      this.commitTasks(nextTasks);
      this.notify(`Tarefa "${title}" adicionada à grade.`);
    }
  }

  private commitTasks(nextTasks: Task[]): void {
    this.tasks = nextTasks;
    saveTasksToStorage(this.tasks);
    this.refreshView();
  }

  private loadSampleScenario(): void {
    const sampleTasks = createSampleScenarioTasks();
    this.quickEditTaskId = null;
    this.quickEditError = null;
    this.filter = { status: "all", weight: 0 };
    this.resetClearAllConfirmation();
    resetFormMode(this.ui);
    this.commitTasks(sampleTasks);
    this.notify(`Cenário de teste carregado (${sampleTasks.length} tarefas).`);
  }

  private exportTasksAsJson(): void {
    if (this.tasks.length === 0) {
      this.notify("Adicione ao menos uma tarefa antes de exportar.");
      return;
    }

    const json = serializeTasksExport(this.tasks);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const today = new Date().toISOString().slice(0, 10);

    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `chronos-dp-agenda-${today}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);

    this.notify(`Agenda exportada (${this.tasks.length} tarefas).`);
  }

  private async handleImportJsonFile(): Promise<void> {
    const file = this.ui.importJsonInput.files?.[0];
    this.ui.importJsonInput.value = "";
    if (!file) return;

    try {
      const content = await file.text();
      const importedTasks = parseImportedTasksJson(content);
      this.quickEditTaskId = null;
      this.quickEditError = null;
      this.filter = { status: "all", weight: 0 };
      this.resetClearAllConfirmation();
      resetFormMode(this.ui);
      this.commitTasks(importedTasks);
      this.notify(
        `Agenda importada: ${importedTasks.length} ${importedTasks.length === 1 ? "tarefa carregada" : "tarefas carregadas"}.`
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Não foi possível importar o arquivo JSON.";
      this.notify(`Erro na importação: ${message}`);
    }
  }

  private focusTaskForm(): void {
    this.ui.taskTitle.scrollIntoView({ behavior: "smooth", block: "center" });
    this.ui.taskTitle.focus();
  }

  private notify(message: string): void {
    showStatusToast(this.ui, message);
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      hideStatusToast(this.ui);
      this.toastTimer = null;
    }, 2800);
  }

  private openDpInspector(): void {
    this.isDpInspectorOpen = true;
    this.dpActiveStep = this.lastSchedule.sortedTasks.length;
    setDpModalOpen(this.ui, true);
    this.renderDpInspectorView();
  }

  private closeDpInspector(): void {
    this.isDpInspectorOpen = false;
    setDpModalOpen(this.ui, false);
    this.ui.inspectDpBtn.focus();
  }

  private renderDpInspectorView(): void {
    const steps = buildDpInspectionSteps(this.lastSchedule);
    this.dpActiveStep = Math.max(0, Math.min(this.dpActiveStep, steps.length));
    renderDpInspector(this.ui, this.lastSchedule, steps, this.dpActiveStep);
  }

  private resetClearAllConfirmation(): void {
    this.confirmingClearAll = false;
    if (this.clearAllConfirmTimer !== null) {
      window.clearTimeout(this.clearAllConfirmTimer);
      this.clearAllConfirmTimer = null;
    }
    updateClearAllButton(this.ui, this.tasks.length, false);
  }

  private saveQuickTimeEdit(card: HTMLElement, taskId: string): void {
    const startInput = card.querySelector<HTMLInputElement>(".quick-start-input");
    const endInput = card.querySelector<HTMLInputElement>(".quick-end-input");
    const newStart = startInput?.value ?? "";
    const newEnd = endInput?.value ?? "";

    if (!isValidTimeString(newStart) || !isValidTimeString(newEnd)) {
      this.quickEditError = "Preencha horários válidos no formato HH:MM.";
      this.refreshView();
      return;
    }

    if (!isValidTimeRange(newStart, newEnd)) {
      this.quickEditError = "O horário de término deve ser posterior ao início.";
      this.refreshView();
      return;
    }

    const nextTasks = this.tasks.map((t) =>
      t.id === taskId ? { ...t, startTime: newStart, endTime: newEnd } : t
    );
    this.quickEditTaskId = null;
    this.quickEditError = null;
    this.commitTasks(nextTasks);
    this.notify(`Horário atualizado para ${newStart}–${newEnd}.`);
  }

  private refreshFocusOnly(now: Date = new Date()): void {
    const focus = computeFocusState(this.lastSchedule, this.tasks, now);
    renderFocusCard(this.ui, focus);

    const currentMinute = now.getHours() * 60 + now.getMinutes();
    if (currentMinute !== this.lastClockMinute) {
      this.lastClockMinute = currentMinute;
      renderTimeline(this.ui, this.lastSchedule, now);
    }
  }

  private refreshView(): void {
    const now = new Date();
    this.lastClockMinute = now.getHours() * 60 + now.getMinutes();
    renderClock(this.ui, now);
    this.lastSchedule = solveWeightedIntervalScheduling(this.tasks);
    const focus = computeFocusState(this.lastSchedule, this.tasks, now);
    renderFocusCard(this.ui, focus);
    syncFilterControls(this.ui, this.filter);
    updateClearAllButton(this.ui, this.tasks.length, this.confirmingClearAll);
    updateExportButton(this.ui, this.tasks.length);
    renderScheduleLists(this.ui, this.lastSchedule, {
      filter: this.filter,
      quickEditTaskId: this.quickEditTaskId,
      quickEditError: this.quickEditError,
      totalTaskCount: this.tasks.length,
    });
    renderTimeline(this.ui, this.lastSchedule, now);

    if (this.isDpInspectorOpen) {
      this.renderDpInspectorView();
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  new ChronosApp();
});
