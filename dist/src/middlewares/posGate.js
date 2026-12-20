"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isPosEnabled = isPosEnabled;
exports.requirePosEnabled = requirePosEnabled;
const schema_1 = require("../models/schema");
const Errors_1 = require("../Errors");
async function isPosEnabled(db) {
    const [row] = await db.select({ enabled: schema_1.posSettings.enabled }).from(schema_1.posSettings).limit(1);
    return Boolean(row?.enabled);
}
/**
 * Blocks access to POS setup routes (`/shifts`, `/points-of-sale`, `/cashiers`, `/cashier-shifts`)
 * unless `pos_setting.enabled` is true.
 */
async function requirePosEnabled(req, _res, next) {
    try {
        const enabled = await isPosEnabled(req.db);
        if (!enabled) {
            throw new Errors_1.ForbiddenError("POS is not enabled");
        }
        return next();
    }
    catch (error) {
        return next(error);
    }
}
