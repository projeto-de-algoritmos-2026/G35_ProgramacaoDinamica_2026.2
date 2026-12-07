import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createSampleScenarioTasks } from "../src/datasets.js";
import { solveWeightedIntervalScheduling } from "../src/scheduler.js";
import {
  loadTasksFromStorage,
  parseImportedTasksJson,
  saveTasksToStorage,
  serializeTasksExport,
  StorageLike,
  TASKS_STORAGE_KEY,
} from "../src/storage.js";
import { Task } from "../src/types.js";

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string): string | null {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
  };
}

describe("Persistência localStorage e JSON (src/storage.ts)", () => {
  const sampleTasks: Task[] = [
    {
      id: "t-1",
      title: "Estudar DP",
      startTime: "09:00",
      endTime: "11:00",
      weight: 5,
      completed: false,
    },
    {
      id: "t-2",
      title: "Revisão",
      startTime: "11:00",
      endTime: "12:00",
      weight: 3,
      completed: true,
    },
  ];

  it("salva e carrega tarefas válidas do localStorage", () => {
    const storage = createMemoryStorage();

    assert.equal(saveTasksToStorage(sampleTasks, storage), true);
    assert.deepEqual(loadTasksFromStorage(storage), sampleTasks);
  });

  it("ignora JSON corrompido ou entradas inválidas no localStorage sem lançar erro", () => {
    const corrupted = createMemoryStorage({ [TASKS_STORAGE_KEY]: "{not-valid-json" });
    assert.deepEqual(loadTasksFromStorage(corrupted), []);

    const partialInvalid = createMemoryStorage({
      [TASKS_STORAGE_KEY]: JSON.stringify([
        sampleTasks[0],
        { id: "bad", title: "", startTime: "12:00", endTime: "10:00", weight: 9, completed: false },
      ]),
    });
    assert.deepEqual(loadTasksFromStorage(partialInvalid), [sampleTasks[0]]);
  });

  it("lida com falha ou indisponibilidade do storage graciosamente", () => {
    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota exceeded");
      },
    };

    assert.equal(saveTasksToStorage(sampleTasks, throwingStorage), false);
    assert.deepEqual(loadTasksFromStorage(throwingStorage), []);
    assert.equal(saveTasksToStorage(sampleTasks, null), false);
    assert.deepEqual(loadTasksFromStorage(null), []);
  });

  it("exporta e reimporta agenda em JSON preservando todas as tarefas", () => {
    const json = serializeTasksExport(sampleTasks, "2026-12-07T23:00:00.000Z");
    const parsedEnvelope = JSON.parse(json) as { app: string; version: number; tasks: Task[] };

    assert.equal(parsedEnvelope.app, "ChronosDP");
    assert.equal(parsedEnvelope.version, 1);
    assert.deepEqual(parseImportedTasksJson(json), sampleTasks);
  });

  it("aceita array direto na importação e gera id/completed ausentes", () => {
    const imported = parseImportedTasksJson(
      JSON.stringify([
        {
          title: "  Tarefa manual  ",
          startTime: "08:00",
          endTime: "09:30",
          weight: 4,
        },
      ])
    );

    assert.equal(imported.length, 1);
    assert.equal(imported[0].title, "Tarefa manual");
    assert.equal(imported[0].completed, false);
    assert.ok(imported[0].id.length > 0);
  });

  it("rejeita JSON inválido ou tarefas inválidas na importação", () => {
    assert.throws(() => parseImportedTasksJson("{"), /JSON inválido/);
    assert.throws(() => parseImportedTasksJson('{"foo": 123}'), /Formato inválido/);
    assert.throws(
      () =>
        parseImportedTasksJson(
          JSON.stringify([{ id: "x", title: "Bad", startTime: "15:00", endTime: "14:00", weight: 3 }])
        ),
      /posição 1/
    );
  });
});

describe("Datasets de exemplo (src/datasets.ts)", () => {
  it("gera cenário de teste com 8 tarefas válidas e conflitos não triviais de WIS", () => {
    const tasks = createSampleScenarioTasks();
    assert.equal(tasks.length, 8);

    const schedule = solveWeightedIntervalScheduling(tasks);
    assert.equal(schedule.maxWeight, 17);
    assert.equal(schedule.selectedTasks.length, 5);
    assert.equal(schedule.rejectedTasks.length, 3);
  });
});
