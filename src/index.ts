import { Hono } from 'hono';
import { renderSVG } from 'uqr';
import {
  evaluateFeedingStatus,
  resolveLocalSlot,
  type FeedingRecord,
  type FeedingSlot,
  type HouseholdSettings,
} from './schedule';

export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  TIMEZONE_OFFSET_MINUTES?: string;
  MORNING_START_HOUR?: string;
  EVENING_START_HOUR?: string;
  DOUBLE_FEED_GUARD_MINUTES?: string;
  FAMILY_KEY?: string;
}

interface FeedingRow {
  id: number;
  fed_at: string;
  local_date: string;
  slot: FeedingSlot;
  feeder_name: string;
  note: string | null;
}

interface SettingsRow {
  dog_name: string;
  family_members: string;
  morning_start_hour: number;
  evening_start_hour: number;
}

const DEFAULT_SETTINGS: HouseholdSettings = {
  dogName: 'わんこ',
  familyMembers: ['パパ', 'ママ', 'わたし'],
  morningStartHour: 4,
  eveningStartHour: 15,
};

const initializedDbs = new WeakSet<D1Database>();

async function ensureSchema(db: D1Database): Promise<void> {
  if (initializedDbs.has(db)) return;
  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS feedings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        fed_at TEXT NOT NULL,
        local_date TEXT NOT NULL,
        slot TEXT NOT NULL CHECK (slot IN ('morning', 'evening')),
        feeder_name TEXT NOT NULL,
        note TEXT DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_feedings_fed_at ON feedings (fed_at DESC)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_feedings_local_date_slot ON feedings (local_date, slot)`),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        dog_name TEXT NOT NULL DEFAULT 'わんこ',
        family_members TEXT NOT NULL DEFAULT '["パパ","ママ","わたし"]',
        morning_start_hour INTEGER NOT NULL DEFAULT 4,
        evening_start_hour INTEGER NOT NULL DEFAULT 15,
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )
    `),
    db.prepare(`
      INSERT OR IGNORE INTO settings (id, dog_name, family_members, morning_start_hour, evening_start_hour)
      VALUES (1, 'わんこ', '["パパ","ママ","わたし"]', 4, 15)
    `),
  ]);
  initializedDbs.add(db);
}

function parseIntEnv(value: string | undefined, fallback: number): number {
  if (value === undefined || value === '') return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

function mapFeedingRow(row: FeedingRow): FeedingRecord {
  return {
    id: row.id,
    fedAt: row.fed_at,
    localDate: row.local_date,
    slot: row.slot,
    feederName: row.feeder_name,
    note: row.note ?? '',
  };
}

async function loadSettings(db: D1Database, env: Env): Promise<HouseholdSettings> {
  const row = await db
    .prepare('SELECT dog_name, family_members, morning_start_hour, evening_start_hour FROM settings WHERE id = 1')
    .first<SettingsRow>();

  if (!row) {
    return {
      ...DEFAULT_SETTINGS,
      morningStartHour: parseIntEnv(env.MORNING_START_HOUR, DEFAULT_SETTINGS.morningStartHour),
      eveningStartHour: parseIntEnv(env.EVENING_START_HOUR, DEFAULT_SETTINGS.eveningStartHour),
    };
  }

  let familyMembers = DEFAULT_SETTINGS.familyMembers;
  try {
    const parsed = JSON.parse(row.family_members);
    if (Array.isArray(parsed) && parsed.length > 0) {
      familyMembers = parsed
        .map((m) => String(m).trim())
        .filter((m) => m.length > 0)
        .slice(0, 10);
    }
  } catch {
    // Keep defaults if malformed
  }

  return {
    dogName: row.dog_name?.trim() || DEFAULT_SETTINGS.dogName,
    familyMembers: familyMembers.length > 0 ? familyMembers : DEFAULT_SETTINGS.familyMembers,
    morningStartHour: row.morning_start_hour,
    eveningStartHour: row.evening_start_hour,
  };
}

async function loadHistory(db: D1Database, limit = 20): Promise<FeedingRecord[]> {
  const result = await db
    .prepare(
      'SELECT id, fed_at, local_date, slot, feeder_name, note FROM feedings ORDER BY fed_at DESC, id DESC LIMIT ?',
    )
    .bind(limit)
    .all<FeedingRow>();

  return (result.results ?? []).map(mapFeedingRow);
}

async function buildStatusPayload(db: D1Database, env: Env, now: Date) {
  const settings = await loadSettings(db, env);
  const history = await loadHistory(db, 20);
  const timezoneOffsetMinutes = parseIntEnv(env.TIMEZONE_OFFSET_MINUTES, 540);
  const doubleFeedGuardMinutes = parseIntEnv(env.DOUBLE_FEED_GUARD_MINUTES, 180);

  const evaluation = evaluateFeedingStatus(now, history, {
    timezoneOffsetMinutes,
    morningStartHour: settings.morningStartHour,
    eveningStartHour: settings.eveningStartHour,
    doubleFeedGuardMinutes,
  });

  return {
    now: now.toISOString(),
    timezoneOffsetMinutes,
    doubleFeedGuardMinutes,
    authRequired: Boolean(env.FAMILY_KEY && env.FAMILY_KEY.trim().length > 0),
    ...evaluation,
    settings,
    history,
  };
}

export function createApp(getNow: () => Date = () => new Date()) {
  const app = new Hono<{ Bindings: Env }>();

  // Prevent browser/CDN/SW caching on API endpoints so feeding status is always real-time.
  app.use('/api/*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store, no-cache, must-revalidate');
  });

  // Optional shared family key check (only enforced if FAMILY_KEY secret is configured).
  app.use('/api/*', async (c, next) => {
    const configuredKey = c.env.FAMILY_KEY?.trim();
    if (configuredKey) {
      const provided = c.req.header('X-Family-Key')?.trim() || c.req.query('k')?.trim() || '';
      if (!provided || !timingSafeEqual(provided, configuredKey)) {
        return c.json(
          {
            error: 'unauthorized',
            authRequired: true,
            message: '家族の合言葉が必要です',
          },
          401,
        );
      }
    }
    await next();
  });

  app.get('/api/status', async (c) => {
    await ensureSchema(c.env.DB);
    const payload = await buildStatusPayload(c.env.DB, c.env, getNow());
    return c.json(payload);
  });

  app.post('/api/feedings', async (c) => {
    await ensureSchema(c.env.DB);

    let body: { feederName?: unknown; slot?: unknown; force?: unknown; note?: unknown };
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'invalid_json', message: 'リクエスト形式が不正です' }, 400);
    }

    const feederName = typeof body.feederName === 'string' ? body.feederName.trim() : '';
    if (!feederName || feederName.length > 24) {
      return c.json(
        { error: 'invalid_feeder', message: '担当者の名前を1〜24文字で入力してください' },
        400,
      );
    }

    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 100) : '';
    const force = body.force === true;
    const now = getNow();

    const currentStatus = await buildStatusPayload(c.env.DB, c.env, now);

    const requestedSlot: FeedingSlot =
      body.slot === 'morning' || body.slot === 'evening' ? body.slot : currentStatus.currentSlot;

    const slotAlreadyDone =
      requestedSlot === 'morning'
        ? currentStatus.today.morning !== null
        : currentStatus.today.evening !== null;

    if (!force && (slotAlreadyDone || currentStatus.recentlyFed)) {
      return c.json(
        {
          error: 'double_feed_guard',
          message: 'すでに給餌済み、または直近で給餌されています。二重給餌にご注意ください。',
          status: currentStatus,
        },
        409,
      );
    }

    const localSlot = resolveLocalSlot(
      now,
      currentStatus.timezoneOffsetMinutes,
      currentStatus.settings.morningStartHour,
      currentStatus.settings.eveningStartHour,
    );

    const insertResult = await c.env.DB.prepare(
      'INSERT INTO feedings (fed_at, local_date, slot, feeder_name, note) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(now.toISOString(), localSlot.localDate, requestedSlot, feederName, note)
      .run();

    const createdId = Number(insertResult.meta?.last_row_id ?? 0);
    const updatedStatus = await buildStatusPayload(c.env.DB, c.env, now);

    return c.json(
      {
        createdId,
        ...updatedStatus,
      },
      201,
    );
  });

  app.delete('/api/feedings/:id', async (c) => {
    await ensureSchema(c.env.DB);
    const id = Number.parseInt(c.req.param('id'), 10);
    if (!Number.isInteger(id) || id <= 0) {
      return c.json({ error: 'invalid_id', message: '不正なIDです' }, 400);
    }

    const result = await c.env.DB.prepare('DELETE FROM feedings WHERE id = ?').bind(id).run();
    const deleted = (result.meta?.changes ?? 0) > 0;
    if (!deleted) {
      return c.json({ error: 'not_found', message: '対象の記録が見つかりませんでした' }, 404);
    }

    const updatedStatus = await buildStatusPayload(c.env.DB, c.env, getNow());
    return c.json({ deletedId: id, ...updatedStatus });
  });

  app.put('/api/settings', async (c) => {
    await ensureSchema(c.env.DB);

    let body: {
      dogName?: unknown;
      familyMembers?: unknown;
      morningStartHour?: unknown;
      eveningStartHour?: unknown;
    };
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'invalid_json', message: 'リクエスト形式が不正です' }, 400);
    }

    const current = await loadSettings(c.env.DB, c.env);

    const dogName =
      typeof body.dogName === 'string' && body.dogName.trim().length > 0
        ? body.dogName.trim().slice(0, 20)
        : current.dogName;

    let familyMembers = current.familyMembers;
    if (Array.isArray(body.familyMembers)) {
      const cleaned = Array.from(
        new Set(
          body.familyMembers
            .map((m) => (typeof m === 'string' ? m.trim().slice(0, 20) : ''))
            .filter((m) => m.length > 0),
        ),
      ).slice(0, 10);
      if (cleaned.length === 0) {
        return c.json(
          { error: 'invalid_members', message: '家族メンバーを1人以上登録してください' },
          400,
        );
      }
      familyMembers = cleaned;
    }

    const morningStartHour =
      typeof body.morningStartHour === 'number' && Number.isInteger(body.morningStartHour)
        ? body.morningStartHour
        : current.morningStartHour;

    const eveningStartHour =
      typeof body.eveningStartHour === 'number' && Number.isInteger(body.eveningStartHour)
        ? body.eveningStartHour
        : current.eveningStartHour;

    if (
      morningStartHour < 0 ||
      morningStartHour > 11 ||
      eveningStartHour < 12 ||
      eveningStartHour > 23
    ) {
      return c.json(
        {
          error: 'invalid_hours',
          message: '朝は0〜11時、夜は12〜23時の範囲で設定してください',
        },
        400,
      );
    }

    await c.env.DB.prepare(
      `UPDATE settings
       SET dog_name = ?, family_members = ?, morning_start_hour = ?, evening_start_hour = ?,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = 1`,
    )
      .bind(dogName, JSON.stringify(familyMembers), morningStartHour, eveningStartHour)
      .run();

    const updatedStatus = await buildStatusPayload(c.env.DB, c.env, getNow());
    return c.json(updatedStatus);
  });

  // Self-contained QR SVG endpoint (no external QR API dependency)
  app.get('/api/qr.svg', (c) => {
    const reqUrl = new URL(c.req.url);
    const customTarget = c.req.query('url')?.trim();

    let targetUrl: string;
    if (customTarget && (customTarget.startsWith('http://') || customTarget.startsWith('https://'))) {
      targetUrl = customTarget;
    } else {
      const bowlUrl = new URL(reqUrl.origin);
      bowlUrl.searchParams.set('src', 'qr');
      const key = c.env.FAMILY_KEY?.trim();
      if (key) {
        bowlUrl.searchParams.set('k', key);
      }
      targetUrl = bowlUrl.toString();
    }

    const svg = renderSVG(targetUrl, {
      ecc: 'M',
      border: 2,
      pixelSize: 10,
      whiteColor: '#FFFFFF',
      blackColor: '#2B2118',
    });

    return c.body(svg, 200, {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'no-store',
    });
  });

  // Fallback to static PWA assets
  app.all('*', async (c) => {
    if (c.env.ASSETS) {
      return c.env.ASSETS.fetch(c.req.raw);
    }
    return c.notFound();
  });

  return app;
}

const app = createApp();
export default app;
