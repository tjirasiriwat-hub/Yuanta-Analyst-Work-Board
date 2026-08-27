import "server-only";
import type { PoolClient } from "pg";
import { query, transaction } from "./db";
import type { Analyst, Meeting, Publication } from "./types";
import type { MeetingInput, PublicationInput } from "./validation";

/**
 * Renders a timestamp column as full-precision ISO text.
 * `pg` maps timestamptz to a JS Date, and JSON only keeps milliseconds - the
 * lost microseconds would make every optimistic-locking comparison fail.
 */
const TS = (column: string) =>
  `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS ${column.split(".").pop()}`;

// ---------------------------------------------------------------------------
// Analysts
// ---------------------------------------------------------------------------

export function listAnalysts(): Promise<Analyst[]> {
  return query<Analyst>(
    `SELECT id, name, active, ${TS("created_at")}, ${TS("updated_at")}
       FROM analysts
      ORDER BY active DESC, name ASC`,
  );
}

export async function createAnalyst(name: string, active: boolean): Promise<Analyst> {
  const rows = await query<Analyst>(
    `INSERT INTO analysts (name, active) VALUES ($1, $2)
     RETURNING id, name, active, ${TS("created_at")}, ${TS("updated_at")}`,
    [name, active],
  );
  return rows[0];
}

export async function updateAnalyst(
  id: string,
  name: string,
  active: boolean,
  expectedUpdatedAt: string | null,
): Promise<Analyst | "missing" | "stale"> {
  const rows = await query<Analyst>(
    `UPDATE analysts SET name = $2, active = $3
      WHERE id = $1 AND ($4::timestamptz IS NULL OR updated_at = $4::timestamptz)
      RETURNING id, name, active, ${TS("created_at")}, ${TS("updated_at")}`,
    [id, name, active, expectedUpdatedAt],
  );
  if (rows.length > 0) return rows[0];
  const exists = await query(`SELECT 1 FROM analysts WHERE id = $1`, [id]);
  return exists.length > 0 ? "stale" : "missing";
}

/** Number of publications + meetings that reference this analyst. */
export async function analystUsage(id: string): Promise<number> {
  const rows = await query<{ n: string }>(
    `SELECT (SELECT count(*) FROM research_publication_analysts WHERE analyst_id = $1)
          + (SELECT count(*) FROM meetings WHERE analyst_id = $1) AS n`,
    [id],
  );
  return Number(rows[0]?.n ?? 0);
}

export async function deleteAnalyst(id: string): Promise<boolean> {
  const rows = await query<{ id: string }>(`DELETE FROM analysts WHERE id = $1 RETURNING id`, [id]);
  return rows.length > 0;
}

// ---------------------------------------------------------------------------
// Research publications
// ---------------------------------------------------------------------------

export type PublicationFilters = {
  from?: string | null;
  to?: string | null;
  stock?: string | null;
  analystId?: string | null;
  researchType?: string | null;
};

const PUBLICATION_SELECT = `
  SELECT p.id,
         to_char(p.publication_date, 'YYYY-MM-DD') AS publication_date,
         p.stock_symbol,
         p.research_type,
         p.other_type,
         ${TS("p.created_at")},
         ${TS("p.updated_at")},
         COALESCE(
           (SELECT json_agg(json_build_object('id', a.id, 'name', a.name, 'active', a.active)
                            ORDER BY rpa.position, a.name)
              FROM research_publication_analysts rpa
              JOIN analysts a ON a.id = rpa.analyst_id
             WHERE rpa.publication_id = p.id),
           '[]'::json
         ) AS analysts
    FROM research_publications p`;

export function listPublications(filters: PublicationFilters): Promise<Publication[]> {
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.from) {
    params.push(filters.from);
    where.push(`p.publication_date >= $${params.length}::date`);
  }
  if (filters.to) {
    params.push(filters.to);
    where.push(`p.publication_date <= $${params.length}::date`);
  }
  if (filters.stock) {
    params.push(`%${filters.stock.toUpperCase()}%`);
    where.push(`upper(p.stock_symbol) LIKE $${params.length}`);
  }
  if (filters.researchType) {
    params.push(filters.researchType);
    where.push(`p.research_type = $${params.length}::research_type`);
  }
  if (filters.analystId) {
    params.push(filters.analystId);
    where.push(
      `EXISTS (SELECT 1 FROM research_publication_analysts rpa2
                WHERE rpa2.publication_id = p.id AND rpa2.analyst_id = $${params.length}::uuid)`,
    );
  }

  const sql = `${PUBLICATION_SELECT}
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY p.publication_date DESC, p.stock_symbol ASC, p.created_at DESC`;

  return query<Publication>(sql, params);
}

async function getPublication(client: PoolClient, id: string): Promise<Publication | null> {
  const result = await client.query(`${PUBLICATION_SELECT} WHERE p.id = $1`, [id]);
  return (result.rows[0] as Publication) ?? null;
}

async function replaceAuthors(client: PoolClient, publicationId: string, analystIds: string[]) {
  await client.query(`DELETE FROM research_publication_analysts WHERE publication_id = $1`, [
    publicationId,
  ]);
  for (const [index, analystId] of analystIds.entries()) {
    await client.query(
      `INSERT INTO research_publication_analysts (publication_id, analyst_id, position)
       VALUES ($1, $2, $3)`,
      [publicationId, analystId, index],
    );
  }
}

export function createPublication(input: PublicationInput): Promise<Publication> {
  return transaction(async (client) => {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO research_publications (publication_date, stock_symbol, research_type, other_type)
       VALUES ($1::date, $2, $3::research_type, $4) RETURNING id`,
      [input.publication_date, input.stock_symbol, input.research_type, input.other_type],
    );
    const id = inserted.rows[0].id;
    await replaceAuthors(client, id, input.analyst_ids);
    return (await getPublication(client, id))!;
  });
}

export function updatePublication(
  id: string,
  input: PublicationInput,
  expectedUpdatedAt: string | null,
): Promise<Publication | "missing" | "stale"> {
  return transaction(async (client) => {
    const updated = await client.query(
      `UPDATE research_publications
          SET publication_date = $2::date,
              stock_symbol = $3,
              research_type = $4::research_type,
              other_type = $5
        WHERE id = $1 AND ($6::timestamptz IS NULL OR updated_at = $6::timestamptz)
        RETURNING id`,
      [
        id,
        input.publication_date,
        input.stock_symbol,
        input.research_type,
        input.other_type,
        expectedUpdatedAt,
      ],
    );
    if (updated.rowCount === 0) {
      const exists = await client.query(`SELECT 1 FROM research_publications WHERE id = $1`, [id]);
      return exists.rowCount ? "stale" : "missing";
    }
    await replaceAuthors(client, id, input.analyst_ids);
    return (await getPublication(client, id))!;
  });
}

export async function deletePublication(id: string): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `DELETE FROM research_publications WHERE id = $1 RETURNING id`,
    [id],
  );
  return rows.length > 0;
}

// ---------------------------------------------------------------------------
// Meetings
// ---------------------------------------------------------------------------

export type MeetingFilters = { from?: string | null; to?: string | null; analystId?: string | null };

const MEETING_SELECT = `
  SELECT m.id,
         m.analyst_id,
         a.name AS analyst_name,
         a.active AS analyst_active,
         m.company_symbol,
         to_char(m.meeting_date, 'YYYY-MM-DD') AS meeting_date,
         to_char(m.meeting_time, 'HH24:MI') AS meeting_time,
         m.meeting_type,
         ${TS("m.created_at")},
         ${TS("m.updated_at")}
    FROM meetings m
    JOIN analysts a ON a.id = m.analyst_id`;

export function listMeetings(filters: MeetingFilters): Promise<Meeting[]> {
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.from) {
    params.push(filters.from);
    where.push(`m.meeting_date >= $${params.length}::date`);
  }
  if (filters.to) {
    params.push(filters.to);
    where.push(`m.meeting_date <= $${params.length}::date`);
  }
  if (filters.analystId) {
    params.push(filters.analystId);
    where.push(`m.analyst_id = $${params.length}::uuid`);
  }

  return query<Meeting>(
    `${MEETING_SELECT}
     ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
     ORDER BY m.meeting_date ASC, m.meeting_time ASC, a.name ASC`,
    params,
  );
}

/**
 * Other meetings booked for the same analyst at the same date and time.
 * Used to warn about a schedule conflict - it never blocks the save.
 */
export function findScheduleConflicts(
  analystId: string,
  date: string,
  time: string,
  excludeId: string | null,
): Promise<Meeting[]> {
  const params: unknown[] = [analystId, date, time];
  let exclude = "";
  if (excludeId) {
    params.push(excludeId);
    exclude = `AND m.id <> $${params.length}::uuid`;
  }
  return query<Meeting>(
    `${MEETING_SELECT}
      WHERE m.analyst_id = $1::uuid
        AND m.meeting_date = $2::date
        AND m.meeting_time = $3::time
        ${exclude}`,
    params,
  );
}

export function createMeeting(input: MeetingInput): Promise<Meeting> {
  return transaction(async (client) => {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO meetings (analyst_id, company_symbol, meeting_date, meeting_time, meeting_type)
       VALUES ($1::uuid, $2, $3::date, $4::time, $5::meeting_type)
       RETURNING id`,
      [
        input.analyst_id,
        input.company_symbol,
        input.meeting_date,
        input.meeting_time,
        input.meeting_type,
      ],
    );
    const result = await client.query(`${MEETING_SELECT} WHERE m.id = $1`, [inserted.rows[0].id]);
    return result.rows[0] as Meeting;
  });
}

export function updateMeeting(
  id: string,
  input: MeetingInput,
  expectedUpdatedAt: string | null,
): Promise<Meeting | "missing" | "stale"> {
  return transaction(async (client) => {
    const updated = await client.query(
      `UPDATE meetings
          SET analyst_id = $2::uuid,
              company_symbol = $3,
              meeting_date = $4::date,
              meeting_time = $5::time,
              meeting_type = $6::meeting_type
        WHERE id = $1::uuid AND ($7::timestamptz IS NULL OR updated_at = $7::timestamptz)
        RETURNING id`,
      [
        id,
        input.analyst_id,
        input.company_symbol,
        input.meeting_date,
        input.meeting_time,
        input.meeting_type,
        expectedUpdatedAt,
      ],
    );
    if (updated.rowCount === 0) {
      const exists = await client.query(`SELECT 1 FROM meetings WHERE id = $1`, [id]);
      return exists.rowCount ? "stale" : "missing";
    }
    const result = await client.query(`${MEETING_SELECT} WHERE m.id = $1`, [id]);
    return result.rows[0] as Meeting;
  });
}

export async function deleteMeeting(id: string): Promise<boolean> {
  const rows = await query<{ id: string }>(`DELETE FROM meetings WHERE id = $1 RETURNING id`, [id]);
  return rows.length > 0;
}
