import { Request, Response } from "express";
import { and, desc, eq, gte, inArray, like, lte, or, sql } from "drizzle-orm";
import { ledgerEntries, products } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";
import { getListPagination, toNum } from "../../services/pos/helpers";

export async function listLedger(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset, search } = getListPagination(req);
  const conditions = [];

  if (req.query.dateFrom) {
    conditions.push(gte(ledgerEntries.date, String(req.query.dateFrom) as any));
  }
  if (req.query.dateTo) {
    conditions.push(lte(ledgerEntries.date, String(req.query.dateTo) as any));
  }
  if (req.query.transactionType) {
    conditions.push(eq(ledgerEntries.transaction_type, String(req.query.transactionType) as any));
  }
  if (req.query.actionType) {
    conditions.push(eq(ledgerEntries.action_type, String(req.query.actionType) as any));
  }
  if (req.query.reference) {
    conditions.push(eq(ledgerEntries.reference, String(req.query.reference)));
  }

  if (search) {
    const pattern = `%${search}%`;
    const matchedProds = await db
      .select({ id: products.id })
      .from(products)
      .where(
        or(
          like(products.name, pattern),
          like(products.code, pattern),
          like(products.scan_code, pattern)
        )
      );
    const searchOr = [like(ledgerEntries.product_name, pattern)];
    if (matchedProds.length > 0) {
      searchOr.push(inArray(ledgerEntries.product_id, matchedProds.map((p) => p.id)));
    }
    conditions.push(or(...searchOr)!);
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(ledgerEntries)
    .where(whereClause);
  const rows = await db
    .select()
    .from(ledgerEntries)
    .where(whereClause)
    .orderBy(desc(ledgerEntries.createdAt))
    .limit(limit)
    .offset(offset);

  const prodIds = Array.from(new Set(rows.map((r) => r.product_id).filter(Boolean) as string[]));
  const prodRows =
    prodIds.length > 0
      ? await db
          .select({ id: products.id, code: products.code, scanCode: products.scan_code })
          .from(products)
          .where(inArray(products.id, prodIds))
      : [];
  const prodMap = new Map(prodRows.map((p) => [p.id, p]));

  const items = rows.map((r) => {
    const p = r.product_id ? prodMap.get(r.product_id) : undefined;
    return {
      id: r.id,
      date: r.date,
      transactionType: r.transaction_type,
      actionType: r.action_type,
      amount: toNum(r.amount, 0),
      reference: r.reference,
      productId: r.product_id ?? null,
      name: r.product_name ?? null,
      code: p?.code ?? null,
      scanCode: p?.scanCode ?? null,
    };
  });

  return SuccessResponse(res, { items, page, limit, total: Number(countRow?.total || 0) }, 200);
}
