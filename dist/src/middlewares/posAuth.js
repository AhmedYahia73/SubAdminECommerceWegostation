"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.signPosToken = signPosToken;
exports.posAuthenticate = posAuthenticate;
exports.requireOpenPosShift = requireOpenPosShift;
exports.requirePosManager = requirePosManager;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../models/schema");
const Errors_1 = require("../Errors");
const socket_1 = require("../utils/socket");
function signPosToken(payload) {
    const secret = process.env.JWT_SECRET;
    return jsonwebtoken_1.default.sign({
        id: payload.id,
        role: "pos_cashier",
        subdomain: payload.subdomain,
        tokenVersion: payload.tokenVersion,
    }, secret, { expiresIn: "30d" });
}
async function posAuthenticate(req, _res, next) {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return next(new Errors_1.UnauthorizedError("No token provided"));
        }
        const token = authHeader.split(" ")[1];
        const secret = process.env.JWT_SECRET;
        let decoded;
        try {
            decoded = jsonwebtoken_1.default.verify(token, secret);
        }
        catch {
            return next(new Errors_1.UnauthorizedError("Invalid or expired token"));
        }
        if (decoded.role !== "pos_cashier" || !decoded.id) {
            return next(new Errors_1.UnauthorizedError("Invalid POS token"));
        }
        const db = req.db;
        const [cashier] = await db
            .select()
            .from(schema_1.cashiers)
            .where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, decoded.id))
            .limit(1);
        if (!cashier)
            return next(new Errors_1.UnauthorizedError("Cashier not found"));
        if (cashier.status !== "active") {
            return next(new Errors_1.ForbiddenError("Cashier is inactive"));
        }
        if (Number(cashier.token_version) !== Number(decoded.tokenVersion)) {
            return next(new Errors_1.UnauthorizedError("Session expired, please login again"));
        }
        let branchId = null;
        let pointOfSaleName = null;
        if (cashier.current_point_of_sale_id) {
            const [pos] = await db
                .select({ branch_id: schema_1.pointsOfSale.branch_id, name: schema_1.pointsOfSale.name })
                .from(schema_1.pointsOfSale)
                .where((0, drizzle_orm_1.eq)(schema_1.pointsOfSale.id, cashier.current_point_of_sale_id))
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
    }
    catch (err) {
        return next(err);
    }
}
function parseTimeToMinutes(raw) {
    const parts = String(raw).split(":");
    const h = Number(parts[0] || 0);
    const m = Number(parts[1] || 0);
    return h * 60 + m;
}
/**
 * Checks if the open main shift has passed its window's `end_time` and notifies connected
 * POS clients once so the cashier can choose to continue or close the main shift.
 */
async function maybeNotifyShiftHandover(req, cashierShiftId, pointOfSaleId) {
    try {
        const db = req.db;
        const [cs] = await db
            .select()
            .from(schema_1.cashierShifts)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShifts.id, cashierShiftId), (0, drizzle_orm_1.isNull)(schema_1.cashierShifts.end_time)))
            .limit(1);
        if (!cs || !cs.shift_id || cs.handover_notified_at)
            return;
        const [win] = await db.select().from(schema_1.shifts).where((0, drizzle_orm_1.eq)(schema_1.shifts.id, cs.shift_id)).limit(1);
        if (!win)
            return;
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
                .update(schema_1.cashierShifts)
                .set({ handover_notified_at: new Date() })
                .where((0, drizzle_orm_1.eq)(schema_1.cashierShifts.id, cs.id));
            const subdomain = req.subdomain || "";
            if (subdomain) {
                (0, socket_1.emitPosShiftHandoverPrompt)(subdomain, pointOfSaleId, {
                    cashierShiftId: cs.id,
                    pointOfSaleId,
                    shiftId: win.id,
                    shiftName: win.name,
                    endTime: win.end_time,
                    message: "Shift end time reached. Would you like to continue or close the main shift?",
                });
            }
        }
    }
    catch {
        // Non-blocking notification check
    }
}
async function requireOpenPosShift(req, _res, next) {
    const c = req.cashier;
    if (!c)
        return next(new Errors_1.UnauthorizedError("Authentication required"));
    if (!c.cashierShiftId || !c.pointOfSaleId || !c.branchId) {
        return next(new Errors_1.BadRequest("Cashier must start a shift before performing this action"));
    }
    void maybeNotifyShiftHandover(req, c.cashierShiftId, c.pointOfSaleId);
    return next();
}
function requirePosManager(req, _res, next) {
    const c = req.cashier;
    if (!c)
        return next(new Errors_1.UnauthorizedError("Authentication required"));
    if (!c.isManager) {
        return next(new Errors_1.ForbiddenError("Manager permission is required for this action"));
    }
    return next();
}
