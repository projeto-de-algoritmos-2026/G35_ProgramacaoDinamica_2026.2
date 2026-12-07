import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { solveWeightedIntervalScheduling } from "../src/scheduler.js";
import { computeTimelineLayout, packBlocksIntoLanes, TimelineBlock } from "../src/timeline.js";
import { PriorityWeight, Task } from "../src/types.js";

function makeTask(
  id: string,
  startTime: string,
  endTime: string,
  weight: PriorityWeight
): Task {
  return {
    id,
    title: `Tarefa ${id}`,
    startTime,
    endTime,
    weight,
    completed: false,
  };
}

describe("Timeline Visual do Dia (src/timeline.ts)", () => {
  it("usa janela padrão 06:00–24:00 e posiciona blocos proporcionalmente à duração", () => {
    const tasks = [
      makeTask("opt", "06:00", "15:00", 5), // 9h de 18h = 50%
      makeTask("rej", "12:00", "15:00", 2), // começa em 6h (33.33%), largura 3h (16.67%)
    ];
    const schedule = solveWeightedIntervalScheduling(tasks);
    const layout = computeTimelineLayout(schedule, new Date(2026, 11, 7, 15, 0, 0));

    assert.equal(layout.windowStartMinutes, 360);
    assert.equal(layout.windowEndMinutes, 1440);
    assert.equal(layout.optimalBlocks.length, 1);
    assert.equal(layout.rejectedLanes.length, 1);

    assert.equal(layout.optimalBlocks[0].leftPercent, 0);
    assert.equal(layout.optimalBlocks[0].widthPercent, 50);

    const rejectedBlock = layout.rejectedLanes[0][0];
    assert.ok(Math.abs(rejectedBlock.leftPercent - (360 / 1080) * 100) < 0.001);
    assert.ok(Math.abs(rejectedBlock.widthPercent - (180 / 1080) * 100) < 0.001);
    assert.deepEqual(rejectedBlock.conflictingTitles, ["Tarefa opt"]);
    assert.equal(layout.nowPercent, 50);
    assert.equal(layout.nowLabel, "15:00");
  });

  it("expande a janela antes das 06:00 quando há tarefa na madrugada", () => {
    const tasks = [makeTask("early", "03:00", "07:00", 4)];
    const schedule = solveWeightedIntervalScheduling(tasks);
    const layout = computeTimelineLayout(schedule, new Date(2026, 11, 7, 1, 0, 0));

    assert.equal(layout.windowStartMinutes, 120); // alinhado para 02:00
    assert.equal(layout.ticks[0].label, "02:00");
    assert.equal(layout.nowPercent, null);
  });

  it("empacota blocos conflitantes sobrepostos em múltiplas faixas sem colisão", () => {
    const blocks: TimelineBlock[] = [
      {
        task: makeTask("a", "09:00", "12:00", 2),
        status: "rejected",
        startMinutes: 540,
        endMinutes: 720,
        leftPercent: 0,
        widthPercent: 10,
        conflictingTitles: [],
      },
      {
        task: makeTask("b", "10:00", "11:30", 2),
        status: "rejected",
        startMinutes: 600,
        endMinutes: 690,
        leftPercent: 0,
        widthPercent: 10,
        conflictingTitles: [],
      },
      {
        task: makeTask("c", "12:00", "13:00", 2),
        status: "rejected",
        startMinutes: 720,
        endMinutes: 780,
        leftPercent: 0,
        widthPercent: 10,
        conflictingTitles: [],
      },
    ];

    const lanes = packBlocksIntoLanes(blocks);
    assert.equal(lanes.length, 2);
    assert.deepEqual(
      lanes[0].map((b) => b.task.id),
      ["a", "c"]
    );
    assert.deepEqual(
      lanes[1].map((b) => b.task.id),
      ["b"]
    );
  });
});
