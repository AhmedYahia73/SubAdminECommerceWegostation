import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { and, desc, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import {
  branches,
  branchFinancialAccounts,
  cashierShiftCashiers,
  cashierShifts,
  financialAccounts,
  pointOfSaleFinancialAccounts,
  pointsOfSale,
} from "../../models/schema";
import { BadRequest, ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getListPagination } from "../../services/pos/helpers";
import { ensureAndGetDefaultCashAccount } from "../../services/pos/defaultCashService";

async function formatPos(db: Request["db"], row: typeof pointsOfSale.$inferSelect) {
  const [branchRow] = await db
    .select({ id: branches.id, name: branches.name })
    .from(branches)
    .where(eq(branches.id, row.branch_id))
    .limit(1);

  const accLinks = await db
    .select({
      id: financialAccounts.id,
      name: financialAccounts.name,
      nameAr: financialAccounts.name_ar,
      isDefault: financialAccounts.is_default,
    })
    .from(pointOfSaleFinancialAccounts)
    .innerJoin(
      financialAccounts,
      eq(pointOfSaleFinancialAccounts.financial_account_id, financialAccounts.id)
    )
    .where(eq(pointOfSaleFinancialAccounts.point_of_sale_id, row.id));

  const [openShift] = await db
    .select({ id: cashierShifts.id })
    .from(cashierShifts)
    .where(and(eq(cashierShifts.point_of_sale_id, row.id), isNull(cashierShifts.end_time)))
    .limit(1);

  const openCashiers = openShift
    ? await db
        .select({
          id: cashierShiftCashiers.cashier_id,
          name: cashierShiftCashiers.cashier_name,
        })
        .from(cashierShiftCashiers)
        .where(
          and(
            eq(cashierShiftCashiers.cashier_shift_id, openShift.id),
            isNull(cashierShiftCashiers.left_at)
          )
        )
    : [];

  return {
    id: row.id,
    name: row.name,
    nameAr: row.name_ar,
    branchId: row.branch_id,
    branchName: branchRow?.name ?? null,
    printType: row.print_type,
    printerHost: row.printer_host ?? null,
    printerName: row.printer_name,
    printerIp: row.printer_ip,
    status: row.status,
    financialAccountIds: accLinks.map((a) => a.id),
    financialAccounts: accLinks,
    openShiftId: openShift?.id ?? null,
    openCashiers,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function validatePosAccountsForBranch(
  db: Request["db"],
  branchId: string,
  requestedIds: string[]
): Promise<string[]> {
  const uniqueIds = Array.from(new Set(requestedIds));
  const defaultCash = await ensureAndGetDefaultCashAccount(db);
  if (!uniqueIds.includes(defaultCash.id)) {
    uniqueIds.push(defaultCash.id);
  }

  const branchLinks = await db
    .select({ aid: branchFinancialAccounts.financial_account_id })
    .from(branchFinancialAccounts)
    .where(eq(branchFinancialAccounts.branch_id, branchId));
  const allowedSet = new Set(branchLinks.map((l) => l.aid));
  allowedSet.add(defaultCash.id);

  for (const aid of uniqueIds) {
    if (!allowedSet.has(aid)) {
      throw new BadRequest("Every financial account must already be linked to the POS branch");
    }
  }
  return uniqueIds;
}

export async function listPointsOfSale(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset, search } = getListPagination(req);
  const whereClause = search
    ? or(like(pointsOfSale.name, `%${search}%`), like(pointsOfSale.name_ar, `%${search}%`))
    : undefined;

  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(pointsOfSale)
    .where(whereClause);
  const total = Number(countRow?.total || 0);

  const rows = await db
    .select()
    .from(pointsOfSale)
    .where(whereClause)
    .orderBy(desc(pointsOfSale.createdAt))
    .limit(limit)
    .offset(offset);

  const items = await Promise.all(rows.map((r) => formatPos(db, r)));
  return SuccessResponse(res, { items, page, limit, total }, 200);
}

export async function selectPointsOfSale(req: Request, res: Response) {
  const rows = await req.db
    .select({ id: pointsOfSale.id, name: pointsOfSale.name, nameAr: pointsOfSale.name_ar })
    .from(pointsOfSale)
    .where(eq(pointsOfSale.status, "active"))
    .orderBy(pointsOfSale.name);
  return SuccessResponse(res, rows, 200);
}

export async function getPointOfSaleById(req: Request, res: Response) {
  const db = req.db;
  const [row] = await db
    .select()
    .from(pointsOfSale)
    .where(eq(pointsOfSale.id, req.params.id))
    .limit(1);
  if (!row) throw new NotFound("Point of sale not found");
  return SuccessResponse(res, await formatPos(db, row), 200);
}

export async function createPointOfSale(req: Request, res: Response) {
  const db = req.db;
  const { name, nameAr, branchId, printType, printerHost, printerName, printerIp, status, financialAccountIds } = req.body;

  const [branch] = await db.select().from(branches).where(eq(branches.id, branchId)).limit(1);
  if (!branch) throw new BadRequest("Branch not found");
  if (branch.status !== "active") throw new BadRequest("Branch must be active");

  const accountIds = await validatePosAccountsForBranch(db, branchId, financialAccountIds);

  const id = randomUUID();
  await db.insert(pointsOfSale).values({
    id,
    name,
    name_ar: nameAr,
    branch_id: branchId,
    print_type: printType,
    printer_host: printType === "network" ? printerHost : null,
    printer_name: printerName,
    printer_ip: printerIp,
    status,
  });
  await db
    .insert(pointOfSaleFinancialAccounts)
    .values(accountIds.map((aid) => ({ point_of_sale_id: id, financial_account_id: aid })));

  const [created] = await db.select().from(pointsOfSale).where(eq(pointsOfSale.id, id)).limit(1);
  return SuccessResponse(res, await formatPos(db, created), 201);
}

export async function updatePointOfSale(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db
    .select()
    .from(pointsOfSale)
    .where(eq(pointsOfSale.id, id))
    .limit(1);
  if (!existing) throw new NotFound("Point of sale not found");

  const nextBranchId = req.body.branchId ?? existing.branch_id;
  if (req.body.branchId) {
    const [branch] = await db
      .select()
      .from(branches)
      .where(eq(branches.id, nextBranchId))
      .limit(1);
    if (!branch) throw new BadRequest("Branch not found");
    if (branch.status !== "active") throw new BadRequest("Branch must be active");
  }

  const nextPrintType = req.body.printType ?? existing.print_type;
  const nextPrinterHost =
    req.body.printerHost !== undefined ? req.body.printerHost : existing.printer_host;
  if (nextPrintType === "network" && !nextPrinterHost) {
    throw new BadRequest("printerHost is required when printType is network");
  }
  if (nextPrintType === "usb" && nextPrinterHost) {
    throw new BadRequest("printerHost must be null when printType is usb");
  }

  if (req.body.financialAccountIds !== undefined || req.body.branchId !== undefined) {
    const currentLinks = await db
      .select({ aid: pointOfSaleFinancialAccounts.financial_account_id })
      .from(pointOfSaleFinancialAccounts)
      .where(eq(pointOfSaleFinancialAccounts.point_of_sale_id, id));
    const desiredIds = req.body.financialAccountIds ?? currentLinks.map((c) => c.aid);
    const nextIds = await validatePosAccountsForBranch(db, nextBranchId, desiredIds);
    await db
      .delete(pointOfSaleFinancialAccounts)
      .where(eq(pointOfSaleFinancialAccounts.point_of_sale_id, id));
    await db
      .insert(pointOfSaleFinancialAccounts)
      .values(nextIds.map((aid) => ({ point_of_sale_id: id, financial_account_id: aid })));
  }

  const updateData: Partial<typeof pointsOfSale.$inferInsert> = {};
  if (req.body.name !== undefined) updateData.name = req.body.name;
  if (req.body.nameAr !== undefined) updateData.name_ar = req.body.nameAr;
  if (req.body.branchId !== undefined) updateData.branch_id = nextBranchId;
  if (req.body.printType !== undefined) updateData.print_type = nextPrintType;
  if (req.body.printerHost !== undefined || req.body.printType === "usb") {
    updateData.printer_host = nextPrintType === "network" ? nextPrinterHost : null;
  }
  if (req.body.printerName !== undefined) updateData.printer_name = req.body.printerName;
  if (req.body.printerIp !== undefined) updateData.printer_ip = req.body.printerIp;
  if (req.body.status !== undefined) updateData.status = req.body.status;

  if (Object.keys(updateData).length > 0) {
    await db.update(pointsOfSale).set(updateData).where(eq(pointsOfSale.id, id));
  }
  const [updated] = await db
    .select()
    .from(pointsOfSale)
    .where(eq(pointsOfSale.id, id))
    .limit(1);
  return SuccessResponse(res, await formatPos(db, updated), 200);
}

export async function deletePointOfSale(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db
    .select()
    .from(pointsOfSale)
    .where(eq(pointsOfSale.id, id))
    .limit(1);
  if (!existing) throw new NotFound("Point of sale not found");

  const [shift] = await db
    .select({ id: cashierShifts.id })
    .from(cashierShifts)
    .where(eq(cashierShifts.point_of_sale_id, id))
    .limit(1);
  if (shift) {
    throw new ConflictError("Cannot delete point of sale with worked-shift history");
  }

  await db.delete(pointsOfSale).where(eq(pointsOfSale.id, id));
  return SuccessResponse(res, { deleted: true }, 200);
}
