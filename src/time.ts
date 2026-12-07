import { PriorityWeight, Task, TaskInput, ValidationResult } from "./types.js";

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const MIN_PRIORITY_WEIGHT: PriorityWeight = 1;
export const MAX_PRIORITY_WEIGHT: PriorityWeight = 5;
export const MINUTES_PER_DAY = 24 * 60;

/**
 * Verifica se uma string está no formato estrito "HH:MM" (00:00 a 23:59).
 */
export function isValidTimeString(time: string): boolean {
  return TIME_PATTERN.test(time);
}

/**
 * Converte uma string "HH:MM" em minutos absolutos a partir de 00:00.
 * Exemplo: "09:30" -> 570.
 */
export function timeToMinutes(time: string): number {
  const match = TIME_PATTERN.exec(time);
  if (!match) {
    throw new RangeError(`Horário inválido: "${time}". Use o formato "HH:MM" entre 00:00 e 23:59.`);
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

/**
 * Converte minutos absolutos (0 a 1439) de volta para o formato "HH:MM".
 */
export function minutesToTime(totalMinutes: number): string {
  if (!Number.isInteger(totalMinutes) || totalMinutes < 0 || totalMinutes >= MINUTES_PER_DAY) {
    throw new RangeError(
      `Minutos inválidos: ${totalMinutes}. O valor deve ser um inteiro entre 0 e ${MINUTES_PER_DAY - 1}.`
    );
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/**
 * Valida se o peso é um inteiro entre 1 e 5.
 */
export function isValidWeight(weight: number): weight is PriorityWeight {
  return (
    Number.isInteger(weight) &&
    weight >= MIN_PRIORITY_WEIGHT &&
    weight <= MAX_PRIORITY_WEIGHT
  );
}

/**
 * Valida se startTime e endTime são válidos e se endTime > startTime.
 */
export function isValidTimeRange(startTime: string, endTime: string): boolean {
  if (!isValidTimeString(startTime) || !isValidTimeString(endTime)) {
    return false;
  }

  return timeToMinutes(endTime) > timeToMinutes(startTime);
}

/**
 * Verifica se dois intervalos semiabertos [início, fim) se sobrepõem.
 * Intervalos colados (ex.: 10:00–11:00 e 11:00–12:00) NÃO conflitam.
 */
export function intervalsOverlap(
  a: Pick<Task, "startTime" | "endTime">,
  b: Pick<Task, "startTime" | "endTime">
): boolean {
  const startA = timeToMinutes(a.startTime);
  const endA = timeToMinutes(a.endTime);
  const startB = timeToMinutes(b.startTime);
  const endB = timeToMinutes(b.endTime);

  return startA < endB && startB < endA;
}

/**
 * Valida os dados de entrada de uma tarefa (título, horários e peso).
 */
export function validateTaskInput(input: TaskInput): ValidationResult {
  const errors: string[] = [];

  if (!input.title || input.title.trim().length === 0) {
    errors.push("Informe um título para a atividade.");
  }

  const hasValidStart = isValidTimeString(input.startTime);
  const hasValidEnd = isValidTimeString(input.endTime);

  if (!hasValidStart || !hasValidEnd) {
    errors.push("Preencha horários válidos no formato HH:MM.");
  } else if (timeToMinutes(input.endTime) <= timeToMinutes(input.startTime)) {
    errors.push("O horário de término deve ser posterior ao horário de início.");
  }

  if (!isValidWeight(input.weight)) {
    errors.push("O peso deve ser um número inteiro entre 1 e 5.");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
