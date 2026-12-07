import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeCompletionStats, filterTasks } from "../src/filters.js";
import { PriorityWeight, Task } from "../src/types.js";

function makeTask(id: string, weight: PriorityWeight, completed: boolean): Task {
  return {
    id,
    title: `Tarefa ${id}`,
    startTime: "09:00",
    endTime: "10:00",
    weight,
    completed,
  };
}

describe("Filtros e estatísticas de conclusão (src/filters.ts)", () => {
  const sample: Task[] = [
    makeTask("1", 5, true),
    makeTask("2", 5, false),
    makeTask("3", 3, false),
    makeTask("4", 1, true),
  ];

  it("filtra corretamente por status de conclusão", () => {
    assert.deepEqual(
      filterTasks(sample, { status: "all", weight: 0 }).map((t) => t.id),
      ["1", "2", "3", "4"]
    );
    assert.deepEqual(
      filterTasks(sample, { status: "pending", weight: 0 }).map((t) => t.id),
      ["2", "3"]
    );
    assert.deepEqual(
      filterTasks(sample, { status: "completed", weight: 0 }).map((t) => t.id),
      ["1", "4"]
    );
  });

  it("filtra corretamente por peso combinado com status", () => {
    assert.deepEqual(
      filterTasks(sample, { status: "all", weight: 5 }).map((t) => t.id),
      ["1", "2"]
    );
    assert.deepEqual(
      filterTasks(sample, { status: "pending", weight: 5 }).map((t) => t.id),
      ["2"]
    );
    assert.deepEqual(
      filterTasks(sample, { status: "completed", weight: 3 }),
      []
    );
  });

  it("calcula estatísticas de conclusão corretamente", () => {
    assert.deepEqual(computeCompletionStats([]), {
      total: 0,
      completed: 0,
      pending: 0,
      percent: 0,
    });

    assert.deepEqual(computeCompletionStats(sample), {
      total: 4,
      completed: 2,
      pending: 2,
      percent: 50,
    });

    assert.deepEqual(computeCompletionStats([makeTask("a", 4, true)]), {
      total: 1,
      completed: 1,
      pending: 0,
      percent: 100,
    });
  });
});
