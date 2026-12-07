"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyTenantApiKey = verifyTenantApiKey;
const schema_1 = require("../models/schema");
const Errors_1 = require("../Errors");
/**
 * Authenticate external webhook callbacks using the tenant's readonly settings.api_key.
 */
async function verifyTenantApiKey(req, _res, next) {
    const headerKey = req.headers["x-api-key"] ||
        (req.headers.authorization?.startsWith("Bearer ")
            ? req.headers.authorization.slice(7).trim()
            : undefined) ||
        (typeof req.body?.api_key === "string" ? req.body.api_key : undefined) ||
        (typeof req.query?.api_key === "string" ? req.query.api_key : undefined);
    const providedKey = headerKey?.trim();
    if (!providedKey) {
        throw new Errors_1.UnauthorizedError("Missing API key");
    }
    const [settingRow] = await req.db
        .select({ api_key: schema_1.settings.api_key })
        .from(schema_1.settings)
        .limit(1);
    if (!settingRow?.api_key || settingRow.api_key !== providedKey) {
        throw new Errors_1.UnauthorizedError("Invalid API key");
    }
    return next();
}
