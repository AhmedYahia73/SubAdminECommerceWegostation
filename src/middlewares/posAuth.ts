import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { and, eq, isNull } from "drizzle-orm";
import { cashiers, cashierShifts, pointsOfSale, shifts } from "../models/schema";
import { BadRequest, ForbiddenError, UnauthorizedError } from "../Errors";
import { emitPosShiftHandoverPrompt } from "../utils/socket";

export interface PosCashierContext {
  id: string;
  name: string;
  phone: string;
  isManager: boolean;
  reportAccess: "full" | "partial" | "none";
  shiftId: string | null;
  pointOfSaleId: string | null;
  pointOfSaleName: string | null;
  branchId: string | null;
  cashierShiftId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      cashier?: PosCashierContext;
    }
  }
}

interface PosJwtPayload {
  id: string;
  role: string;
  subdomain?: string;
  tokenVersion: number;
}

export function signPosToken(payload: {
  id: string;
  subdomain: string;
  tokenVersion: number;
}): string {
  const secret = process.env.JWT_SECRET as string;
  return jwt.sign(
    {
      id: payload.id,
      role: "pos_cashier",
      subdomain: payload.subdomain,
      tokenVersion: payload.tokenVersion,
    },
    secret,
    { expiresIn: "30d" }
  );
}

export async function posAuthenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return next(new UnauthorizedError("No token provided"));
    }
    const token = authHeader.split(" ")[1];
    const secret = process.env.JWT_SECRET as string;
    let decoded: PosJwtPayload;
    try {
      decoded = jwt.verify(token, secret) as PosJwtPayload;
    } catch {
      return next(new UnauthorizedError("Invalid or expired token"));
    }

    if (decoded.role !== "pos_cashier" || !decoded.id) {
      return next(new UnauthorizedError("Invalid POS token"));
    }

    const db = req.db;
    const [cashier] = await db
      .select()
      .from(cashiers)
      .where(eq(cashiers.id, decoded.id))
      .limit(1);

    if (!cashier) return next(new UnauthorizedError("Cashier not found"));
    if (cashier.status !== "active") {
      return next(new ForbiddenError("Cashier is inactive"));
    }
    if (Number(cashier.token_version) !== Number(decoded.tokenVersion)) {
      return next(new UnauthorizedError("Session expired, please login again"));
    }

    let branchId: string | null = null;
    let pointOfSaleName: string | null = null;
    if (cashier.current_point_of_sale_id) {
      const [pos] = await db
        .select({ branch_id: pointsOfSale.branch_id, name: pointsOfSale.name })
        .from(pointsOfSale)
        .where(eq(pointsOfSale.id, cashier.current_point_of_sale_id))
        .limit(1);
      branchId = pos?.branch_id ?? null;
      pointOfSaleName = pos?.name ?? null;
    }

    req.cashier = {
      id: cashier.id,
      name: cashier.name,
      phone: cashier.phone,
      isManager: Boolean(cashier.is_manager),
      reportAccess: cashier.report_access,
      shiftId: cashier.shift_id ?? null,
      pointOfSaleId: cashier.current_point_of_sale_id ?? null,
      pointOfSaleName,
      branchId,
      cashierShiftId: cashier.current_cashier_shift_id ?? null,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

function parseTimeToMinutes(raw: string): number {
  const parts = String(raw).split(":");
  const h = Number(parts[0] || 0);
  const m = Number(parts[1] || 0);
  return h * 60 + m;
}

/**
 * Checks if the open main shift has passed its window's `end_time` and notifies connected
 * POS clients once so the cashier can choose to continue or close the main shift.
 */
async function maybeNotifyShiftHandover(req: Request, cashierShiftId: string, pointOfSaleId: string) {
  try {
    const db = req.db;
    const [cs] = await db
      .select()
      .from(cashierShifts)
      .where(and(eq(cashierShifts.id, cashierShiftId), isNull(cashierShifts.end_time)))
      .limit(1);
    if (!cs || !cs.shift_id || cs.handover_notified_at) return;

    const [win] = await db.select().from(shifts).where(eq(shifts.id, cs.shift_id)).limit(1);
    if (!win) return;

    const startMin = parseTimeToMinutes(win.start_time);
    const endMin = parseTimeToMinutes(win.end_time);
    const shiftStart = new Date(cs.start_time);
    const expectedEnd = new Date(shiftStart);
    const endH = Math.floor(endMin / 60);
    const endM = endMin % 60;
    expectedEnd.setHours(endH, endM, 0, 0);
    if (endMin <= startMin) {
      expectedEnd.setDate(expectedEnd.getDate() + 1);
    }

    if (Date.now() >= expectedEnd.getTime()) {
      await db
        .update(cashierShifts)
        .set({ handover_notified_at: new Date() })
        .where(eq(cashierShifts.id, cs.id));

      const subdomain = req.subdomain || "";
      if (subdomain) {
        emitPosShiftHandoverPrompt(subdomain, pointOfSaleId, {
          cashierShiftId: cs.id,
          pointOfSaleId,
          shiftId: win.id,
          shiftName: win.name,
          endTime: win.end_time,
          message: "Shift end time reached. Would you like to continue or close the main shift?",
        });
      }
    }
  } catch {
    // Non-blocking notification check
  }
}

export async function requireOpenPosShift(req: Request, _res: Response, next: NextFunction) {
  const c = req.cashier;
  if (!c) return next(new UnauthorizedError("Authentication required"));
  if (!c.cashierShiftId || !c.pointOfSaleId || !c.branchId) {
    return next(new BadRequest("Cashier must start a shift before performing this action"));
  }
  void maybeNotifyShiftHandover(req, c.cashierShiftId, c.pointOfSaleId);
  return next();
}

export function requirePosManager(req: Request, _res: Response, next: NextFunction) {
  const c = req.cashier;
  if (!c) return next(new UnauthorizedError("Authentication required"));
  if (!c.isManager) {
    return next(new ForbiddenError("Manager permission is required for this action"));
  }
  return next();
}
