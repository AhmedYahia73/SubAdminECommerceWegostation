import { NextFunction, Request, Response } from "express";
import { settings } from "../models/schema";
import { UnauthorizedError } from "../Errors";

/**
 * Authenticate external webhook callbacks using the tenant's readonly settings.api_key.
 */
export async function verifyTenantApiKey(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  const headerKey =
    (req.headers["x-api-key"] as string | undefined) ||
    (req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7).trim()
      : undefined) ||
    (typeof req.body?.api_key === "string" ? req.body.api_key : undefined) ||
    (typeof req.query?.api_key === "string" ? req.query.api_key : undefined);

  const providedKey = headerKey?.trim();
  if (!providedKey) {
    throw new UnauthorizedError("Missing API key");
  }

  const [settingRow] = await req.db
    .select({ api_key: settings.api_key })
    .from(settings)
    .limit(1);

  if (!settingRow?.api_key || settingRow.api_key !== providedKey) {
    throw new UnauthorizedError("Invalid API key");
  }

  return next();
}
