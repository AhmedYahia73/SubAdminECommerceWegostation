import { and, eq } from "drizzle-orm";
import type { Request } from "express";
import { ledgerEntries } from "../../models/schema";
import { toDecimalStr, toIsoDate } from "./helpers";

export async function writeLedgerEntry(
  db: Request["db"],
  entry: {
    date?: Date | string;
    transactionType: "purchase" | "sale" | "expense" | "waste" | "adjustment" | "return";
    actionType: "debit" | "credit";
    amount: number;
    reference: string;
    productId?: string | null;
    productName?: string | null;
    sourceType: string;
    sourceId: string;
  }
): Promise<void> {
  await db.insert(ledgerEntries).values({
    date: entry.date ? toIsoDate(entry.date) : toIsoDate(new Date()),
    transaction_type: entry.transactionType,
    action_type: entry.actionType,
    amount: toDecimalStr(Math.max(0, entry.amount), 2),
    reference: entry.reference,
    product_id: entry.productId ?? null,
    product_name: entry.productName ?? null,
    source_type: entry.sourceType,
    source_id: entry.sourceId,
  } as any);
}

export async function deleteLedgerEntriesBySource(
  db: Request["db"],
  sourceType: string,
  sourceId: string
): Promise<void> {
  await db
    .delete(ledgerEntries)
    .where(
      and(eq(ledgerEntries.source_type, sourceType), eq(ledgerEntries.source_id, sourceId))
    );
}
