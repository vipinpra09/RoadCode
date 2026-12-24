export type PandaMoodState =
  | 'IDLE'
  | 'HAPPY'
  | 'SLEEPING'
  | 'WAKING_UP'
  | 'ENCOURAGING'
  | 'CELEBRATING'
  | 'EXCITED';

export type PandaEventType =
  | 'LOGIN'
  | 'OPEN_DASHBOARD'
  | 'TOPIC_COMPLETED'
  | 'MILESTONE_5'
  | 'ROADMAP_STARTED'
  | 'ROADMAP_COMPLETED'
  | 'STREAK_MISSED'
  | 'INACTIVE'
  | 'WAKE_UP';

export interface PandaEventPayload {
  type: PandaEventType;
  /** Optional unique key to prevent duplicate triggering of the same event. */
  dedupeKey?: string;
  /** Optional custom title/context (e.g., roadmap title or topic title). */
  contextTitle?: string;
  /** Optional badge text shown alongside the panda during celebrations. */
  badge?: string;
  /** Optional explicit override message. */
  message?: string;
  /** User's name for personalized greetings. */
  userName?: string;
}

export interface PandaPreferences {
  enabled: boolean;
  minimized: boolean;
  soundEnabled: boolean;
  animationsEnabled: boolean;
  /** Inactivity timeout in minutes before panda falls asleep. */
  inactivityMinutes: number;
}

export interface PandaProgressSnapshot {
  totalRoadmaps: number;
  activeRoadmaps: number;
  completedRoadmaps: number;
  totalTopics: number;
  completedTopics: number;
  inProgressTopics: number;
  overallPercentage: number;
  totalLearningHours: number;
  currentStreakDays: number;
  longestStreakDays: number;
}

export interface PandaMessage {
  id: string;
  text: string;
  tone: 'neutral' | 'happy' | 'celebration' | 'encouraging' | 'sleep';
  badge?: string;
  createdAt: number;
}

export const DEFAULT_PANDA_PREFERENCES: PandaPreferences = {
  enabled: true,
  minimized: false,
  soundEnabled: false,
  animationsEnabled: true,
  inactivityMinutes: 2,
};

export const PANDA_PREFS_STORAGE_KEY = 'roadcode-panda-prefs';
export const PANDA_SEEN_EVENTS_STORAGE_KEY = 'roadcode-panda-seen-events';

/** Higher number = higher priority; prevents low-priority states from interrupting celebrations. */
export const PANDA_STATE_PRIORITY: Record<PandaMoodState, number> = {
  IDLE: 0,
  SLEEPING: 1,
  ENCOURAGING: 2,
  WAKING_UP: 3,
  HAPPY: 4,
  EXCITED: 4,
  CELEBRATING: 5,
};

/** Default duration in ms before transient states automatically return to IDLE. */
export const PANDA_STATE_DURATION_MS: Partial<Record<PandaMoodState, number>> = {
  HAPPY: 4200,
  EXCITED: 4600,
  WAKING_UP: 2200,
  ENCOURAGING: 6000,
  CELEBRATING: 7200,
};
