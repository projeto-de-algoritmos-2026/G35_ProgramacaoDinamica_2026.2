import { isValidTimeRange, isValidWeight } from "./time.js";
import { Task } from "./types.js";

export const TASKS_STORAGE_KEY = "chronosdp.tasks.v1";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getBrowserLocalStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== "undefined" && "localStorage" in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function generateTaskId(index: number): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `task-${Date.now()}-${index + 1}`;
}

export function parseTaskObject(
  raw: unknown,
  index: number,
  options: { allowMissingId: boolean; allowMissingCompleted: boolean }
): Task | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }

  const record = raw as Record<string, unknown>;

  const rawId = record.id;
  let id: string;
  if (typeof rawId === "string" && rawId.trim().length > 0) {
    id = rawId.trim();
  } else if (options.allowMissingId && rawId === undefined) {
    id = generateTaskId(index);
  } else {
    return null;
  }

  if (typeof record.title !== "string" || record.title.trim().length === 0) {
    return null;
  }
  const title = record.title.trim().slice(0, 80);

  if (
    typeof record.startTime !== "string" ||
    typeof record.endTime !== "string" ||
    !isValidTimeRange(record.startTime, record.endTime)
  ) {
    return null;
  }

  if (typeof record.weight !== "number" || !isValidWeight(record.weight)) {
    return null;
  }

  let completed: boolean;
  if (typeof record.completed === "boolean") {
    completed = record.completed;
  } else if (options.allowMissingCompleted && record.completed === undefined) {
    completed = false;
  } else {
    return null;
  }

  return {
    id,
    title,
    startTime: record.startTime,
    endTime: record.endTime,
    weight: record.weight,
    completed,
  };
}

/**
 * Carrega tarefas persistidas do localStorage. Retorna [] se não houver dados,
 * se o storage estiver indisponível ou se o JSON armazenado estiver corrompido.
 */
export function loadTasksFromStorage(storage: StorageLike | null = getBrowserLocalStorage()): Task[] {
  if (!storage) {
    return [];
  }

  try {
    const raw = storage.getItem(TASKS_STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    const tasks: Task[] = [];
    const seenIds = new Set<string>();

    for (let i = 0; i < parsed.length; i++) {
      const task = parseTaskObject(parsed[i], i, {
        allowMissingId: false,
        allowMissingCompleted: false,
      });
      if (task && !seenIds.has(task.id)) {
        seenIds.add(task.id);
        tasks.push(task);
      }
    }

    return tasks;
  } catch {
    return [];
  }
}

/**
 * Persiste a lista atual de tarefas no localStorage.
 * Retorna true em caso de sucesso ou false se o storage estiver indisponível/cheio.
 */
export function saveTasksToStorage(
  tasks: readonly Task[],
  storage: StorageLike | null = getBrowserLocalStorage()
): boolean {
  if (!storage) {
    return false;
  }

  try {
    storage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
    return true;
  } catch {
    return false;
  }
}
