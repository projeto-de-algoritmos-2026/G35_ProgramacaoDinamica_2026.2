import { isValidWeight, timeToMinutes } from "./time.js";
import { ScheduledInterval, Task } from "./types.js";

/**
 * Converte tarefas em intervalos com tempos em minutos, valida invariantes
 * básicas e retorna uma cópia ordenada crescentemente pelo tempo de término.
 *
 * Complexidade: O(n log n).
 */
export function prepareSortedIntervals(tasks: readonly Task[]): ScheduledInterval[] {
  const intervals: ScheduledInterval[] = tasks.map((task) => {
    const startMinutes = timeToMinutes(task.startTime);
    const endMinutes = timeToMinutes(task.endTime);

    if (endMinutes <= startMinutes) {
      throw new RangeError(
        `Tarefa "${task.title}" (${task.id}) possui intervalo inválido: ${task.startTime}–${task.endTime}.`
      );
    }

    if (!isValidWeight(task.weight)) {
      throw new RangeError(
        `Tarefa "${task.title}" (${task.id}) possui peso inválido: ${String(task.weight)}.`
      );
    }

    return { task, startMinutes, endMinutes };
  });

  intervals.sort((a, b) => {
    if (a.endMinutes !== b.endMinutes) {
      return a.endMinutes - b.endMinutes;
    }
    if (a.startMinutes !== b.startMinutes) {
      return a.startMinutes - b.startMinutes;
    }
    return a.task.id.localeCompare(b.task.id);
  });

  return intervals;
}

/**
 * Encontra, via Busca Binária, o maior índice 1-based i (1 <= i < j) tal que
 * o intervalo i termina antes ou exatamente no início do intervalo targetIndex
 * (f_i <= s_j). Retorna 0 caso não exista predecessor compatível.
 *
 * @param sortedIntervals Intervalos ordenados crescentemente por endMinutes.
 * @param targetIndex Índice 0-based do intervalo atual (corresponde a j = targetIndex + 1).
 *
 * Complexidade: O(log n).
 */
export function findLastCompatibleIndex(
  sortedIntervals: readonly ScheduledInterval[],
  targetIndex: number
): number {
  if (targetIndex < 0 || targetIndex >= sortedIntervals.length) {
    throw new RangeError(
      `Índice fora dos limites: ${targetIndex} (tamanho ${sortedIntervals.length}).`
    );
  }

  const targetStart = sortedIntervals[targetIndex].startMinutes;
  let low = 0;
  let high = targetIndex - 1;
  let lastCompatibleZeroBased = -1;

  while (low <= high) {
    const mid = low + Math.floor((high - low) / 2);
    if (sortedIntervals[mid].endMinutes <= targetStart) {
      lastCompatibleZeroBased = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return lastCompatibleZeroBased + 1;
}

/**
 * Calcula o array 1-based de predecessores compatíveis p[0..n], onde:
 * - p[0] = 0 (sentinela)
 * - p[j] = maior índice 1-based i < j com f_i <= s_j (ou 0 se não houver).
 *
 * Complexidade: O(n log n).
 */
export function computeCompatiblePredecessors(
  sortedIntervals: readonly ScheduledInterval[]
): number[] {
  const n = sortedIntervals.length;
  const pArray = new Array<number>(n + 1).fill(0);

  for (let j = 1; j <= n; j++) {
    pArray[j] = findLastCompatibleIndex(sortedIntervals, j - 1);
  }

  return pArray;
}
