import { describe, expect, it } from 'vitest';
import {
  evaluateFeedingStatus,
  resolveLocalSlot,
  type FeedingRecord,
  type ScheduleConfig,
} from '../src/schedule';

const JST_CONFIG: ScheduleConfig = {
  timezoneOffsetMinutes: 540, // UTC+9
  morningStartHour: 4,
  eveningStartHour: 15,
  doubleFeedGuardMinutes: 180,
};

describe('resolveLocalSlot', () => {
  it('assigns morning slot between morningStartHour and eveningStartHour', () => {
    // 2026-12-14 07:30 JST = 2026-12-13 22:30 UTC
    const now = new Date('2026-12-13T22:30:00.000Z');
    const result = resolveLocalSlot(now, 540, 4, 15);
    expect(result.localDate).toBe('2026-12-14');
    expect(result.slot).toBe('morning');
    expect(result.localHour).toBe(7);
  });

  it('assigns evening slot from eveningStartHour onward', () => {
    // 2026-12-14 18:15 JST = 2026-12-14 09:15 UTC
    const now = new Date('2026-12-14T09:15:00.000Z');
    const result = resolveLocalSlot(now, 540, 4, 15);
    expect(result.localDate).toBe('2026-12-14');
    expect(result.slot).toBe('evening');
  });

  it('rolls late-night hours before morningStartHour into previous day evening slot', () => {
    // 2026-12-14 01:20 JST = 2026-12-13 16:20 UTC
    const now = new Date('2026-12-13T16:20:00.000Z');
    const result = resolveLocalSlot(now, 540, 4, 15);
    expect(result.localDate).toBe('2026-12-13');
    expect(result.slot).toBe('evening');
  });
});

describe('evaluateFeedingStatus', () => {
  it('allows feeding when morning has not been fed yet', () => {
    // 2026-12-14 07:30 JST
    const now = new Date('2026-12-13T22:30:00.000Z');
    const history: FeedingRecord[] = [
      {
        id: 1,
        fedAt: '2026-12-13T09:30:00.000Z', // 2026-12-13 18:30 JST
        localDate: '2026-12-13',
        slot: 'evening',
        feederName: 'ママ',
        note: '',
      },
    ];

    const status = evaluateFeedingStatus(now, history, JST_CONFIG);
    expect(status.currentSlot).toBe('morning');
    expect(status.alreadyFedCurrentSlot).toBe(false);
    expect(status.recentlyFed).toBe(false);
    expect(status.stopDoubleFeed).toBe(false);
    expect(status.today.morning).toBeNull();
    expect(status.latest?.feederName).toBe('ママ');
  });

  it('triggers stopDoubleFeed when current morning slot is already recorded', () => {
    // 2026-12-14 08:00 JST
    const now = new Date('2026-12-13T23:00:00.000Z');
    const history: FeedingRecord[] = [
      {
        id: 2,
        fedAt: '2026-12-13T22:15:00.000Z', // 2026-12-14 07:15 JST
        localDate: '2026-12-14',
        slot: 'morning',
        feederName: 'パパ',
        note: '',
      },
    ];

    const status = evaluateFeedingStatus(now, history, JST_CONFIG);
    expect(status.alreadyFedCurrentSlot).toBe(true);
    expect(status.recentlyFed).toBe(true);
    expect(status.stopDoubleFeed).toBe(true);
    expect(status.minutesSinceLastFeed).toBe(45);
    expect(status.today.morning?.feederName).toBe('パパ');
  });

  it('triggers recentlyFed guard even across slot boundary within 180 minutes', () => {
    // 2026-12-14 15:20 JST (evening slot just started), but morning was fed at 14:10 JST
    const now = new Date('2026-12-14T06:20:00.000Z');
    const history: FeedingRecord[] = [
      {
        id: 3,
        fedAt: '2026-12-14T05:10:00.000Z', // 14:10 JST
        localDate: '2026-12-14',
        slot: 'morning',
        feederName: 'わたし',
        note: '',
      },
    ];

    const status = evaluateFeedingStatus(now, history, JST_CONFIG);
    expect(status.currentSlot).toBe('evening');
    expect(status.alreadyFedCurrentSlot).toBe(false);
    expect(status.recentlyFed).toBe(true);
    expect(status.stopDoubleFeed).toBe(true);
    expect(status.minutesSinceLastFeed).toBe(70);
  });
});
