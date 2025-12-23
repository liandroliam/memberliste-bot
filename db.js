import pg from "pg";
const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL fehlt in den Env Vars.");
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL.includes("rlwy")
    ? { rejectUnauthorized: false }
    : undefined,
});

export async function initDb() {
  const fs = await import("fs");
  const schema = fs.readFileSync("./schema.sql", "utf8");
  await pool.query(schema);
}

// ========== ActIDs / Roles ==========

export async function upsertActId(guildId, userId, actId) {
  await pool.query(
    `INSERT INTO actids (guild_id, user_id, act_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (guild_id, user_id)
     DO UPDATE SET act_id = EXCLUDED.act_id, updated_at = NOW()`,
    [guildId, userId, actId]
  );
}

export async function deleteActId(guildId, userId) {
  const res = await pool.query(
    `DELETE FROM actids WHERE guild_id=$1 AND user_id=$2`,
    [guildId, userId]
  );
  return res.rowCount > 0;
}

export async function getEntry(guildId, userId) {
  const res = await pool.query(
    `SELECT user_id, act_id, role
     FROM actids
     WHERE guild_id=$1 AND user_id=$2`,
    [guildId, userId]
  );
  return res.rows[0] ?? null;
}

export async function setRole(guildId, userId, role) {
  const res = await pool.query(
    `UPDATE actids
     SET role=$3, updated_at=NOW()
     WHERE guild_id=$1 AND user_id=$2`,
    [guildId, userId, role]
  );
  return res.rowCount > 0;
}

export async function listActIds(guildId) {
  const res = await pool.query(
    `SELECT user_id, act_id, role
     FROM actids
     WHERE guild_id=$1
     ORDER BY updated_at DESC`,
    [guildId]
  );
  return res.rows;
}

export async function countActIds(guildId) {
  const res = await pool.query(
    `SELECT COUNT(*)::int AS count FROM actids WHERE guild_id=$1`,
    [guildId]
  );
  return res.rows[0].count;
}

// ========== Panel Message Reference ==========

export async function getRosterMessage(guildId) {
  const res = await pool.query(
    `SELECT channel_id, message_id FROM roster_messages WHERE guild_id=$1`,
    [guildId]
  );
  return res.rows[0] ?? null;
}

export async function setRosterMessage(guildId, channelId, messageId) {
  await pool.query(
    `INSERT INTO roster_messages (guild_id, channel_id, message_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (guild_id)
     DO UPDATE SET channel_id=EXCLUDED.channel_id, message_id=EXCLUDED.message_id, updated_at=NOW()`,
    [guildId, channelId, messageId]
  );
}
