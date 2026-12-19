import { Request, Response, NextFunction } from "express";
import { posSettings } from "../models/schema";
import { ForbiddenError } from "../Errors";

export async function isPosEnabled(db: Request["db"]): Promise<boolean> {
  const [row] = await db.select({ enabled: posSettings.enabled }).from(posSettings).limit(1);
  return Boolean(row?.enabled);
}

/**
 * Blocks access to POS setup routes (`/shifts`, `/points-of-sale`, `/cashiers`, `/cashier-shifts`)
 * unless `pos_setting.enabled` is true.
 */
export async function requirePosEnabled(req: Request, _res: Response, next: NextFunction) {
  try {
    const enabled = await isPosEnabled(req.db);
    if (!enabled) {
      throw new ForbiddenError("POS is not enabled");
    }
    return next();
  } catch (error) {
    return next(error);
  }
}
