import { isValidWeight, timeToMinutes } from "./time.js";
import {
  DpInspectionStep,
  RejectedTaskInfo,
  ScheduledInterval,
  ScheduleResult,
  Task,
} from "./types.js";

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

/**
 * Calcula iterativamente a tabela de Programação Dinâmica DP[0..n]:
 * - DP[0] = 0
 * - DP[j] = max(w_j + DP[p[j]], DP[j - 1]), para j = 1..n.
 *
 * Complexidade: O(n).
 */
export function computeDpTable(
  sortedIntervals: readonly ScheduledInterval[],
  pArray: readonly number[]
): number[] {
  const n = sortedIntervals.length;
  const dpTable = new Array<number>(n + 1).fill(0);

  for (let j = 1; j <= n; j++) {
    const includeWeight = sortedIntervals[j - 1].task.weight + dpTable[pArray[j]];
    const excludeWeight = dpTable[j - 1];
    dpTable[j] = Math.max(includeWeight, excludeWeight);
  }

  return dpTable;
}

/**
 * Reconstrói iterativamente (traceback) os índices 0-based das tarefas que
 * compõem a solução ótima a partir de pArray e dpTable, em ordem cronológica.
 *
 * Complexidade: O(n).
 */
export function reconstructOptimalIndices(
  sortedIntervals: readonly ScheduledInterval[],
  pArray: readonly number[],
  dpTable: readonly number[]
): number[] {
  const selectedIndices: number[] = [];
  let j = sortedIntervals.length;

  while (j > 0) {
    const includeWeight = sortedIntervals[j - 1].task.weight + dpTable[pArray[j]];
    const excludeWeight = dpTable[j - 1];

    if (includeWeight >= excludeWeight) {
      selectedIndices.push(j - 1);
      j = pArray[j];
    } else {
      j -= 1;
    }
  }

  selectedIndices.reverse();
  return selectedIndices;
}

function scheduledIntervalsOverlap(a: ScheduledInterval, b: ScheduledInterval): boolean {
  return a.startMinutes < b.endMinutes && b.startMinutes < a.endMinutes;
}

/**
 * Resolve o problema de Weighted Interval Scheduling (Agendamento de Intervalos
 * Ponderados) em tempo O(n log n) utilizando Ordenação + Busca Binária + DP.
 */
export function solveWeightedIntervalScheduling(tasks: readonly Task[]): ScheduleResult {
  const sortedIntervals = prepareSortedIntervals(tasks);
  const pArray = computeCompatiblePredecessors(sortedIntervals);
  const dpTable = computeDpTable(sortedIntervals, pArray);
  const selectedIndices = reconstructOptimalIndices(sortedIntervals, pArray, dpTable);

  const selectedIndexSet = new Set<number>(selectedIndices);
  const selectedIntervals = selectedIndices.map((idx) => sortedIntervals[idx]);
  const selectedTasks = selectedIntervals.map((interval) => interval.task);

  const rejectedIntervals = sortedIntervals
    .filter((_, idx) => !selectedIndexSet.has(idx))
    .sort((a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes);

  const rejectedTasks: RejectedTaskInfo[] = rejectedIntervals.map((rejected) => ({
    task: rejected.task,
    conflictingWith: selectedIntervals
      .filter((selected) => scheduledIntervalsOverlap(selected, rejected))
      .map((selected) => selected.task),
  }));

  const sortedTasks = sortedIntervals.map((interval) => interval.task);
  const maxWeight = dpTable[sortedIntervals.length];

  return {
    maxWeight,
    selectedTasks,
    rejectedTasks,
    sortedTasks,
    dpTable,
    pArray,
  };
}

/**
 * Constrói os passos didáticos da tabela DP (j = 1..n) a partir do resultado
 * do agendamento, detalhando p(j), inclusão, exclusão, decisão local e traceback.
 */
export function buildDpInspectionSteps(schedule: ScheduleResult): DpInspectionStep[] {
  const selectedIds = new Set(schedule.selectedTasks.map((task) => task.id));

  return schedule.sortedTasks.map((task, idx) => {
    const j = idx + 1;
    const predecessorIndex = schedule.pArray[j] ?? 0;
    const predecessorTask =
      predecessorIndex > 0 ? (schedule.sortedTasks[predecessorIndex - 1] ?? null) : null;
    const includeValue = task.weight + (schedule.dpTable[predecessorIndex] ?? 0);
    const excludeValue = schedule.dpTable[j - 1] ?? 0;
    const dpValue = schedule.dpTable[j] ?? Math.max(includeValue, excludeValue);

    return {
      index: j,
      task,
      predecessorIndex,
      predecessorTask,
      includeValue,
      excludeValue,
      dpValue,
      decision: includeValue >= excludeValue ? "include" : "exclude",
      inOptimalSolution: selectedIds.has(task.id),
    };
  });
}
