import { Request, Response } from "express";
import { eq } from "drizzle-orm";
import { MySqlColumn, MySqlTable } from "drizzle-orm/mysql-core";
import { SuccessResponse } from "./response";

export function normalizeNullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

type SingletonTable = MySqlTable & { id: MySqlColumn };

/**
 * Fetch the single row of a singleton tenant table.
 */
export async function fetchSingleton(
  req: Request,
  res: Response,
  table: SingletonTable,
  responseKey: string
) {
  const rows = await req.db.select().from(table).limit(1);
  return SuccessResponse(res, { [responseKey]: rows[0] ?? null }, 200);
}

/**
 * Update the single row if it exists, or create it if the table is empty.
 */
export async function upsertSingleton(
  req: Request,
  res: Response,
  table: SingletonTable,
  fields: Record<string, unknown>,
  responseKey: string,
  label: string
) {
  const db = req.db;
  const existing = await db.select().from(table).limit(1);

  if (existing[0]) {
    const updateData: Record<string, string | null> = {};
    for (const [key, val] of Object.entries(fields)) {
      if (val !== undefined) {
        updateData[key] = normalizeNullableString(val);
      }
    }

    if (Object.keys(updateData).length > 0) {
      await db.update(table).set(updateData).where(eq(table.id, existing[0].id));
    }

    const [updated] = await db
      .select()
      .from(table)
      .where(eq(table.id, existing[0].id))
      .limit(1);

    return SuccessResponse(
      res,
      {
        message: `${label} updated successfully`,
        [responseKey]: updated,
      },
      200
    );
  }

  const insertData: Record<string, string | null> = {};
  for (const [key, val] of Object.entries(fields)) {
    insertData[key] = normalizeNullableString(val);
  }

  await db.insert(table).values(insertData);
  const [created] = await db.select().from(table).limit(1);

  return SuccessResponse(
    res,
    {
      message: `${label} created successfully`,
      [responseKey]: created,
    },
    201
  );
}
