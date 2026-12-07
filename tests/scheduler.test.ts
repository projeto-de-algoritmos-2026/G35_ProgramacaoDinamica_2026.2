import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDpInspectionSteps,
  computeCompatiblePredecessors,
  computeDpTable,
  prepareSortedIntervals,
  solveWeightedIntervalScheduling,
} from "../src/scheduler.js";
import { intervalsOverlap, minutesToTime, timeToMinutes } from "../src/time.js";
import { PriorityWeight, Task } from "../src/types.js";

function makeTask(
  id: string,
  startTime: string,
  endTime: string,
  weight: PriorityWeight,
  title = `Tarefa ${id}`
): Task {
  return {
    id,
    title,
    startTime,
    endTime,
    weight,
    completed: false,
  };
}

/**
 * Oráculo exato por força bruta O(2^n) para validar a otimalidade da DP
 * em cenários determinísticos pseudoaleatórios.
 */
function solveBruteForceMaxWeight(tasks: readonly Task[]): number {
  const n = tasks.length;
  let best = 0;

  for (let mask = 0; mask < 1 << n; mask++) {
    const chosen: Task[] = [];
    let valid = true;
    let weightSum = 0;

    for (let i = 0; i < n; i++) {
      if ((mask & (1 << i)) !== 0) {
        const candidate = tasks[i];
        if (chosen.some((existing) => intervalsOverlap(existing, candidate))) {
          valid = false;
          break;
        }
        chosen.push(candidate);
        weightSum += candidate.weight;
      }
    }

    if (valid && weightSum > best) {
      best = weightSum;
    }
  }

  return best;
}

describe("Weighted Interval Scheduling — Cenários de borda (src/scheduler.ts)", () => {
  it("lida corretamente com lista vazia", () => {
    const result = solveWeightedIntervalScheduling([]);

    assert.equal(result.maxWeight, 0);
    assert.deepEqual(result.selectedTasks, []);
    assert.deepEqual(result.rejectedTasks, []);
    assert.deepEqual(result.sortedTasks, []);
    assert.deepEqual(result.dpTable, [0]);
    assert.deepEqual(result.pArray, [0]);
  });

  it("seleciona tarefa única corretamente", () => {
    const task = makeTask("t1", "09:00", "10:00", 4);
    const result = solveWeightedIntervalScheduling([task]);

    assert.equal(result.maxWeight, 4);
    assert.deepEqual(result.selectedTasks, [task]);
    assert.deepEqual(result.rejectedTasks, []);
    assert.deepEqual(result.pArray, [0, 0]);
    assert.deepEqual(result.dpTable, [0, 4]);
  });

  it("aceita tarefas coladas (10:00–11:00 e 11:00–12:00) sem conflito", () => {
    const t1 = makeTask("t1", "10:00", "11:00", 3);
    const t2 = makeTask("t2", "11:00", "12:00", 4);
    const t3 = makeTask("t3", "12:00", "13:00", 2);

    const result = solveWeightedIntervalScheduling([t3, t1, t2]);

    assert.equal(result.maxWeight, 9);
    assert.deepEqual(
      result.selectedTasks.map((t) => t.id),
      ["t1", "t2", "t3"]
    );
    assert.deepEqual(result.rejectedTasks, []);
    assert.deepEqual(result.pArray, [0, 0, 1, 2]);
    assert.deepEqual(result.dpTable, [0, 3, 7, 9]);
  });

  it("quando todas as tarefas conflitam entre si, seleciona apenas a de maior peso", () => {
    const t1 = makeTask("t1", "09:00", "12:00", 2);
    const t2 = makeTask("t2", "09:30", "11:30", 5);
    const t3 = makeTask("t3", "10:00", "11:00", 3);
    const t4 = makeTask("t4", "08:30", "12:30", 4);

    const result = solveWeightedIntervalScheduling([t1, t2, t3, t4]);

    assert.equal(result.maxWeight, 5);
    assert.deepEqual(
      result.selectedTasks.map((t) => t.id),
      ["t2"]
    );
    assert.equal(result.rejectedTasks.length, 3);
    for (const rejected of result.rejectedTasks) {
      assert.deepEqual(
        rejected.conflictingWith.map((c) => c.id),
        ["t2"]
      );
    }
  });

  it("com pesos iguais, maximiza a quantidade de tarefas compatíveis", () => {
    const longTask = makeTask("long", "08:00", "14:00", 3);
    const s1 = makeTask("s1", "08:00", "10:00", 3);
    const s2 = makeTask("s2", "10:00", "12:00", 3);
    const s3 = makeTask("s3", "12:00", "14:00", 3);

    const result = solveWeightedIntervalScheduling([longTask, s3, s1, s2]);

    assert.equal(result.maxWeight, 9);
    assert.deepEqual(
      result.selectedTasks.map((t) => t.id),
      ["s1", "s2", "s3"]
    );
    assert.equal(result.rejectedTasks.length, 1);
    assert.equal(result.rejectedTasks[0].task.id, "long");
    assert.deepEqual(
      result.rejectedTasks[0].conflictingWith.map((c) => c.id),
      ["s1", "s2", "s3"]
    );
  });

  it("trata empates no horário de término corretamente em p(j) e DP[]", () => {
    const a = makeTask("a", "08:00", "10:00", 5);
    const b = makeTask("b", "09:00", "10:00", 2);
    const c = makeTask("c", "10:00", "11:00", 4);

    const result = solveWeightedIntervalScheduling([c, b, a]);

    assert.deepEqual(
      result.sortedTasks.map((t) => t.id),
      ["a", "b", "c"]
    );
    assert.deepEqual(result.pArray, [0, 0, 0, 2]);
    assert.deepEqual(result.dpTable, [0, 5, 5, 9]);
    assert.equal(result.maxWeight, 9);
    assert.deepEqual(
      result.selectedTasks.map((t) => t.id),
      ["a", "c"]
    );
  });
});

describe("Weighted Interval Scheduling — Otimização DP vs Guloso e Invariantes", () => {
  it("prefere uma única tarefa pesada quando supera duas tarefas menores", () => {
    const a = makeTask("a", "08:00", "10:00", 2);
    const b = makeTask("b", "09:00", "11:00", 5);
    const c = makeTask("c", "10:00", "12:00", 2);

    const result = solveWeightedIntervalScheduling([a, b, c]);

    assert.equal(result.maxWeight, 5);
    assert.deepEqual(
      result.selectedTasks.map((t) => t.id),
      ["b"]
    );
    assert.deepEqual(result.pArray, [0, 0, 0, 1]);
    assert.deepEqual(result.dpTable, [0, 2, 5, 5]);
  });

  it("prefere combinação de tarefas menores cuja soma supera uma tarefa pesada", () => {
    const a = makeTask("a", "08:00", "10:00", 3);
    const b = makeTask("b", "09:00", "11:00", 5);
    const c = makeTask("c", "10:00", "12:00", 3);

    const result = solveWeightedIntervalScheduling([a, b, c]);

    assert.equal(result.maxWeight, 6);
    assert.deepEqual(
      result.selectedTasks.map((t) => t.id),
      ["a", "c"]
    );
    assert.deepEqual(result.pArray, [0, 0, 0, 1]);
    assert.deepEqual(result.dpTable, [0, 3, 5, 6]);
    assert.equal(result.rejectedTasks.length, 1);
    assert.equal(result.rejectedTasks[0].task.id, "b");
    assert.deepEqual(
      result.rejectedTasks[0].conflictingWith.map((t) => t.id),
      ["a", "c"]
    );
  });

  it("resolve cadeia complexa de 6 tarefas com pArray e dpTable exatos", () => {
    // Exemplo clássico de livro-texto (ordenado por término):
    // 1: 08:00-10:00 (w=2), p(1)=0, DP[1]=2
    // 2: 09:00-12:00 (w=4), p(2)=0, DP[2]=4
    // 3: 10:00-13:00 (w=4), p(3)=1, DP[3]=max(4+2, 4)=6
    // 4: 11:00-15:00 (w=5), p(4)=1, DP[4]=max(5+2, 6)=7
    // 5: 13:00-16:00 (w=2), p(5)=3, DP[5]=max(2+6, 7)=8
    // 6: 14:00-17:00 (w=1), p(6)=3, DP[6]=max(1+6, 8)=8
    const tasks = [
      makeTask("6", "14:00", "17:00", 1),
      makeTask("4", "11:00", "15:00", 5),
      makeTask("2", "09:00", "12:00", 4),
      makeTask("5", "13:00", "16:00", 2),
      makeTask("1", "08:00", "10:00", 2),
      makeTask("3", "10:00", "13:00", 4),
    ];

    const originalOrder = tasks.map((t) => t.id);
    const result = solveWeightedIntervalScheduling(tasks);

    // Não muta array de entrada
    assert.deepEqual(
      tasks.map((t) => t.id),
      originalOrder
    );

    assert.deepEqual(
      result.sortedTasks.map((t) => t.id),
      ["1", "2", "3", "4", "5", "6"]
    );
    assert.deepEqual(result.pArray, [0, 0, 0, 1, 1, 3, 3]);
    assert.deepEqual(result.dpTable, [0, 2, 4, 6, 7, 8, 8]);
    assert.equal(result.maxWeight, 8);
    assert.deepEqual(
      result.selectedTasks.map((t) => t.id),
      ["1", "3", "5"]
    );
  });

  it("rejeita tarefas com horários ou pesos inválidos", () => {
    assert.throws(
      () => solveWeightedIntervalScheduling([makeTask("bad1", "12:00", "10:00", 3)]),
      RangeError
    );
    assert.throws(
      () => solveWeightedIntervalScheduling([makeTask("bad2", "10:00", "10:00", 3)]),
      RangeError
    );
    assert.throws(
      () =>
        solveWeightedIntervalScheduling([
          {
            id: "bad3",
            title: "Peso inválido",
            startTime: "10:00",
            endTime: "11:00",
            weight: 9 as PriorityWeight,
            completed: false,
          },
        ]),
      RangeError
    );
  });

  it("coincide exatamente com força bruta O(2^n) em 30 cenários pseudoaleatórios", () => {
    let seed = 20260417;
    const nextRand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    for (let trial = 0; trial < 30; trial++) {
      const count = 9;
      const tasks: Task[] = [];

      for (let i = 0; i < count; i++) {
        // Slots de 15 em 15 minutos entre 06:00 e 22:00
        const startSlot = 24 + Math.floor(nextRand() * 56);
        const durationSlots = 1 + Math.floor(nextRand() * 12);
        const startMin = startSlot * 15;
        const endMin = Math.min(23 * 60 + 45, startMin + durationSlots * 15);
        const weight = (1 + Math.floor(nextRand() * 5)) as PriorityWeight;

        tasks.push(
          makeTask(`t${trial}_${i}`, minutesToTime(startMin), minutesToTime(endMin), weight)
        );
      }

      const sortedIntervals = prepareSortedIntervals(tasks);
      const pArray = computeCompatiblePredecessors(sortedIntervals);
      const dpTable = computeDpTable(sortedIntervals, pArray);
      const result = solveWeightedIntervalScheduling(tasks);
      const expectedMax = solveBruteForceMaxWeight(tasks);

      assert.equal(result.maxWeight, expectedMax);
      assert.equal(result.dpTable[count], expectedMax);
      assert.deepEqual(result.dpTable, dpTable);
      assert.deepEqual(result.pArray, pArray);

      // Soma dos pesos selecionados == maxWeight
      const selectedWeightSum = result.selectedTasks.reduce((sum, t) => sum + t.weight, 0);
      assert.equal(selectedWeightSum, expectedMax);

      // Partição completa
      assert.equal(result.selectedTasks.length + result.rejectedTasks.length, count);

      // Selecionadas em ordem cronológica e sem sobreposição
      for (let i = 1; i < result.selectedTasks.length; i++) {
        const prev = result.selectedTasks[i - 1];
        const curr = result.selectedTasks[i];
        assert.ok(
          timeToMinutes(prev.endTime) <= timeToMinutes(curr.startTime),
          `Sobreposição indevida entre ${prev.id} e ${curr.id}`
        );
      }

      // Toda tarefa rejeitada (peso >= 1) deve conflitar com ao menos 1 selecionada
      for (const rejected of result.rejectedTasks) {
        assert.ok(
          rejected.conflictingWith.length >= 1,
          `Tarefa rejeitada ${rejected.task.id} não conflita com nenhuma selecionada`
        );
        for (const conflict of rejected.conflictingWith) {
          assert.equal(intervalsOverlap(rejected.task, conflict), true);
        }
      }
    }
  });
});

describe("Passos didáticos do Inspetor DP (buildDpInspectionSteps)", () => {
  it("retorna lista vazia para agendamento vazio", () => {
    const schedule = solveWeightedIntervalScheduling([]);
    assert.deepEqual(buildDpInspectionSteps(schedule), []);
  });

  it("gera todos os valores de p(j), inclusão, exclusão, DP[j] e traceback", () => {
    const tasks = [
      makeTask("6", "14:00", "17:00", 1),
      makeTask("4", "11:00", "15:00", 5),
      makeTask("2", "09:00", "12:00", 4),
      makeTask("5", "13:00", "16:00", 2),
      makeTask("1", "08:00", "10:00", 2),
      makeTask("3", "10:00", "13:00", 4),
    ];

    const schedule = solveWeightedIntervalScheduling(tasks);
    const steps = buildDpInspectionSteps(schedule);

    assert.equal(steps.length, 6);
    assert.deepEqual(
      steps.map((s) => ({
        j: s.index,
        id: s.task.id,
        p: s.predecessorIndex,
        inc: s.includeValue,
        exc: s.excludeValue,
        dp: s.dpValue,
        decision: s.decision,
        optimal: s.inOptimalSolution,
      })),
      [
        { j: 1, id: "1", p: 0, inc: 2, exc: 0, dp: 2, decision: "include", optimal: true },
        { j: 2, id: "2", p: 0, inc: 4, exc: 2, dp: 4, decision: "include", optimal: false },
        { j: 3, id: "3", p: 1, inc: 6, exc: 4, dp: 6, decision: "include", optimal: true },
        { j: 4, id: "4", p: 1, inc: 7, exc: 6, dp: 7, decision: "include", optimal: false },
        { j: 5, id: "5", p: 3, inc: 8, exc: 7, dp: 8, decision: "include", optimal: true },
        { j: 6, id: "6", p: 3, inc: 7, exc: 8, dp: 8, decision: "exclude", optimal: false },
      ]
    );
    assert.equal(steps[0].predecessorTask, null);
    assert.equal(steps[2].predecessorTask?.id, "1");
    assert.equal(steps[4].predecessorTask?.id, "3");
  });
});
