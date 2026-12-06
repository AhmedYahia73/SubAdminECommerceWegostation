import { Router, Request, Response } from "express";
import path from "path";
import fs from "fs/promises";
import { timingSafeEqual } from "crypto";
import { catchAsync } from "../utils/catchAsync";
import { SuccessResponse } from "../utils/response";
import { UnauthorizedError } from "../Errors";
import { getTenantDb } from "../models/tenantDb";
import { sql } from "drizzle-orm";

const router = Router();

const uploadsDir = path.join(__dirname, "../..", "uploads");

const TENANT_FILE_SOURCES: { table: string; columns: string[] }[] = [
  { table: "brand", columns: ["logo"] },
  { table: "bundle", columns: ["image", "gallery"] },
  { table: "category", columns: ["banner", "cover_image"] },
  { table: "customer", columns: ["image"] },
  { table: "fawry", columns: ["logo"] },
  { table: "gedia", columns: ["logo"] },
  { table: "kashier", columns: ["logo"] },
  { table: "orders", columns: ["receipt"] },
  { table: "payment_method", columns: ["icon"] },
  { table: "paymob", columns: ["logo", "wallet_logo"] },
  { table: "popup", columns: ["image"] },
  { table: "products", columns: ["image", "gallery"] },
  { table: "product_values", columns: ["image"] },
  { table: "settings", columns: ["logo"] },
  { table: "warranty", columns: ["logo"] },
];

function extractRelativeUploadPath(urlOrPath: string): string | null {
  if (!urlOrPath) return null;
  let rel = urlOrPath.trim();
  if (!rel) return null;

  if (rel.startsWith("http://") || rel.startsWith("https://")) {
    try {
      rel = new URL(rel).pathname;
    } catch {
      return null;
    }
  }
  rel = rel.replace(/^\/+/, "");
  if (rel.startsWith("uploads/")) {
    rel = rel.slice("uploads/".length);
  }
  return rel || null;
}

function collectFileValues(val: unknown, out: Set<string>): void {
  if (!val) return;
  if (Array.isArray(val)) {
    for (const item of val) collectFileValues(item, out);
    return;
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          collectFileValues(parsed, out);
          return;
        }
      } catch {
        // Not JSON array
      }
    }
    const rel = extractRelativeUploadPath(trimmed);
    if (rel) out.add(rel);
  }
}

function verifyInternalSecret(req: Request): void {
  const configuredSecret = process.env.INTERNAL_API_SECRET;
  const provided = req.headers["x-internal-secret"];
  const providedStr = Array.isArray(provided) ? provided[0] : provided;

  if (!configuredSecret || !providedStr) {
    throw new UnauthorizedError("Unauthorized internal request");
  }

  const a = Buffer.from(configuredSecret);
  const b = Buffer.from(providedStr);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new UnauthorizedError("Unauthorized internal request");
  }
}

router.delete(
  "/tenant-uploads/:subdomain",
  catchAsync(async (req: Request, res: Response) => {
    verifyInternalSecret(req);

    const rawSubdomain = String(req.params.subdomain || "").trim().toLowerCase();
    const safeSubdomain = rawSubdomain.replace(/[^a-z0-9_-]/g, "");
    const cleanFolder = safeSubdomain.replace(/^api-/, "");

    const filesToDelete = new Set<string>();
    const dbNames = Array.from(new Set([safeSubdomain, cleanFolder].filter(Boolean)));

    for (const dbName of dbNames) {
      try {
        const tenantDb = getTenantDb(dbName);
        for (const { table, columns } of TENANT_FILE_SOURCES) {
          try {
            const selectCols = columns.map((c) => `\`${c}\``).join(", ");
            const [rows] = (await tenantDb.execute(
              sql.raw(`SELECT ${selectCols} FROM \`${dbName}\`.\`${table}\`;`)
            )) as any[];
            if (Array.isArray(rows)) {
              for (const row of rows) {
                for (const col of columns) {
                  collectFileValues(row[col], filesToDelete);
                }
              }
            }
          } catch {
            // Ignore missing table/schema
          }
        }
      } catch {
        // Ignore
      }
    }

    for (const rel of filesToDelete) {
      await fs.unlink(path.join(uploadsDir, rel)).catch(() => {});
    }

    for (const folder of dbNames) {
      await fs.rm(path.join(uploadsDir, folder), { recursive: true, force: true }).catch(() => {});
    }

    return SuccessResponse(res, { message: "Tenant uploads deleted successfully" }, 200);
  })
);

export default router;
