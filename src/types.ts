export type PriorityWeight = 1 | 2 | 3 | 4 | 5;

export interface Task {
  id: string;
  title: string;
  startTime: string; // Formato "HH:MM"
  endTime: string;   // Formato "HH:MM"
  weight: PriorityWeight;
  completed: boolean;
}

export interface TaskInput {
  title: string;
  startTime: string;
  endTime: string;
  weight: number;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export interface ScheduledInterval {
  task: Task;
  startMinutes: number;
  endMinutes: number;
}

export interface RejectedTaskInfo {
  task: Task;
  conflictingWith: Task[];
}

export interface ScheduleResult {
  maxWeight: number;
  selectedTasks: Task[];
  rejectedTasks: RejectedTaskInfo[];
  sortedTasks: Task[];
  dpTable: number[];
  pArray: number[];
}

export interface DpInspectionStep {
  index: number;
  task: Task;
  predecessorIndex: number;
  predecessorTask: Task | null;
  includeValue: number;
  excludeValue: number;
  dpValue: number;
  decision: "include" | "exclude";
  inOptimalSolution: boolean;
}

export type FocusMode = "in_progress" | "upcoming" | "high_weight_fallback" | "empty";

export type CompletionFilter = "all" | "pending" | "completed";

export interface TaskFilterState {
  status: CompletionFilter;
  weight: 0 | PriorityWeight;
}

export interface CompletionStats {
  total: number;
  completed: number;
  pending: number;
  percent: number;
}

export interface FocusState {
  mode: FocusMode;
  task: Task | null;
  progressPercent?: number;
  detailText: string;
}
