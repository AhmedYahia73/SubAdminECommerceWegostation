"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.posLogin = posLogin;
exports.posLogout = posLogout;
exports.getPosProfile = getPosProfile;
exports.updatePosProfile = updatePosProfile;
exports.selectPosPointsOfSale = selectPosPointsOfSale;
exports.selectPosFinancialAccounts = selectPosFinancialAccounts;
const bcrypt_1 = __importDefault(require("bcrypt"));
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const posAuth_1 = require("../../middlewares/posAuth");
const helpers_1 = require("../../services/pos/helpers");
async function posLogin(req, res) {
    const db = req.db;
    const { phone, password } = req.body;
    const [cashier] = await db
        .select()
        .from(schema_1.cashiers)
        .where((0, drizzle_orm_1.eq)(schema_1.cashiers.phone, phone.trim()))
        .limit(1);
    if (!cashier)
        throw new Errors_1.UnauthorizedError("Invalid phone or password");
    if (cashier.status !== "active")
        throw new Errors_1.ForbiddenError("Cashier is inactive");
    const valid = await bcrypt_1.default.compare(password, cashier.password);
    if (!valid)
        throw new Errors_1.UnauthorizedError("Invalid phone or password");
    // Check if this cashier still has an unclosed sub-shift on an open main shift
    const openSubRows = await db
        .select({
        member: schema_1.cashierShiftCashiers,
        mainShift: schema_1.cashierShifts,
    })
        .from(schema_1.cashierShiftCashiers)
        .innerJoin(schema_1.cashierShifts, (0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_shift_id, schema_1.cashierShifts.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_id, cashier.id), (0, drizzle_orm_1.isNull)(schema_1.cashierShiftCashiers.left_at), (0, drizzle_orm_1.isNull)(schema_1.cashierShifts.end_time)))
        .limit(1);
    let continueShift = false;
    let shiftPayload = null;
    if (openSubRows[0]) {
        const { member, mainShift } = openSubRows[0];
        const [pos] = await db
            .select({ id: schema_1.pointsOfSale.id, name: schema_1.pointsOfSale.name, branch_id: schema_1.pointsOfSale.branch_id })
            .from(schema_1.pointsOfSale)
            .where((0, drizzle_orm_1.eq)(schema_1.pointsOfSale.id, mainShift.point_of_sale_id))
            .limit(1);
        await db
            .update(schema_1.cashiers)
            .set({
            current_point_of_sale_id: mainShift.point_of_sale_id,
            current_cashier_shift_id: mainShift.id,
        })
            .where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, cashier.id));
        continueShift = true;
        shiftPayload = {
            cashierShiftId: mainShift.id,
            pointOfSaleId: mainShift.point_of_sale_id,
            pointOfSaleName: pos?.name ?? mainShift.point_of_sale_name,
            branchId: pos?.branch_id ?? null,
            startingBalance: (0, helpers_1.toNum)(member.starting_balance, 0),
            startedAt: member.joined_at,
        };
    }
    const token = (0, posAuth_1.signPosToken)({
        id: cashier.id,
        subdomain: req.subdomain || "",
        tokenVersion: cashier.token_version,
    });
    return (0, response_1.SuccessResponse)(res, {
        token,
        cashier: {
            id: cashier.id,
            name: cashier.name,
            isManager: Boolean(cashier.is_manager),
            reportAccess: cashier.report_access,
        },
        continueShift,
        shift: shiftPayload,
    }, 200);
}
async function posLogout(req, res) {
    const db = req.db;
    const cashierId = req.cashier.id;
    // Invalidate token; keep sub-shift open so next login continues it
    await db
        .update(schema_1.cashiers)
        .set({
        token_version: (0, drizzle_orm_1.sql) `${schema_1.cashiers.token_version} + 1`,
    })
        .where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, cashierId));
    return (0, response_1.SuccessResponse)(res, { loggedOut: true }, 200);
}
async function getPosProfile(req, res) {
    const db = req.db;
    const [row] = await db
        .select()
        .from(schema_1.cashiers)
        .where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, req.cashier.id))
        .limit(1);
    if (!row)
        throw new Errors_1.UnauthorizedError("Cashier not found");
    return (0, response_1.SuccessResponse)(res, {
        id: row.id,
        name: row.name,
        phone: row.phone,
        docImage: Array.isArray(row.doc_images) ? row.doc_images : [],
        shiftId: row.shift_id ?? null,
        isManager: Boolean(row.is_manager),
        reportAccess: row.report_access,
        status: row.status,
        pointOfSaleId: row.current_point_of_sale_id ?? null,
        pointOfSaleName: req.cashier.pointOfSaleName,
        branchId: req.cashier.branchId,
        cashierShiftId: row.current_cashier_shift_id ?? null,
    }, 200);
}
async function updatePosProfile(req, res) {
    const db = req.db;
    const cashierId = req.cashier.id;
    const { name, phone, currentPassword, password } = req.body;
    const [existing] = await db
        .select()
        .from(schema_1.cashiers)
        .where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, cashierId))
        .limit(1);
    if (!existing)
        throw new Errors_1.UnauthorizedError("Cashier not found");
    const updateData = {};
    if (name !== undefined)
        updateData.name = name.trim();
    if (phone !== undefined && phone.trim() !== existing.phone) {
        const [taken] = await db
            .select({ id: schema_1.cashiers.id })
            .from(schema_1.cashiers)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashiers.phone, phone.trim()), (0, drizzle_orm_1.ne)(schema_1.cashiers.id, cashierId)))
            .limit(1);
        if (taken)
            throw new Errors_1.ConflictError("Phone is already taken");
        updateData.phone = phone.trim();
    }
    if (password !== undefined) {
        if (!currentPassword) {
            throw new Errors_1.BadRequest("currentPassword is required to change password");
        }
        const ok = await bcrypt_1.default.compare(currentPassword, existing.password);
        if (!ok)
            throw new Errors_1.UnauthorizedError("Current password is incorrect");
        updateData.password = await bcrypt_1.default.hash(password, 10);
    }
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.cashiers).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, cashierId));
    }
    return getPosProfile(req, res);
}
async function selectPosPointsOfSale(req, res) {
    const rows = await req.db
        .select({
        id: schema_1.pointsOfSale.id,
        name: schema_1.pointsOfSale.name,
        nameAr: schema_1.pointsOfSale.name_ar,
        branchId: schema_1.pointsOfSale.branch_id,
    })
        .from(schema_1.pointsOfSale)
        .where((0, drizzle_orm_1.eq)(schema_1.pointsOfSale.status, "active"))
        .orderBy(schema_1.pointsOfSale.name);
    return (0, response_1.SuccessResponse)(res, rows, 200);
}
/**
 * Returns ONLY selectable financial accounts linked to the cashier's current POS.
 * Never exposes `balance` or `startCash`.
 */
async function selectPosFinancialAccounts(req, res) {
    const db = req.db;
    const posId = req.cashier.pointOfSaleId;
    const links = await db
        .select({ accountId: schema_1.pointOfSaleFinancialAccounts.financial_account_id })
        .from(schema_1.pointOfSaleFinancialAccounts)
        .where((0, drizzle_orm_1.eq)(schema_1.pointOfSaleFinancialAccounts.point_of_sale_id, posId));
    const accountIds = links.map((l) => l.accountId);
    if (accountIds.length === 0)
        return (0, response_1.SuccessResponse)(res, [], 200);
    const accounts = await db
        .select({
        id: schema_1.financialAccounts.id,
        name: schema_1.financialAccounts.name,
        nameAr: schema_1.financialAccounts.name_ar,
        isDefault: schema_1.financialAccounts.is_default,
    })
        .from(schema_1.financialAccounts)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.inArray)(schema_1.financialAccounts.id, accountIds), (0, drizzle_orm_1.eq)(schema_1.financialAccounts.status, "active")));
    return (0, response_1.SuccessResponse)(res, accounts.map((a) => ({
        id: a.id,
        name: a.name,
        nameAr: a.nameAr,
        isDefault: Boolean(a.isDefault),
    })), 200);
}
