export type FeedingSlot = 'morning' | 'evening';

export interface FeedingRecord {
  id: number;
  fedAt: string;
  localDate: string;
  slot: FeedingSlot;
  feederName: string;
  note: string;
}

export interface HouseholdSettings {
  dogName: string;
  familyMembers: string[];
  morningStartHour: number;
  eveningStartHour: number;
}

export interface ScheduleConfig {
  timezoneOffsetMinutes: number;
  morningStartHour: number;
  eveningStartHour: number;
  doubleFeedGuardMinutes: number;
}

export interface LocalSlotInfo {
  localDate: string; // YYYY-MM-DD (rolled back by 1 day before morningStartHour)
  slot: FeedingSlot;
  localHour: number;
  localMinute: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatUtcYmd(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/**
 * Computes the household's local feeding date and slot (morning / evening) for a given instant.
 * Hours before `morningStartHour` (e.g., 00:00–03:59) belong to the previous day's `evening` slot
 * so late-night feedings never falsely mark the upcoming morning meal as completed.
 */
export function resolveLocalSlot(
  now: Date,
  timezoneOffsetMinutes: number,
  morningStartHour: number,
  eveningStartHour: number,
): LocalSlotInfo {
  const shiftedMs = now.getTime() + timezoneOffsetMinutes * 60_000;
  const shifted = new Date(shiftedMs);
  const localHour = shifted.getUTCHours();
  const localMinute = shifted.getUTCMinutes();

  if (localHour < morningStartHour) {
    const prevDay = new Date(shiftedMs - 24 * 60 * 60_000);
    return {
      localDate: formatUtcYmd(prevDay),
      slot: 'evening',
      localHour,
      localMinute,
    };
  }

  const slot: FeedingSlot =
    localHour >= morningStartHour && localHour < eveningStartHour ? 'morning' : 'evening';

  return {
    localDate: formatUtcYmd(shifted),
    slot,
    localHour,
    localMinute,
  };
}

export interface FeedingEvaluation {
  currentLocalDate: string;
  currentSlot: FeedingSlot;
  today: {
    morning: FeedingRecord | null;
    evening: FeedingRecord | null;
  };
  latest: FeedingRecord | null;
  minutesSinceLastFeed: number | null;
  alreadyFedCurrentSlot: boolean;
  recentlyFed: boolean;
  stopDoubleFeed: boolean;
}

export function evaluateFeedingStatus(
  now: Date,
  history: FeedingRecord[],
  config: ScheduleConfig,
): FeedingEvaluation {
  const slotInfo = resolveLocalSlot(
    now,
    config.timezoneOffsetMinutes,
    config.morningStartHour,
    config.eveningStartHour,
  );

  // History is expected sorted newest-first by fedAt DESC, id DESC.
  const latest = history.length > 0 ? history[0] : null;

  let todayMorning: FeedingRecord | null = null;
  let todayEvening: FeedingRecord | null = null;

  for (const item of history) {
    if (item.localDate !== slotInfo.localDate) continue;
    if (item.slot === 'morning' && !todayMorning) {
      todayMorning = item;
    } else if (item.slot === 'evening' && !todayEvening) {
      todayEvening = item;
    }
  }

  let minutesSinceLastFeed: number | null = null;
  if (latest) {
    const diffMs = now.getTime() - new Date(latest.fedAt).getTime();
    minutesSinceLastFeed = Math.max(0, Math.floor(diffMs / 60_000));
  }

  const alreadyFedCurrentSlot =
    slotInfo.slot === 'morning' ? todayMorning !== null : todayEvening !== null;

  const recentlyFed =
    minutesSinceLastFeed !== null && minutesSinceLastFeed < config.doubleFeedGuardMinutes;

  return {
    currentLocalDate: slotInfo.localDate,
    currentSlot: slotInfo.slot,
    today: {
      morning: todayMorning,
      evening: todayEvening,
    },
    latest,
    minutesSinceLastFeed,
    alreadyFedCurrentSlot,
    recentlyFed,
    stopDoubleFeed: alreadyFedCurrentSlot || recentlyFed,
  };
}
