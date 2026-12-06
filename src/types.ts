export type PriorityWeight = 1 | 2 | 3 | 4 | 5;

export interface Task {
  id: string;
  title: string;
  startTime: string; // Formato "HH:MM"
  endTime: string;   // Formato "HH:MM"
  weight: PriorityWeight;
  completed: boolean;
}

export interface RejectedTaskInfo {
  task: Task;
  conflictingWith: Task[];
}

export interface ScheduleResult {
  maxWeight: number;
  selectedTasks: Task[];
  rejectedTasks: RejectedTaskInfo[];
}

export type FocusMode = "in_progress" | "upcoming" | "high_weight_fallback" | "empty";

export interface FocusState {
  mode: FocusMode;
  task: Task | null;
  progressPercent?: number;
  detailText: string;
}
