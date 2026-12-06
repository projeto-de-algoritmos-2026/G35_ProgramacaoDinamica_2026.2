import {
  clearFormError,
  getUIElements,
  populateFormForEdit,
  renderClock,
  renderFocusCard,
  renderScheduleLists,
  resetFormMode,
  setSelectedWeight,
  showFormError,
  UIElements,
} from "./ui.js";
import { FocusState, PriorityWeight, ScheduleResult, Task } from "./types.js";

function toMinutes(hhmm: string): number {
  const [hours, minutes] = hhmm.split(":").map(Number);
  return hours * 60 + minutes;
}

function overlaps(a: Task, b: Task): boolean {
  return toMinutes(a.startTime) < toMinutes(b.endTime) && toMinutes(b.startTime) < toMinutes(a.endTime);
}

/**
 * Fallback provisório do Épico 2 para permitir testar a UI antes do módulo
 * `scheduler.ts` (Épico 1) estar concluído. Quando o Épico 1 ficar pronto,
 * substitua ou importe `solveWeightedIntervalScheduling` de `./scheduler.js`.
 */
function solveScheduleFallback(tasks: Task[]): ScheduleResult {
  const sorted = [...tasks].sort((a, b) => {
    const endDiff = toMinutes(a.endTime) - toMinutes(b.endTime);
    return endDiff !== 0 ? endDiff : toMinutes(a.startTime) - toMinutes(b.startTime);
  });

  const selected: Task[] = [];
  const rejectedIds = new Set<string>();

  for (const task of sorted) {
    const conflicts = selected.filter((s) => overlaps(s, task));
    if (conflicts.length === 0) {
      selected.push(task);
    } else {
      const selectedWeight = conflicts.reduce((acc, item) => acc + item.weight, 0);
      if (task.weight > selectedWeight) {
        for (const c of conflicts) {
          const idx = selected.findIndex((s) => s.id === c.id);
          if (idx !== -1) selected.splice(idx, 1);
          rejectedIds.add(c.id);
        }
        selected.push(task);
      } else {
        rejectedIds.add(task.id);
      }
    }
  }

  selected.sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));

  const rejectedTasks = sorted
    .filter((t) => rejectedIds.has(t.id))
    .map((task) => ({
      task,
      conflictingWith: selected.filter((s) => overlaps(s, task)),
    }));

  const maxWeight = selected.reduce((sum, item) => sum + item.weight, 0);

  return { maxWeight, selectedTasks: selected, rejectedTasks };
}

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
    (t) => toMinutes(t.startTime) <= currentMinutes && currentMinutes < toMinutes(t.endTime)
  );

  if (currentTask) {
    const start = toMinutes(currentTask.startTime);
    const end = toMinutes(currentTask.endTime);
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
  const upcomingTask = activeOptimal.find((t) => toMinutes(t.startTime) > currentMinutes);
  if (upcomingTask) {
    const diffMinutes = toMinutes(upcomingTask.startTime) - currentMinutes;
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
    .sort((a, b) => b.weight - a.weight || toMinutes(a.startTime) - toMinutes(b.startTime));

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
        const w = Number(btn.dataset.weight) as PriorityWeight;
        if ([1, 2, 3, 4, 5].includes(w)) {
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

    if (!startTime || !endTime) {
      showFormError(this.ui, "Preencha os horários de início e término.");
      return;
    }

    if (toMinutes(endTime) <= toMinutes(startTime)) {
      showFormError(this.ui, "O horário de término deve ser posterior ao horário de início.");
      this.ui.endTime.focus();
      return;
    }

    if (![1, 2, 3, 4, 5].includes(rawWeight)) {
      showFormError(this.ui, "O peso deve estar entre 1 e 5.");
      return;
    }

    const weight = rawWeight as PriorityWeight;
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

  private refreshFocusOnly(): void {
    const schedule = solveScheduleFallback(this.tasks);
    const focus = computeFocusState(schedule, this.tasks, new Date());
    renderFocusCard(this.ui, focus);
  }

  private refreshView(): void {
    const now = new Date();
    renderClock(this.ui, now);
    const schedule = solveScheduleFallback(this.tasks);
    const focus = computeFocusState(schedule, this.tasks, now);
    renderFocusCard(this.ui, focus);
    renderScheduleLists(this.ui, schedule);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  new ChronosApp();
});
