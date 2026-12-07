"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const path_1 = __importDefault(require("path"));
const promises_1 = __importDefault(require("fs/promises"));
const crypto_1 = require("crypto");
const catchAsync_1 = require("../utils/catchAsync");
const response_1 = require("../utils/response");
const Errors_1 = require("../Errors");
const tenantDb_1 = require("../models/tenantDb");
const drizzle_orm_1 = require("drizzle-orm");
const router = (0, express_1.Router)();
const uploadsDir = path_1.default.join(__dirname, "../..", "uploads");
const TENANT_FILE_SOURCES = [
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
function extractRelativeUploadPath(urlOrPath) {
    if (!urlOrPath)
        return null;
    let rel = urlOrPath.trim();
    if (!rel)
        return null;
    if (rel.startsWith("http://") || rel.startsWith("https://")) {
        try {
            rel = new URL(rel).pathname;
        }
        catch {
            return null;
        }
    }
    rel = rel.replace(/^\/+/, "");
    if (rel.startsWith("uploads/")) {
        rel = rel.slice("uploads/".length);
    }
    return rel || null;
}
function collectFileValues(val, out) {
    if (!val)
        return;
    if (Array.isArray(val)) {
        for (const item of val)
            collectFileValues(item, out);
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
            }
            catch {
                // Not JSON array
            }
        }
        const rel = extractRelativeUploadPath(trimmed);
        if (rel)
            out.add(rel);
    }
}
function verifyInternalSecret(req) {
    const configuredSecret = process.env.INTERNAL_API_SECRET;
    const provided = req.headers["x-internal-secret"];
    const providedStr = Array.isArray(provided) ? provided[0] : provided;
    if (!configuredSecret || !providedStr) {
        throw new Errors_1.UnauthorizedError("Unauthorized internal request");
    }
    const a = Buffer.from(configuredSecret);
    const b = Buffer.from(providedStr);
    if (a.length !== b.length || !(0, crypto_1.timingSafeEqual)(a, b)) {
        throw new Errors_1.UnauthorizedError("Unauthorized internal request");
    }
}
router.delete("/tenant-uploads/:subdomain", (0, catchAsync_1.catchAsync)(async (req, res) => {
    verifyInternalSecret(req);
    const rawSubdomain = String(req.params.subdomain || "").trim().toLowerCase();
    const safeSubdomain = rawSubdomain.replace(/[^a-z0-9_-]/g, "");
    const cleanFolder = safeSubdomain.replace(/^api-/, "");
    const filesToDelete = new Set();
    const dbNames = Array.from(new Set([safeSubdomain, cleanFolder].filter(Boolean)));
    for (const dbName of dbNames) {
        try {
            const tenantDb = (0, tenantDb_1.getTenantDb)(dbName);
            for (const { table, columns } of TENANT_FILE_SOURCES) {
                try {
                    const selectCols = columns.map((c) => `\`${c}\``).join(", ");
                    const [rows] = (await tenantDb.execute(drizzle_orm_1.sql.raw(`SELECT ${selectCols} FROM \`${dbName}\`.\`${table}\`;`)));
                    if (Array.isArray(rows)) {
                        for (const row of rows) {
                            for (const col of columns) {
                                collectFileValues(row[col], filesToDelete);
                            }
                        }
                    }
                }
                catch {
                    // Ignore missing table/schema
                }
            }
        }
        catch {
            // Ignore
        }
    }
    for (const rel of filesToDelete) {
        await promises_1.default.unlink(path_1.default.join(uploadsDir, rel)).catch(() => { });
    }
    for (const folder of dbNames) {
        await promises_1.default.rm(path_1.default.join(uploadsDir, folder), { recursive: true, force: true }).catch(() => { });
    }
    return (0, response_1.SuccessResponse)(res, { message: "Tenant uploads deleted successfully" }, 200);
}));
exports.default = router;
