import {
  clearFormError,
  getUIElements,
  populateFormForEdit,
  renderClock,
  renderDpInspector,
  renderFocusCard,
  renderScheduleLists,
  resetFormMode,
  setDpModalOpen,
  setSelectedWeight,
  showFormError,
  UIElements,
} from "./ui.js";
import { FocusState, ScheduleResult, Task } from "./types.js";
import { buildDpInspectionSteps, solveWeightedIntervalScheduling } from "./scheduler.js";
import { isValidTimeString, isValidWeight, timeToMinutes } from "./time.js";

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

  constructor() {
    this.ui = getUIElements();
    this.bindEvents();
    this.refreshView();
    setInterval(() => {
      renderClock(this.ui);
      this.refreshFocusOnly();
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

    // Limpar todas as tarefas
    this.ui.clearAllBtn.addEventListener("click", () => {
      this.tasks = [];
      resetFormMode(this.ui);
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

    document.addEventListener("keydown", (event) => {
      if (!this.isDpInspectorOpen) return;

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
    });

    // Delegação de eventos nas listas (concluir, editar, excluir)
    const listsContainer = document.querySelector(".lists-column");
    listsContainer?.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      const card = target.closest<HTMLElement>("[data-task-id]");
      if (!card) return;

      const taskId = card.dataset.taskId;
      if (!taskId) return;

      if (target.classList.contains("edit-task-btn")) {
        const found = this.tasks.find((t) => t.id === taskId);
        if (found) populateFormForEdit(this.ui, found);
      } else if (target.classList.contains("delete-task-btn")) {
        this.tasks = this.tasks.filter((t) => t.id !== taskId);
        if (this.ui.editingTaskId.value === taskId) {
          resetFormMode(this.ui);
        }
        this.refreshView();
      }
    });

    listsContainer?.addEventListener("change", (event) => {
      const target = event.target as HTMLInputElement;
      if (!target.classList.contains("toggle-complete")) return;

      const card = target.closest<HTMLElement>("[data-task-id]");
      const taskId = card?.dataset.taskId;
      if (!taskId) return;

      this.tasks = this.tasks.map((t) =>
        t.id === taskId ? { ...t, completed: target.checked } : t
      );
      this.refreshView();
    });
  }

  private handleFormSubmit(): void {
    clearFormError(this.ui);

    const title = this.ui.taskTitle.value.trim();
    const startTime = this.ui.startTime.value;
    const endTime = this.ui.endTime.value;
    const rawWeight = Number(this.ui.taskWeight.value);

    if (!title) {
      showFormError(this.ui, "Informe um título para a atividade.");
      this.ui.taskTitle.focus();
      return;
    }

    if (!isValidTimeString(startTime) || !isValidTimeString(endTime)) {
      showFormError(this.ui, "Preencha horários válidos de início e término.");
      return;
    }

    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
      showFormError(this.ui, "O horário de término deve ser posterior ao horário de início.");
      this.ui.endTime.focus();
      return;
    }

    if (!isValidWeight(rawWeight)) {
      showFormError(this.ui, "O peso deve estar entre 1 e 5.");
      return;
    }

    const weight = rawWeight;
    const editingId = this.ui.editingTaskId.value;

    if (editingId) {
      this.tasks = this.tasks.map((t) =>
        t.id === editingId ? { ...t, title, startTime, endTime, weight } : t
      );
      resetFormMode(this.ui);
    } else {
      const newTask: Task = {
        id: crypto.randomUUID(),
        title,
        startTime,
        endTime,
        weight,
        completed: false,
      };
      this.tasks.push(newTask);
      resetFormMode(this.ui);
    }

    this.refreshView();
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

  private refreshFocusOnly(): void {
    const focus = computeFocusState(this.lastSchedule, this.tasks, new Date());
    renderFocusCard(this.ui, focus);
  }

  private refreshView(): void {
    const now = new Date();
    renderClock(this.ui, now);
    this.lastSchedule = solveWeightedIntervalScheduling(this.tasks);
    const focus = computeFocusState(this.lastSchedule, this.tasks, now);
    renderFocusCard(this.ui, focus);
    renderScheduleLists(this.ui, this.lastSchedule);

    if (this.isDpInspectorOpen) {
      this.renderDpInspectorView();
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  new ChronosApp();
});
