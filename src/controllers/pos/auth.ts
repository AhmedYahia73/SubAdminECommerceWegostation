import bcrypt from "bcrypt";
import { Request, Response } from "express";
import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import {
  cashiers,
  cashierShiftCashiers,
  cashierShifts,
  financialAccounts,
  pointOfSaleFinancialAccounts,
  pointsOfSale,
  settings,
} from "../../models/schema";
import { BadRequest, ConflictError, ForbiddenError, UnauthorizedError } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { signPosToken } from "../../middlewares/posAuth";
import { toNum } from "../../services/pos/helpers";
import { extractLang, getLocalizedText } from "../../utils/localization";

async function getStoreAndInstallmentMeta(db: Request["db"], lang?: string) {
  const [s] = await db.select().from(settings).limit(1);
  return {
    store: {
      brandName: s?.brand_name ? getLocalizedText(s.brand_name, lang) : null,
      logo: s?.logo ?? null,
      currency: s?.currency || "EGP",
    },
    installmentPolicy: {
      interestRate: toNum(s?.installment_interest_rate, 0),
      minDownPaymentPercent: toNum(s?.installment_min_down_payment_percent, 0),
      maxMonths: Number(s?.installment_max_months ?? 12) || 12,
    },
  };
}

export async function posLogin(req: Request, res: Response) {
  const db = req.db;
  const { phone, password } = req.body as { phone: string; password: string };

  const [cashier] = await db
    .select()
    .from(cashiers)
    .where(eq(cashiers.phone, phone.trim()))
    .limit(1);

  if (!cashier) throw new UnauthorizedError("Invalid phone or password");
  if (cashier.status !== "active") throw new ForbiddenError("Cashier is inactive");

  const valid = await bcrypt.compare(password, cashier.password);
  if (!valid) throw new UnauthorizedError("Invalid phone or password");

  // Check if this cashier still has an unclosed sub-shift on an open main shift
  const openSubRows = await db
    .select({
      member: cashierShiftCashiers,
      mainShift: cashierShifts,
    })
    .from(cashierShiftCashiers)
    .innerJoin(cashierShifts, eq(cashierShiftCashiers.cashier_shift_id, cashierShifts.id))
    .where(
      and(
        eq(cashierShiftCashiers.cashier_id, cashier.id),
        isNull(cashierShiftCashiers.left_at),
        isNull(cashierShifts.end_time)
      )
    )
    .limit(1);

  let continueShift = false;
  let shiftPayload: Record<string, unknown> | null = null;

  if (openSubRows[0]) {
    const { member, mainShift } = openSubRows[0];
    const [pos] = await db
      .select()
      .from(pointsOfSale)
      .where(eq(pointsOfSale.id, mainShift.point_of_sale_id))
      .limit(1);

    await db
      .update(cashiers)
      .set({
        current_point_of_sale_id: mainShift.point_of_sale_id,
        current_cashier_shift_id: mainShift.id,
      })
      .where(eq(cashiers.id, cashier.id));

    continueShift = true;
    shiftPayload = {
      cashierShiftId: mainShift.id,
      pointOfSaleId: mainShift.point_of_sale_id,
      pointOfSaleName: pos?.name ?? mainShift.point_of_sale_name,
      branchId: pos?.branch_id ?? null,
      startingBalance: toNum(member.starting_balance, 0),
      startedAt: member.joined_at,
      printer: pos
        ? {
            printType: pos.print_type,
            printerHost: pos.printer_host ?? null,
            printerName: pos.printer_name,
            printerIp: pos.printer_ip,
          }
        : null,
    };
  }

  const token = signPosToken({
    id: cashier.id,
    subdomain: req.subdomain || "",
    tokenVersion: cashier.token_version,
  });

  const meta = await getStoreAndInstallmentMeta(db, extractLang(req));

  return SuccessResponse(
    res,
    {
      token,
      cashier: {
        id: cashier.id,
        name: cashier.name,
        isManager: Boolean(cashier.is_manager),
        reportAccess: cashier.report_access,
      },
      ...meta,
      continueShift,
      shift: shiftPayload,
    },
    200
  );
}

export async function posLogout(req: Request, res: Response) {
  const db = req.db;
  const cashierId = req.cashier!.id;

  // Invalidate token; keep sub-shift open so next login continues it
  await db
    .update(cashiers)
    .set({
      token_version: sql`${cashiers.token_version} + 1`,
    })
    .where(eq(cashiers.id, cashierId));

  return SuccessResponse(res, { loggedOut: true }, 200);
}

export async function getPosProfile(req: Request, res: Response) {
  const db = req.db;
  const [row] = await db
    .select()
    .from(cashiers)
    .where(eq(cashiers.id, req.cashier!.id))
    .limit(1);

  if (!row) throw new UnauthorizedError("Cashier not found");

  return SuccessResponse(
    res,
    {
      id: row.id,
      name: row.name,
      phone: row.phone,
      docImage: Array.isArray(row.doc_images) ? row.doc_images : [],
      shiftId: row.shift_id ?? null,
      isManager: Boolean(row.is_manager),
      reportAccess: row.report_access,
      status: row.status,
      pointOfSaleId: row.current_point_of_sale_id ?? null,
      pointOfSaleName: req.cashier!.pointOfSaleName,
      branchId: req.cashier!.branchId,
      cashierShiftId: row.current_cashier_shift_id ?? null,
    },
    200
  );
}

export async function updatePosProfile(req: Request, res: Response) {
  const db = req.db;
  const cashierId = req.cashier!.id;
  const { name, phone, currentPassword, password } = req.body as {
    name?: string;
    phone?: string;
    currentPassword?: string;
    password?: string;
  };

  const [existing] = await db
    .select()
    .from(cashiers)
    .where(eq(cashiers.id, cashierId))
    .limit(1);
  if (!existing) throw new UnauthorizedError("Cashier not found");

  const updateData: Partial<typeof cashiers.$inferInsert> = {};

  if (name !== undefined) updateData.name = name.trim();

  if (phone !== undefined && phone.trim() !== existing.phone) {
    const [taken] = await db
      .select({ id: cashiers.id })
      .from(cashiers)
      .where(and(eq(cashiers.phone, phone.trim()), ne(cashiers.id, cashierId)))
      .limit(1);
    if (taken) throw new ConflictError("Phone is already taken");
    updateData.phone = phone.trim();
  }

  if (password !== undefined) {
    if (!currentPassword) {
      throw new BadRequest("currentPassword is required to change password");
    }
    const ok = await bcrypt.compare(currentPassword, existing.password);
    if (!ok) throw new UnauthorizedError("Current password is incorrect");
    updateData.password = await bcrypt.hash(password, 10);
  }

  if (Object.keys(updateData).length > 0) {
    await db.update(cashiers).set(updateData).where(eq(cashiers.id, cashierId));
  }

  return getPosProfile(req, res);
}

export async function selectPosPointsOfSale(req: Request, res: Response) {
  const rows = await req.db
    .select({
      id: pointsOfSale.id,
      name: pointsOfSale.name,
      nameAr: pointsOfSale.name_ar,
      branchId: pointsOfSale.branch_id,
    })
    .from(pointsOfSale)
    .where(eq(pointsOfSale.status, "active"))
    .orderBy(pointsOfSale.name);

  return SuccessResponse(res, rows, 200);
}

/**
 * Returns ONLY selectable financial accounts linked to the cashier's current POS.
 * Never exposes `balance` or `startCash`.
 */
export async function selectPosFinancialAccounts(req: Request, res: Response) {
  const db = req.db;
  const posId = req.cashier!.pointOfSaleId!;

  const links = await db
    .select({ accountId: pointOfSaleFinancialAccounts.financial_account_id })
    .from(pointOfSaleFinancialAccounts)
    .where(eq(pointOfSaleFinancialAccounts.point_of_sale_id, posId));

  const accountIds = links.map((l) => l.accountId);
  if (accountIds.length === 0) return SuccessResponse(res, [], 200);

  const accounts = await db
    .select({
      id: financialAccounts.id,
      name: financialAccounts.name,
      nameAr: financialAccounts.name_ar,
      isDefault: financialAccounts.is_default,
    })
    .from(financialAccounts)
    .where(
      and(
        inArray(financialAccounts.id, accountIds),
        eq(financialAccounts.status, "active")
      )
    );

  return SuccessResponse(
    res,
    accounts.map((a) => ({
      id: a.id,
      name: a.name,
      nameAr: a.nameAr,
      isDefault: Boolean(a.isDefault),
    })),
    200
  );
}
