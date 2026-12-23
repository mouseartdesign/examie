import { attachDatabasePool } from "@neon/functions";
import { DeleteObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
attachDatabasePool(pool);

const authBaseUrl = process.env.NEON_AUTH_BASE_URL;
const jwksUrl = process.env.NEON_AUTH_JWKS_URL;
if (!authBaseUrl || !jwksUrl) throw new Error("Neon Auth environment is required");
const jwks = createRemoteJWKSet(new URL(jwksUrl));
const issuer = new URL(authBaseUrl).origin;

const s3 = new S3Client({
  endpoint: process.env.AWS_ENDPOINT_URL_S3,
  region: process.env.AWS_REGION,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "GET, PUT, PATCH, POST, DELETE, OPTIONS",
};

const encoder = new TextEncoder();
const toHex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
const randomToken = () => toHex(crypto.getRandomValues(new Uint8Array(32)).buffer);
const sha256 = async (value: string) => toHex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
const institutionSlug = (value: unknown) =>
  String(value || "institution")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "institution";
const hashPin = async (pin: string, salt: string) => {
  const key = await crypto.subtle.importKey("raw", encoder.encode(pin), "PBKDF2", false, ["deriveBits"]);
  return toHex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(salt), iterations: 120000 }, key, 256));
};

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: corsHeaders });

async function userIdFromRequest(request: Request): Promise<string | null> {
  const authorization = request.headers.get("authorization");
  if (!authorization?.toLowerCase().startsWith("bearer ")) return null;
  const token = authorization.slice(7);
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer });
    return payload.sub || null;
  } catch {
    const session = await pool.query(
      `SELECT "userId"::text AS user_id
       FROM neon_auth.session
       WHERE token = $1 AND "expiresAt" > now()
       LIMIT 1`,
      [token],
    );
    return session.rows[0]?.user_id ?? null;
  }
}

async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_profiles (
      user_id text PRIMARY KEY,
      email text NOT NULL DEFAULT '',
      college_name text NOT NULL DEFAULT '',
      whatsapp_number text NOT NULL DEFAULT '',
      needs_onboarding boolean NOT NULL DEFAULT false,
      subscription_plan text NOT NULL DEFAULT 'Free',
      status text NOT NULL DEFAULT 'active',
      expires_at bigint,
      usage_stats jsonb NOT NULL DEFAULT '{"students":0,"halls":0,"exams":0}'::jsonb,
      created_at bigint NOT NULL,
      last_login bigint NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS user_app_state (
      user_id text PRIMARY KEY,
      state jsonb NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS app_reviews (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      user_id text NOT NULL,
      email text NOT NULL,
      college_name text NOT NULL DEFAULT '',
      rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
      review text NOT NULL DEFAULT '',
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS invigilator_portals (
      user_id text PRIMARY KEY REFERENCES user_profiles(user_id) ON DELETE CASCADE,
      slug text NOT NULL UNIQUE,
      enabled boolean NOT NULL DEFAULT false,
      session_times jsonb NOT NULL DEFAULT '{"Morning":"09:30 AM","Afternoon":"01:30 PM","Evening":"05:00 PM"}'::jsonb,
      pin_salt text,
      pin_hash text,
      failed_attempts integer NOT NULL DEFAULT 0,
      locked_until timestamptz,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS invigilator_portal_sessions (
      token_hash text PRIMARY KEY,
      user_id text NOT NULL REFERENCES user_profiles(user_id) ON DELETE CASCADE,
      invigilator_id text NOT NULL,
      expires_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS invigilator_portal_sessions_expiry_idx ON invigilator_portal_sessions(expires_at);
    ALTER TABLE invigilator_portals ADD COLUMN IF NOT EXISTS pin_salt text;
    ALTER TABLE invigilator_portals ADD COLUMN IF NOT EXISTS pin_hash text;
    ALTER TABLE invigilator_portals ADD COLUMN IF NOT EXISTS failed_attempts integer NOT NULL DEFAULT 0;
    ALTER TABLE invigilator_portals ADD COLUMN IF NOT EXISTS locked_until timestamptz;
  `);
}

let schemaReady: Promise<void> | undefined;
const schema = () => (schemaReady ??= ensureSchema());

function profileRow(row: any) {
  return {
    uid: row.user_id,
    email: row.email,
    collegeName: row.college_name,
    whatsappNumber: row.whatsapp_number,
    needsOnboarding: row.needs_onboarding,
    subscriptionPlan: row.subscription_plan,
    status: row.status,
    expiresAt: row.expires_at === null ? null : Number(row.expires_at),
    usageStats: row.usage_stats,
    createdAt: Number(row.created_at),
    lastLogin: Number(row.last_login),
  };
}

async function handleApi(request: Request): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  const url = new URL(request.url);

  if (url.pathname === "/health") {
    const checks: Record<string, unknown> = {};
    try {
      await schema();
      checks.postgres = (await pool.query("SELECT current_database() AS database, 1 AS ok")).rows[0];
      checks.auth = { configured: true };
      checks.functions = { ok: true };
      checks.realtime = { configured: true, note: "Enabled for the production branch" };
      await s3.send(new HeadBucketCommand({ Bucket: "uploads" }));
      const storageKey = `health/${crypto.randomUUID()}.txt`;
      await s3.send(new PutObjectCommand({ Bucket: "uploads", Key: storageKey, Body: "ok", ContentType: "text/plain" }));
      await s3.send(new DeleteObjectCommand({ Bucket: "uploads", Key: storageKey }));
      checks.objectStorage = { bucket: "uploads", writeAndDelete: true };
      const aiResponse = await fetch(`${process.env.NEON_AI_GATEWAY_BASE_URL}/v1/models`, {
        headers: { Authorization: `Bearer ${process.env.NEON_AI_GATEWAY_TOKEN}` },
      });
      checks.aiGateway = { configured: true, reachable: aiResponse.ok, status: aiResponse.status };
      return json({ ok: true, services: checks });
    } catch (error) {
      return json({ ok: false, services: checks, error: error instanceof Error ? error.message : "health check failed" }, 503);
    }
  }

  await schema();

  const publicPortalMatch = url.pathname.match(/^\/public\/duty\/([^/]+)$/);
  if (publicPortalMatch && request.method === "GET") {
    const slug = decodeURIComponent(publicPortalMatch[1]).toLowerCase();
    const result = await pool.query(
      `SELECT p.user_id, up.college_name, s.state
       FROM invigilator_portals p
       JOIN user_profiles up ON up.user_id = p.user_id
       JOIN user_app_state s ON s.user_id = p.user_id
       WHERE p.slug = $1 AND p.enabled = true AND up.status = 'active'`,
      [slug],
    );
    if (!result.rows[0]) return json({ error: "Duty portal not found" }, 404);
    const invigilators = Array.isArray(result.rows[0].state?.invigilators) ? result.rows[0].state.invigilators : [];
    return json({
      institutionName: result.rows[0].college_name,
      invigilators: invigilators.filter((item: any) => item.active !== false).map((item: any) => ({ id: String(item.id), name: String(item.name), designation: item.designation || "" })),
    });
  }

  const publicLoginMatch = url.pathname.match(/^\/public\/duty\/([^/]+)\/login$/);
  if (publicLoginMatch && request.method === "POST") {
    const input = await request.json() as Record<string, unknown>;
    const pin = String(input.pin || "");
    const invigilatorId = String(input.invigilatorId || "");
    if (!/^\d{6}$/.test(pin)) return json({ error: "Enter a valid 6-digit PIN" }, 400);
    const result = await pool.query(
      `SELECT p.user_id, p.pin_salt, p.pin_hash, p.failed_attempts, p.locked_until, s.state
       FROM invigilator_portals p
       JOIN user_app_state s ON s.user_id = p.user_id
       JOIN user_profiles up ON up.user_id = p.user_id
       WHERE p.slug = $1 AND p.enabled = true AND up.status = 'active'`,
      [decodeURIComponent(publicLoginMatch[1]).toLowerCase()],
    );
    const row = result.rows[0];
    const invigilator = row?.state?.invigilators?.find((item: any) => String(item.id) === invigilatorId && item.active !== false);
    if (row?.locked_until && new Date(row.locked_until).getTime() > Date.now()) return json({ error: "Too many attempts. Try again in 15 minutes." }, 429);
    if (!row || !invigilator || await hashPin(pin, row.pin_salt) !== row.pin_hash) {
      if (row) {
        const shouldLock = Number(row.failed_attempts || 0) + 1 >= 5;
        await pool.query(
          `UPDATE invigilator_portals
           SET failed_attempts = CASE WHEN $2 THEN 0 ELSE failed_attempts + 1 END,
               locked_until = CASE WHEN $2 THEN now() + interval '15 minutes' ELSE locked_until END
           WHERE user_id = $1`,
          [row.user_id, shouldLock],
        );
      }
      return json({ error: "Invalid name or PIN" }, 401);
    }
    await pool.query("UPDATE invigilator_portals SET failed_attempts = 0, locked_until = NULL WHERE user_id = $1", [row.user_id]);
    const token = randomToken();
    await pool.query(
      `INSERT INTO invigilator_portal_sessions (token_hash, user_id, invigilator_id, expires_at)
       VALUES ($1, $2, $3, now() + interval '12 hours')`,
      [await sha256(token), row.user_id, invigilatorId],
    );
    return json({ token });
  }

  if (url.pathname === "/public/duty-session" && request.method === "GET") {
    const authorization = request.headers.get("authorization");
    const token = authorization?.toLowerCase().startsWith("bearer ") ? authorization.slice(7) : "";
    if (!token) return json({ error: "Unauthorized" }, 401);
    const result = await pool.query(
      `SELECT ps.invigilator_id, ps.user_id, s.state, up.college_name, p.session_times
       FROM invigilator_portal_sessions ps
       JOIN invigilator_portals p ON p.user_id = ps.user_id AND p.enabled = true
       JOIN user_profiles up ON up.user_id = ps.user_id
       JOIN user_app_state s ON s.user_id = ps.user_id
       WHERE ps.token_hash = $1 AND ps.expires_at > now()`,
      [await sha256(token)],
    );
    if (!result.rows[0]) return json({ error: "Session expired" }, 401);
    const row = result.rows[0];
    const state = row.state || {};
    const hallMap = new Map((state.halls || []).map((hall: any) => [String(hall.id), hall]));
    const studentMap = new Map((state.students || []).map((student: any) => [String(student.id), student]));
    const referencedExamIds = new Set<string>();
    for (const period of state.examinationPeriods || []) {
      for (const entry of period.timetable || []) {
        if (entry.examId) referencedExamIds.add(String(entry.examId));
      }
    }
    const slotOrder: Record<string, number> = { Morning: 0, Afternoon: 1, Evening: 2 };
    const duties: any[] = [];
    const addedDuties = new Set<string>();
    for (const exam of state.exams || []) {
      const isPeriodExam = Boolean(exam.periodId || exam.timetableEntryId);
      if (isPeriodExam && !referencedExamIds.has(String(exam.id))) continue;
      for (const [hallId, ids] of Object.entries(exam.invigilatorAssignments || {})) {
        if (!(ids as unknown[]).some((id) => String(id) === String(row.invigilator_id))) continue;
        const dutyKey = `${exam.id}:${hallId}:${row.invigilator_id}`;
        if (addedDuties.has(dutyKey)) continue;
        addedDuties.add(dutyKey);
        const hall: any = hallMap.get(String(hallId));
        duties.push({
          examId: String(exam.id), hallId: String(hallId), examName: exam.name, date: exam.date,
          session: exam.session || "Morning", time: row.session_times?.[exam.session || "Morning"] || "",
          hallName: hall?.name || hall?.hallNumber || String(hallId),
          hasSeating: Boolean(exam.arrangement),
        });
      }
    }
    duties.sort((a, b) => a.date.localeCompare(b.date) || (slotOrder[a.session] ?? 9) - (slotOrder[b.session] ?? 9));
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = duties.find((duty) => duty.date >= today) || null;
    let upcomingSeating = null;
    if (upcoming?.hasSeating) {
      const exam = (state.exams || []).find((item: any) => String(item.id) === upcoming.examId);
      upcomingSeating = {
        examId: upcoming.examId, hallId: upcoming.hallId,
        seats: (exam?.arrangement?.seats || []).filter((seat: any) => String(seat.hallId) === upcoming.hallId).map((seat: any) => {
          const student: any = seat.studentId ? studentMap.get(String(seat.studentId)) : null;
          return { seatLabel: seat.seatLabel, row: seat.row, col: seat.col, reserved: Boolean(seat.reserved), student: student ? { name: student.name, admissionNo: student.admissionNo, registerNo: student.registerNo, classNumber: student.classNumber } : null };
        }),
      };
    }
    const invigilator = (state.invigilators || []).find((item: any) => String(item.id) === String(row.invigilator_id));
    return json({ institutionName: row.college_name, invigilator: { name: invigilator?.name || "Invigilator", designation: invigilator?.designation || "" }, duties, upcoming, upcomingSeating });
  }

  const userId = await userIdFromRequest(request);
  if (!userId) return json({ error: "Unauthorized" }, 401);

  if (url.pathname === "/invigilator-portal" && request.method === "GET") {
    const portal = await pool.query(
      `SELECT p.slug, p.enabled, p.session_times, (p.pin_hash IS NOT NULL) AS pin_configured, up.college_name
       FROM user_profiles up
       LEFT JOIN invigilator_portals p ON p.user_id = up.user_id
       WHERE up.user_id = $1`,
      [userId],
    );
    const row = portal.rows[0];
    return json({
      portal: row ? {
        slug: row.slug || institutionSlug(row.college_name),
        enabled: Boolean(row.enabled),
        session_times: row.session_times || { Morning: "09:30 AM", Afternoon: "01:30 PM", Evening: "05:00 PM" },
        pin_configured: Boolean(row.pin_configured),
      } : null,
    });
  }
  if (url.pathname === "/invigilator-portal" && request.method === "PUT") {
    const input = await request.json() as Record<string, any>;
    const identity = await pool.query(
      `SELECT up.college_name, p.slug, p.session_times FROM user_profiles up
       LEFT JOIN invigilator_portals p ON p.user_id = up.user_id
       WHERE up.user_id = $1`,
      [userId],
    );
    if (!identity.rows[0]) return json({ error: "Institution profile not found" }, 404);
    const slug = identity.rows[0].slug || institutionSlug(identity.rows[0].college_name);
    const pin = String(input.pin || "");
    if (pin && !/^\d{6}$/.test(pin)) return json({ error: "PIN must contain exactly 6 digits" }, 400);
    const existing = await pool.query("SELECT pin_hash FROM invigilator_portals WHERE user_id = $1", [userId]);
    if (input.enabled && !pin && !existing.rows[0]?.pin_hash) return json({ error: "Set the institution's 6-digit PIN before enabling the portal" }, 400);
    const salt = pin ? randomToken().slice(0, 32) : null;
    const pinHash = pin && salt ? await hashPin(pin, salt) : null;
    try {
      const portal = await pool.query(
        `INSERT INTO invigilator_portals (user_id, slug, enabled, session_times, pin_salt, pin_hash) VALUES ($1, $2, $3, $4::jsonb, $5, $6)
         ON CONFLICT (user_id) DO UPDATE SET slug = EXCLUDED.slug, enabled = EXCLUDED.enabled, session_times = EXCLUDED.session_times,
           pin_salt = COALESCE(EXCLUDED.pin_salt, invigilator_portals.pin_salt), pin_hash = COALESCE(EXCLUDED.pin_hash, invigilator_portals.pin_hash),
           failed_attempts = CASE WHEN EXCLUDED.pin_hash IS NOT NULL THEN 0 ELSE invigilator_portals.failed_attempts END,
           locked_until = CASE WHEN EXCLUDED.pin_hash IS NOT NULL THEN NULL ELSE invigilator_portals.locked_until END, updated_at = now()
         RETURNING slug, enabled, session_times, (pin_hash IS NOT NULL) AS pin_configured`,
        [userId, slug, Boolean(input.enabled), JSON.stringify(identity.rows[0].session_times || { Morning: "09:30 AM", Afternoon: "01:30 PM", Evening: "05:00 PM" }), salt, pinHash],
      );
      if (pin) await pool.query("DELETE FROM invigilator_portal_sessions WHERE user_id = $1", [userId]);
      return json({ portal: portal.rows[0] });
    } catch (error: any) {
      if (error?.code === "23505") return json({ error: "That institution link is already in use" }, 409);
      throw error;
    }
  }

  if (url.pathname === "/reviews" && request.method === "POST") {
    const input = await request.json() as { rating?: unknown; review?: unknown };
    if (!Number.isInteger(input.rating) || Number(input.rating) < 1 || Number(input.rating) > 5 || typeof input.review !== "string" || !input.review.trim() || input.review.length > 5000) return json({ error: "Invalid review" }, 400);
    const author = await pool.query('SELECT u.email, COALESCE(p.college_name, \'\') AS college_name FROM neon_auth."user" u LEFT JOIN user_profiles p ON p.user_id = u.id::text WHERE u.id::text = $1', [userId]);
    if (!author.rows[0]) return json({ error: "Account not found" }, 404);
    await pool.query("INSERT INTO app_reviews (user_id, email, college_name, rating, review) VALUES ($1, $2, $3, $4, $5)", [userId, author.rows[0].email, author.rows[0].college_name, input.rating, input.review.trim()]);
    return json({ success: true });
  }
  if (url.pathname === "/admin/reviews" && request.method === "GET") {
    const caller = await pool.query('SELECT email FROM neon_auth."user" WHERE id::text = $1', [userId]);
    if (caller.rows[0]?.email !== "admin@esasapp.com") return json({ error: "Forbidden" }, 403);
    const result = await pool.query("SELECT id, email, college_name, rating, review, created_at FROM app_reviews ORDER BY created_at DESC");
    return json({ reviews: result.rows });
  }
  if (url.pathname === "/admin/profiles") {
    const caller = await pool.query("SELECT email FROM user_profiles WHERE user_id = $1", [userId]);
    if (caller.rows[0]?.email !== "admin@esasapp.com") return json({ error: "Forbidden" }, 403);
    if (request.method === "GET") {
      const result = await pool.query(`
        SELECT
          auth_user.id::text AS user_id,
          auth_user.email,
          COALESCE(NULLIF(profile.college_name, ''), auth_user.name, '') AS college_name,
          COALESCE(profile.whatsapp_number, '') AS whatsapp_number,
          COALESCE(profile.needs_onboarding, true) AS needs_onboarding,
          COALESCE(profile.subscription_plan, 'Free') AS subscription_plan,
          CASE WHEN auth_user.banned THEN 'disabled' ELSE COALESCE(profile.status, 'active') END AS status,
          profile.expires_at,
          CASE
            WHEN app_state.user_id IS NOT NULL THEN jsonb_build_object(
              'students', CASE WHEN jsonb_typeof(app_state.state->'students') = 'array' THEN jsonb_array_length(app_state.state->'students') ELSE 0 END,
              'halls', CASE WHEN jsonb_typeof(app_state.state->'halls') = 'array' THEN jsonb_array_length(app_state.state->'halls') ELSE 0 END,
              'exams', CASE WHEN jsonb_typeof(app_state.state->'exams') = 'array' THEN jsonb_array_length(app_state.state->'exams') ELSE 0 END
            )
            ELSE COALESCE(profile.usage_stats, '{"students":0,"halls":0,"exams":0}'::jsonb)
          END AS usage_stats,
          COALESCE(profile.created_at, (EXTRACT(EPOCH FROM auth_user."createdAt") * 1000)::bigint) AS created_at,
          COALESCE(profile.last_login, (EXTRACT(EPOCH FROM auth_user."createdAt") * 1000)::bigint) AS last_login
        FROM neon_auth."user" AS auth_user
        LEFT JOIN user_profiles AS profile ON profile.user_id = auth_user.id::text
        LEFT JOIN user_app_state AS app_state ON app_state.user_id = auth_user.id::text
        ORDER BY last_login DESC
      `);
      return json({ profiles: result.rows.map(profileRow) });
    }
    if (request.method === "PATCH") {
      const input = await request.json() as Record<string, any>;
      const result = await pool.query(
        `UPDATE user_profiles SET subscription_plan = COALESCE($2, subscription_plan), status = COALESCE($3, status),
         expires_at = COALESCE($4, expires_at), updated_at = now() WHERE user_id = $1 RETURNING *`,
        [input.uid, input.subscriptionPlan ?? null, input.status ?? null, input.expiresAt ?? null],
      );
      return result.rows[0] ? json({ profile: profileRow(result.rows[0]) }) : json({ error: "Profile not found" }, 404);
    }
    if (request.method === "DELETE") {
      const input = await request.json() as Record<string, any>;
      const uid = String(input.uid || "");
      if (!uid) return json({ error: "User id is required" }, 400);
      if (uid === userId) return json({ error: "The super-admin account cannot be deleted" }, 400);

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const target = await client.query(`SELECT id::text, email FROM neon_auth."user" WHERE id::text = $1`, [uid]);
        if (!target.rows[0]) {
          await client.query("ROLLBACK");
          return json({ error: "User not found" }, 404);
        }
        // Remove the application profile first; related institution data has ON DELETE CASCADE.
        await client.query("DELETE FROM user_profiles WHERE user_id = $1", [uid]);
        // Neon Auth owns the user/session/account records and cascades those records on deletion.
        await client.query(`DELETE FROM neon_auth."user" WHERE id::text = $1`, [uid]);
        await client.query("COMMIT");
        return json({ deleted: true });
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    }
  }

  if (url.pathname === "/state" && request.method === "GET") {
    const result = await pool.query("SELECT state FROM user_app_state WHERE user_id = $1", [userId]);
    return json({ state: result.rows[0]?.state ?? null });
  }
  if (url.pathname === "/state" && request.method === "PUT") {
    const { state } = await request.json() as { state: unknown };
    const appState = state && typeof state === "object" ? state as Record<string, unknown> : {};
    const usageStats = {
      students: Array.isArray(appState.students) ? appState.students.length : 0,
      halls: Array.isArray(appState.halls) ? appState.halls.length : 0,
      exams: Array.isArray(appState.exams) ? appState.exams.length : 0,
    };
    await pool.query(
      `INSERT INTO user_app_state (user_id, state) VALUES ($1, $2::jsonb)
       ON CONFLICT (user_id) DO UPDATE SET state = EXCLUDED.state, updated_at = now()`,
      [userId, JSON.stringify(state)],
    );
    await pool.query(
      `UPDATE user_profiles SET usage_stats = $2::jsonb, updated_at = now() WHERE user_id = $1`,
      [userId, JSON.stringify(usageStats)],
    );
    return json({ ok: true });
  }
  if (url.pathname === "/profile" && request.method === "GET") {
    const result = await pool.query("SELECT * FROM user_profiles WHERE user_id = $1", [userId]);
    return json({ profile: result.rows[0] ? profileRow(result.rows[0]) : null });
  }
  if (url.pathname === "/profile" && (request.method === "PUT" || request.method === "PATCH")) {
    const input = await request.json() as Record<string, any>;
    const now = Date.now();
    const expiresAt = input.expiresAt ?? now + 7 * 24 * 60 * 60 * 1000;
    const result = await pool.query(
      `INSERT INTO user_profiles
       (user_id, email, college_name, whatsapp_number, needs_onboarding, subscription_plan, status, expires_at, usage_stats, created_at, last_login)
       VALUES ($1,COALESCE($2,''),COALESCE($3,''),COALESCE($4,''),COALESCE($5,false),COALESCE($6,'Free'),COALESCE($7,'active'),$8,COALESCE($9::jsonb,'{"students":0,"halls":0,"exams":0}'::jsonb),$10::bigint,COALESCE($11::bigint,$10::bigint))
       ON CONFLICT (user_id) DO UPDATE SET
         email = COALESCE(NULLIF($2, ''), user_profiles.email),
         college_name = COALESCE($3, user_profiles.college_name),
         whatsapp_number = COALESCE($4, user_profiles.whatsapp_number),
         needs_onboarding = COALESCE($5, user_profiles.needs_onboarding),
         subscription_plan = COALESCE($6, user_profiles.subscription_plan),
         status = COALESCE($7, user_profiles.status),
         expires_at = CASE WHEN $12 THEN $8 ELSE user_profiles.expires_at END,
         usage_stats = COALESCE($9::jsonb, user_profiles.usage_stats),
         last_login = COALESCE($11, user_profiles.last_login),
         updated_at = now()
       RETURNING *`,
      [userId, input.email ?? null, input.collegeName ?? null, input.whatsappNumber ?? null, input.needsOnboarding ?? null,
       input.subscriptionPlan ?? null, input.status ?? null, expiresAt,
       input.usageStats ? JSON.stringify(input.usageStats) : null, input.createdAt ?? now, input.lastLogin ?? null,
       Object.prototype.hasOwnProperty.call(input, "expiresAt")],
    );
    return json({ profile: profileRow(result.rows[0]) });
  }

  return json({ error: "Not found" }, 404);
}

export default async function api(request: Request): Promise<Response> {
  try {
    return await handleApi(request);
  } catch (error) {
    console.error("Unhandled API error", error);
    return json({ error: "Internal server error" }, 500);
  }
}
