import { Request } from "express";
import { AnyColumn, SQL, or, sql } from "drizzle-orm";

/**
 * Extracts and trims the optional `search` query parameter.
 */
export function extractSearchTerm(req: Request): string {
  return typeof req.query.search === "string" ? req.query.search.trim() : "";
}

/**
 * Builds a case-insensitive LIKE condition across one or more JSON columns
 * (supports both multilingual objects like {"ar":"...","en":"..."} and JSON arrays).
 */
export function buildJsonSearchCondition(
  columns: AnyColumn[],
  search: string
): SQL | undefined {
  if (!search || columns.length === 0) return undefined;
  const pattern = `%${search.toLowerCase()}%`;
  const conditions = columns.map(
    (col) =>
      sql`LOWER(COALESCE(CAST(JSON_EXTRACT(${col}, '$.*') AS CHAR), CAST(${col} AS CHAR))) LIKE ${pattern}`
  );
  return conditions.length === 1 ? conditions[0] : or(...conditions);
}

/**
 * Builds a case-insensitive LIKE condition across one or more plain text columns.
 */
export function buildTextSearchCondition(
  columns: AnyColumn[],
  search: string
): SQL | undefined {
  if (!search || columns.length === 0) return undefined;
  const pattern = `%${search.toLowerCase()}%`;
  const conditions = columns.map(
    (col) => sql`LOWER(COALESCE(${col}, '')) LIKE ${pattern}`
  );
  return conditions.length === 1 ? conditions[0] : or(...conditions);
}
