import { Request, Response } from "express";
import { theme } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";

export async function getUserTheme(req: Request, res: Response) {
  const db = req.db;
  const rows = await db
    .select({
      id: theme.id,
      name: theme.name,
    })
    .from(theme)
    .limit(1);

  return SuccessResponse(res, { theme: rows[0] || null }, 200);
}
