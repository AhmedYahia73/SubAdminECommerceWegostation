"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listCashiers = listCashiers;
exports.selectCashiers = selectCashiers;
exports.getCashierById = getCashierById;
exports.createCashier = createCashier;
exports.updateCashier = updateCashier;
exports.deleteCashier = deleteCashier;
exports.logoutCashier = logoutCashier;
exports.getCashierShiftsByCashier = getCashierShiftsByCashier;
exports.listAllCashierShifts = listAllCashierShifts;
exports.selectCashierShifts = selectCashierShifts;
const bcrypt_1 = __importDefault(require("bcrypt"));
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const imageService_1 = require("../../services/imageService");
const helpers_1 = require("../../services/pos/helpers");
function parseDocImages(raw) {
    if (Array.isArray(raw))
        return raw.map(String).filter(Boolean);
    if (typeof raw === "string") {
        try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : raw.trim() ? [raw.trim()] : [];
        }
        catch {
            return raw.trim() ? [raw.trim()] : [];
        }
    }
    return [];
}
async function formatCashier(db, row) {
    let posName = null;
    if (row.current_point_of_sale_id) {
        const [pos] = await db
            .select({ name: schema_1.pointsOfSale.name })
            .from(schema_1.pointsOfSale)
            .where((0, drizzle_orm_1.eq)(schema_1.pointsOfSale.id, row.current_point_of_sale_id))
            .limit(1);
        posName = pos?.name ?? null;
    }
    return {
        id: row.id,
        name: row.name,
        phone: row.phone,
        docImage: parseDocImages(row.doc_images),
        shiftId: row.shift_id ?? null,
        isManager: Boolean(row.is_manager),
        reportAccess: row.report_access,
        status: row.status,
        pointOfSaleId: row.current_point_of_sale_id ?? null,
        pointOfSaleName: posName,
        cashierShiftId: row.current_cashier_shift_id ?? null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}
async function extractUploadedDocImages(req) {
    const urls = [];
    const files = Array.isArray(req.files)
        ? req.files
        : req.file
            ? [req.file]
            : [];
    for (const file of files) {
        const u = await (0, imageService_1.uploadImage)(req, file, "uploads");
        if (u)
            urls.push(u);
    }
    if (req.body.docImage !== undefined && req.body.docImage !== null) {
        const existingList = parseDocImages(req.body.docImage);
        urls.push(...existingList);
    }
    return Array.from(new Set(urls));
}
async function listCashiers(req, res) {
    const db = req.db;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const whereClause = search
        ? (0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.cashiers.name, `%${search}%`), (0, drizzle_orm_1.like)(schema_1.cashiers.phone, `%${search}%`))
        : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.cashiers)
        .where(whereClause);
    const total = Number(countRow?.total || 0);
    const rows = await db
        .select()
        .from(schema_1.cashiers)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.cashiers.createdAt))
        .limit(limit)
        .offset(offset);
    const items = await Promise.all(rows.map((r) => formatCashier(db, r)));
    return (0, response_1.SuccessResponse)(res, { items, page, limit, total }, 200);
}
async function selectCashiers(req, res) {
    const rows = await req.db
        .select({ id: schema_1.cashiers.id, name: schema_1.cashiers.name })
        .from(schema_1.cashiers)
        .where((0, drizzle_orm_1.eq)(schema_1.cashiers.status, "active"))
        .orderBy(schema_1.cashiers.name);
    return (0, response_1.SuccessResponse)(res, rows, 200);
}
async function getCashierById(req, res) {
    const db = req.db;
    const [row] = await db.select().from(schema_1.cashiers).where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, req.params.id)).limit(1);
    if (!row)
        throw new Errors_1.NotFound("Cashier not found");
    return (0, response_1.SuccessResponse)(res, await formatCashier(db, row), 200);
}
async function createCashier(req, res) {
    const db = req.db;
    const { name, phone, password, shiftId = null, isManager, reportAccess, status = "active" } = req.body;
    const [dup] = await db
        .select({ id: schema_1.cashiers.id })
        .from(schema_1.cashiers)
        .where((0, drizzle_orm_1.eq)(schema_1.cashiers.phone, phone))
        .limit(1);
    if (dup)
        throw new Errors_1.ConflictError("Phone number is already taken");
    if (shiftId) {
        const [sh] = await db.select().from(schema_1.shifts).where((0, drizzle_orm_1.eq)(schema_1.shifts.id, shiftId)).limit(1);
        if (!sh || sh.status !== "active")
            throw new Errors_1.BadRequest("Assigned shift must exist and be active");
    }
    const docUrls = await extractUploadedDocImages(req);
    const hashedPassword = await bcrypt_1.default.hash(password, 10);
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.cashiers).values({
        id,
        name,
        phone,
        password: hashedPassword,
        doc_images: docUrls,
        shift_id: shiftId,
        is_manager: Boolean(isManager),
        report_access: reportAccess,
        status,
    });
    const [created] = await db.select().from(schema_1.cashiers).where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, await formatCashier(db, created), 201);
}
async function updateCashier(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db.select().from(schema_1.cashiers).where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Cashier not found");
    const updateData = {};
    if (req.body.name !== undefined)
        updateData.name = req.body.name;
    if (req.body.phone !== undefined) {
        const [dup] = await db
            .select({ id: schema_1.cashiers.id })
            .from(schema_1.cashiers)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashiers.phone, req.body.phone), (0, drizzle_orm_1.ne)(schema_1.cashiers.id, id)))
            .limit(1);
        if (dup)
            throw new Errors_1.ConflictError("Phone number is already taken");
        updateData.phone = req.body.phone;
    }
    if (req.body.password !== undefined) {
        updateData.password = await bcrypt_1.default.hash(req.body.password, 10);
    }
    if (req.body.shiftId !== undefined) {
        if (req.body.shiftId) {
            const [sh] = await db
                .select()
                .from(schema_1.shifts)
                .where((0, drizzle_orm_1.eq)(schema_1.shifts.id, req.body.shiftId))
                .limit(1);
            if (!sh || sh.status !== "active") {
                throw new Errors_1.BadRequest("Assigned shift must exist and be active");
            }
        }
        updateData.shift_id = req.body.shiftId;
    }
    if (req.body.isManager !== undefined)
        updateData.is_manager = Boolean(req.body.isManager);
    if (req.body.reportAccess !== undefined)
        updateData.report_access = req.body.reportAccess;
    if (req.body.status !== undefined)
        updateData.status = req.body.status;
    const hasFiles = (Array.isArray(req.files) && req.files.length > 0) || Boolean(req.file);
    if (hasFiles || req.body.docImage !== undefined) {
        const oldUrls = parseDocImages(existing.doc_images);
        const nextUrls = await extractUploadedDocImages(req);
        const removed = oldUrls.filter((u) => !nextUrls.includes(u));
        for (const u of removed)
            await (0, imageService_1.deleteImage)(u);
        updateData.doc_images = nextUrls;
    }
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.cashiers).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, id));
    }
    const [updated] = await db.select().from(schema_1.cashiers).where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, await formatCashier(db, updated), 200);
}
async function deleteCashier(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db.select().from(schema_1.cashiers).where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Cashier not found");
    const [[shiftRow], [expRow]] = await Promise.all([
        db
            .select({ id: schema_1.cashierShiftCashiers.id })
            .from(schema_1.cashierShiftCashiers)
            .where((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_id, id))
            .limit(1),
        db.select({ id: schema_1.expenses.id }).from(schema_1.expenses).where((0, drizzle_orm_1.eq)(schema_1.expenses.cashier_id, id)).limit(1),
    ]);
    if (shiftRow || expRow) {
        throw new Errors_1.ConflictError("Cannot delete cashier with shift history or expenses");
    }
    for (const url of parseDocImages(existing.doc_images)) {
        await (0, imageService_1.deleteImage)(url);
    }
    await db.delete(schema_1.cashiers).where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, id));
    return (0, response_1.SuccessResponse)(res, { deleted: true }, 200);
}
async function logoutCashier(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db.select().from(schema_1.cashiers).where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Cashier not found");
    // Keep left_at as null so the cashier remains on the open shift history and
    // resumes (continueShift: true) on next login to close their drawer.
    await db
        .update(schema_1.cashiers)
        .set({
        current_point_of_sale_id: null,
        current_cashier_shift_id: null,
        token_version: (0, drizzle_orm_1.sql) `${schema_1.cashiers.token_version} + 1`,
    })
        .where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, id));
    const [updated] = await db.select().from(schema_1.cashiers).where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, await formatCashier(db, updated), 200);
}
async function queryCashierShifts(req, forcedCashierId) {
    const db = req.db;
    const { page, limit, offset } = (0, helpers_1.getListPagination)(req);
    const cashierId = forcedCashierId || req.query.cashierId;
    const pointOfSaleId = req.query.pointOfSaleId;
    const shiftId = req.query.shiftId;
    const openParam = req.query.open;
    const { start, end } = (0, helpers_1.parseDateRange)(req.query.dateFrom, req.query.dateTo);
    const conditions = [];
    if (pointOfSaleId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.cashierShifts.point_of_sale_id, pointOfSaleId));
    if (shiftId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.cashierShifts.shift_id, shiftId));
    if (openParam === "true")
        conditions.push((0, drizzle_orm_1.isNull)(schema_1.cashierShifts.end_time));
    if (openParam === "false")
        conditions.push((0, drizzle_orm_1.isNotNull)(schema_1.cashierShifts.end_time));
    if (start)
        conditions.push((0, drizzle_orm_1.gte)(schema_1.cashierShifts.start_time, start));
    if (end)
        conditions.push((0, drizzle_orm_1.lte)(schema_1.cashierShifts.start_time, end));
    if (cashierId) {
        const joined = await db
            .select({ csid: schema_1.cashierShiftCashiers.cashier_shift_id })
            .from(schema_1.cashierShiftCashiers)
            .where((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_id, cashierId));
        if (joined.length === 0)
            return { items: [], page, limit, total: 0 };
        conditions.push((0, drizzle_orm_1.inArray)(schema_1.cashierShifts.id, joined.map((j) => j.csid)));
    }
    const whereClause = conditions.length > 0 ? (0, drizzle_orm_1.and)(...conditions) : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.cashierShifts)
        .where(whereClause);
    const total = Number(countRow?.total || 0);
    const rows = await db
        .select()
        .from(schema_1.cashierShifts)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.cashierShifts.start_time))
        .limit(limit)
        .offset(offset);
    const items = await Promise.all(rows.map(async (r) => {
        const members = await db
            .select()
            .from(schema_1.cashierShiftCashiers)
            .where((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_shift_id, r.id));
        return {
            id: r.id,
            pointOfSaleId: r.point_of_sale_id,
            pointOfSaleName: r.point_of_sale_name,
            shiftId: r.shift_id ?? null,
            shiftName: r.shift_name ?? null,
            startTime: r.start_time,
            endTime: r.end_time ?? null,
            cashiers: members.map((m) => ({
                cashierId: m.cashier_id,
                cashierName: m.cashier_name,
                startedAt: m.joined_at,
                endedAt: m.left_at ?? null,
                startingBalance: (0, helpers_1.toNum)(m.starting_balance, 0),
                returnsBalance: (0, helpers_1.toNum)(m.returns_balance, 0),
                expensesBalance: (0, helpers_1.toNum)(m.expenses_balance, 0),
                balance: m.balance !== null ? (0, helpers_1.toNum)(m.balance) : null,
                cashCollected: m.cash_collected !== null ? (0, helpers_1.toNum)(m.cash_collected) : null,
                cashGap: m.cash_gap !== null ? (0, helpers_1.toNum)(m.cash_gap) : null,
            })),
            startingBalance: (0, helpers_1.toNum)(r.starting_balance, 0),
            returnsBalance: (0, helpers_1.toNum)(r.returns_balance, 0),
            expensesBalance: (0, helpers_1.toNum)(r.expenses_balance, 0),
            balance: r.balance !== null ? (0, helpers_1.toNum)(r.balance) : null,
            cashCollected: r.cash_collected !== null ? (0, helpers_1.toNum)(r.cash_collected) : null,
            cashGap: r.cash_gap !== null ? (0, helpers_1.toNum)(r.cash_gap) : null,
            closedBy: r.closed_by ?? null,
        };
    }));
    return { items, page, limit, total };
}
async function getCashierShiftsByCashier(req, res) {
    const [exists] = await req.db
        .select({ id: schema_1.cashiers.id })
        .from(schema_1.cashiers)
        .where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, req.params.id))
        .limit(1);
    if (!exists)
        throw new Errors_1.NotFound("Cashier not found");
    return (0, response_1.SuccessResponse)(res, await queryCashierShifts(req, req.params.id), 200);
}
async function listAllCashierShifts(req, res) {
    return (0, response_1.SuccessResponse)(res, await queryCashierShifts(req), 200);
}
async function selectCashierShifts(req, res) {
    const rows = await req.db
        .select({
        id: schema_1.cashierShifts.id,
        shiftName: schema_1.cashierShifts.shift_name,
        startTime: schema_1.cashierShifts.start_time,
        pointOfSaleName: schema_1.cashierShifts.point_of_sale_name,
    })
        .from(schema_1.cashierShifts)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.cashierShifts.start_time));
    const items = rows.map((r) => {
        const startIso = r.startTime instanceof Date ? r.startTime.toISOString() : String(r.startTime);
        const labelPrefix = r.shiftName ? `${r.shiftName} - ` : "";
        return {
            id: r.id,
            name: `${labelPrefix}${startIso}`,
            startTime: r.startTime,
            pointOfSaleName: r.pointOfSaleName,
        };
    });
    return (0, response_1.SuccessResponse)(res, items, 200);
}
