import { Task } from "./types.js";

const SAMPLE_SCENARIO_BLUEPRINT: readonly Omit<Task, "id">[] = [
  {
    title: "Daily da Equipe",
    startTime: "08:00",
    endTime: "09:00",
    weight: 3,
    completed: true,
  },
  {
    title: "Maratona de Reuniões",
    startTime: "08:30",
    endTime: "12:00",
    weight: 5,
    completed: false,
  },
  {
    title: "Estudar Programação Dinâmica",
    startTime: "09:00",
    endTime: "11:00",
    weight: 4,
    completed: false,
  },
  {
    title: "Code Review & Testes",
    startTime: "11:00",
    endTime: "12:30",
    weight: 3,
    completed: false,
  },
  {
    title: "Almoço e Descanso",
    startTime: "12:30",
    endTime: "14:00",
    weight: 2,
    completed: false,
  },
  {
    title: "Implementar Algoritmo WIS",
    startTime: "14:00",
    endTime: "16:30",
    weight: 3,
    completed: false,
  },
  {
    title: "Revisão Rápida",
    startTime: "16:30",
    endTime: "19:30",
    weight: 1,
    completed: false,
  },
  {
    title: "Entrega Principal (Demo)",
    startTime: "15:00",
    endTime: "20:00",
    weight: 5,
    completed: false,
  },
];

/**
 * Cria um conjunto pré-definido de 8 tarefas com tarefas coladas e conflitos
 * clássicos entre escolha gulosa e solução ótima da Programação Dinâmica.
 */
export function createSampleScenarioTasks(): Task[] {
  return SAMPLE_SCENARIO_BLUEPRINT.map((item, idx) => ({
    ...item,
    id:
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `sample-task-${idx + 1}`,
  }));
}
