import { CompletionStats, Task, TaskFilterState } from "./types.js";

/**
 * Filtra uma lista de tarefas por status de conclusão e peso de prioridade.
 */
export function filterTasks(tasks: readonly Task[], filter: TaskFilterState): Task[] {
  return tasks.filter((task) => {
    if (filter.status === "pending" && task.completed) {
      return false;
    }
    if (filter.status === "completed" && !task.completed) {
      return false;
    }
    if (filter.weight !== 0 && task.weight !== filter.weight) {
      return false;
    }
    return true;
  });
}

/**
 * Calcula estatísticas de conclusão de um conjunto de tarefas.
 */
export function computeCompletionStats(tasks: readonly Task[]): CompletionStats {
  const total = tasks.length;
  if (total === 0) {
    return { total: 0, completed: 0, pending: 0, percent: 0 };
  }

  const completed = tasks.filter((task) => task.completed).length;
  const pending = total - completed;
  const percent = Math.round((completed / total) * 100);

  return { total, completed, pending, percent };
}
