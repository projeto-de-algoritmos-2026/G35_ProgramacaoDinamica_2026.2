import { minutesToTime, timeToMinutes } from "./time.js";
import { ScheduleResult, Task } from "./types.js";

export const DEFAULT_TIMELINE_START_MINUTES = 6 * 60; // 06:00
export const DEFAULT_TIMELINE_END_MINUTES = 24 * 60; // 24:00 (rótulo final 23:59)

export interface TimelineTick {
  minutes: number;
  label: string;
  leftPercent: number;
}

export interface TimelineBlock {
  task: Task;
  status: "optimal" | "rejected";
  startMinutes: number;
  endMinutes: number;
  leftPercent: number;
  widthPercent: number;
  conflictingTitles: string[];
}

export interface TimelineLayout {
  windowStartMinutes: number;
  windowEndMinutes: number;
  totalMinutes: number;
  ticks: TimelineTick[];
  optimalBlocks: TimelineBlock[];
  rejectedLanes: TimelineBlock[][];
  nowPercent: number | null;
  nowLabel: string | null;
}

function toPercent(value: number, total: number): number {
  return Math.max(0, Math.min(100, (value / total) * 100));
}

function buildTicks(windowStartMinutes: number, windowEndMinutes: number): TimelineTick[] {
  const totalMinutes = windowEndMinutes - windowStartMinutes;
  const ticks: TimelineTick[] = [];

  for (let m = windowStartMinutes; m < windowEndMinutes; m += 120) {
    ticks.push({
      minutes: m,
      label: minutesToTime(m),
      leftPercent: toPercent(m - windowStartMinutes, totalMinutes),
    });
  }

  ticks.push({
    minutes: windowEndMinutes - 1,
    label: "23:59",
    leftPercent: 100,
  });

  return ticks;
}

/**
 * Empacota blocos potencialmente sobrepostos em faixas horizontais (lanes)
 * sem sobreposição visual, preservando ordem cronológica.
 */
export function packBlocksIntoLanes(blocks: readonly TimelineBlock[]): TimelineBlock[][] {
  const sorted = [...blocks].sort(
    (a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes
  );

  const lanes: TimelineBlock[][] = [];
  const laneEndMinutes: number[] = [];

  for (const block of sorted) {
    let placed = false;
    for (let i = 0; i < lanes.length; i++) {
      if (laneEndMinutes[i] <= block.startMinutes) {
        lanes[i].push(block);
        laneEndMinutes[i] = block.endMinutes;
        placed = true;
        break;
      }
    }

    if (!placed) {
      lanes.push([block]);
      laneEndMinutes.push(block.endMinutes);
    }
  }

  return lanes;
}

/**
 * Calcula o layout proporcional da Timeline Visual do Dia (padrão 06:00–23:59,
 * expandindo automaticamente para 00:00 se houver tarefas antes das 06:00).
 */
export function computeTimelineLayout(schedule: ScheduleResult, now?: Date): TimelineLayout {
  const allTasks = [
    ...schedule.selectedTasks,
    ...schedule.rejectedTasks.map((entry) => entry.task),
  ];

  let windowStartMinutes = DEFAULT_TIMELINE_START_MINUTES;
  for (const task of allTasks) {
    const startMin = timeToMinutes(task.startTime);
    if (startMin < windowStartMinutes) {
      // Alinha para baixo em múltiplos de 2h para manter os marcadores regulares
      windowStartMinutes = Math.floor(startMin / 120) * 120;
    }
  }

  const windowEndMinutes = DEFAULT_TIMELINE_END_MINUTES;
  const totalMinutes = windowEndMinutes - windowStartMinutes;

  const toBlock = (
    task: Task,
    status: "optimal" | "rejected",
    conflictingTitles: string[]
  ): TimelineBlock => {
    const startMinutes = timeToMinutes(task.startTime);
    const endMinutes = timeToMinutes(task.endTime);
    return {
      task,
      status,
      startMinutes,
      endMinutes,
      leftPercent: toPercent(startMinutes - windowStartMinutes, totalMinutes),
      widthPercent: toPercent(endMinutes - startMinutes, totalMinutes),
      conflictingTitles,
    };
  };

  const optimalBlocks = schedule.selectedTasks.map((task) => toBlock(task, "optimal", []));
  const rejectedBlocks = schedule.rejectedTasks.map((entry) =>
    toBlock(
      entry.task,
      "rejected",
      entry.conflictingWith.map((conflict) => conflict.title)
    )
  );
  const rejectedLanes = packBlocksIntoLanes(rejectedBlocks);

  let nowPercent: number | null = null;
  let nowLabel: string | null = null;
  if (now) {
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    if (currentMinutes >= windowStartMinutes && currentMinutes <= windowEndMinutes) {
      nowPercent = toPercent(currentMinutes - windowStartMinutes, totalMinutes);
      nowLabel = minutesToTime(Math.min(1439, currentMinutes));
    }
  }

  return {
    windowStartMinutes,
    windowEndMinutes,
    totalMinutes,
    ticks: buildTicks(windowStartMinutes, windowEndMinutes),
    optimalBlocks,
    rejectedLanes,
    nowPercent,
    nowLabel,
  };
}
