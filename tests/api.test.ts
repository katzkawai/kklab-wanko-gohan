import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { createApp, type Env } from '../src/index';

/**
 * Minimal in-memory D1Database adapter backed by Node's built-in SQLite (node:sqlite)
 * so API endpoints are tested against real SQL queries.
 */
function createInMemoryD1(): D1Database {
  const sqlite = new DatabaseSync(':memory:');

  const makeStatement = (sql: string, params: unknown[] = []) => {
    const stmtObj = {
      bind(...values: unknown[]) {
        return makeStatement(sql, values);
      },
      async first<T = unknown>() {
        const stmt = sqlite.prepare(sql);
        const row = stmt.get(...(params as never[]));
        return (row ?? null) as T | null;
      },
      async all<T = unknown>() {
        const stmt = sqlite.prepare(sql);
        const rows = stmt.all(...(params as never[]));
        return {
          results: rows as T[],
          success: true,
          meta: {
            duration: 0,
            changes: 0,
            last_row_id: 0,
            rows_read: rows.length,
            rows_written: 0,
            size_after: 0,
            changed_db: false,
          },
        };
      },
      async run() {
        const stmt = sqlite.prepare(sql);
        const info = stmt.run(...(params as never[]));
        return {
          results: [],
          success: true,
          meta: {
            duration: 0,
            changes: Number(info.changes ?? 0),
            last_row_id: Number(info.lastInsertRowid ?? 0),
            rows_read: 0,
            rows_written: Number(info.changes ?? 0),
            size_after: 0,
            changed_db: Number(info.changes ?? 0) > 0,
          },
        };
      },
    };
    return stmtObj;
  };

  return {
    prepare(sql: string) {
      return makeStatement(sql) as unknown as D1PreparedStatement;
    },
    async batch(statements: D1PreparedStatement[]) {
      const results = [];
      for (const s of statements) {
        results.push(await s.run());
      }
      return results;
    },
    async exec(sql: string) {
      sqlite.exec(sql);
      return { count: 1, duration: 0 };
    },
    async dump() {
      return new ArrayBuffer(0);
    },
  } as unknown as D1Database;
}

function makeEnv(overrides: Partial<Env> = {}): Env {
  return {
    DB: createInMemoryD1(),
    TIMEZONE_OFFSET_MINUTES: '540',
    MORNING_START_HOUR: '4',
    EVENING_START_HOUR: '15',
    DOUBLE_FEED_GUARD_MINUTES: '180',
    ...overrides,
  };
}

describe('Wanko Gohan Worker API', () => {
  it('records feeding, blocks accidental duplicate with 409, and supports undo delete', async () => {
    // 2026-12-14 07:30 JST
    let now = new Date('2026-12-13T22:30:00.000Z');
    const app = createApp(() => now);
    const env = makeEnv();

    // 1. Initial status: morning not fed yet
    const res1 = await app.request('/api/status', {}, env);
    expect(res1.status).toBe(200);
    const s1 = (await res1.json()) as Record<string, unknown>;
    expect(s1.currentSlot).toBe('morning');
    expect(s1.stopDoubleFeed).toBe(false);

    // 2. Record morning feeding by ママ
    const res2 = await app.request(
      '/api/feedings',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feederName: 'ママ' }),
      },
      env,
    );
    expect(res2.status).toBe(201);
    const s2 = (await res2.json()) as {
      createdId: number;
      stopDoubleFeed: boolean;
      alreadyFedCurrentSlot: boolean;
      latest: { feederName: string; slot: string };
    };
    expect(s2.createdId).toBeGreaterThan(0);
    expect(s2.stopDoubleFeed).toBe(true);
    expect(s2.alreadyFedCurrentSlot).toBe(true);
    expect(s2.latest.feederName).toBe('ママ');

    // 3. 10 minutes later, パパ accidentally tries to feed again -> 409 Conflict!
    now = new Date('2026-12-13T22:40:00.000Z');
    const res3 = await app.request(
      '/api/feedings',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feederName: 'パパ' }),
      },
      env,
    );
    expect(res3.status).toBe(409);
    const s3 = (await res3.json()) as { error: string };
    expect(s3.error).toBe('double_feed_guard');

    // 4. Undo (delete) the record restores open feeding state
    const res4 = await app.request(`/api/feedings/${s2.createdId}`, { method: 'DELETE' }, env);
    expect(res4.status).toBe(200);
    const s4 = (await res4.json()) as { stopDoubleFeed: boolean; history: unknown[] };
    expect(s4.stopDoubleFeed).toBe(false);
    expect(s4.history).toHaveLength(0);
  });

  it('updates household settings and returns them on status', async () => {
    const app = createApp(() => new Date('2026-12-13T22:30:00.000Z'));
    const env = makeEnv();

    const putRes = await app.request(
      '/api/settings',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dogName: 'むぎ',
          familyMembers: ['父', '母', '太郎'],
          morningStartHour: 5,
          eveningStartHour: 16,
        }),
      },
      env,
    );
    expect(putRes.status).toBe(200);
    const updated = (await putRes.json()) as {
      settings: { dogName: string; familyMembers: string[]; morningStartHour: number };
    };
    expect(updated.settings.dogName).toBe('むぎ');
    expect(updated.settings.familyMembers).toEqual(['父', '母', '太郎']);
    expect(updated.settings.morningStartHour).toBe(5);
  });

  it('enforces optional FAMILY_KEY when configured and generates QR SVG', async () => {
    const app = createApp(() => new Date('2026-12-13T22:30:00.000Z'));
    const env = makeEnv({ FAMILY_KEY: 'shiba2026' });

    const unauth = await app.request('/api/status', {}, env);
    expect(unauth.status).toBe(401);

    const auth = await app.request(
      '/api/status',
      { headers: { 'X-Family-Key': 'shiba2026' } },
      env,
    );
    expect(auth.status).toBe(200);

    const qrRes = await app.request(
      'https://gohan.example.com/api/qr.svg?k=shiba2026',
      {},
      env,
    );
    expect(qrRes.status).toBe(200);
    expect(qrRes.headers.get('Content-Type')).toContain('image/svg+xml');
    const svg = await qrRes.text();
    expect(svg).toContain('<svg');
  });
});
