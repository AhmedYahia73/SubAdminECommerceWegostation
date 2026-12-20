"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listFinancialAccounts = listFinancialAccounts;
exports.selectFinancialAccounts = selectFinancialAccounts;
exports.getFinancialAccountById = getFinancialAccountById;
exports.createFinancialAccount = createFinancialAccount;
exports.updateFinancialAccount = updateFinancialAccount;
exports.deleteFinancialAccount = deleteFinancialAccount;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const imageService_1 = require("../../services/imageService");
const helpers_1 = require("../../services/pos/helpers");
async function formatFinancialAccount(db, row) {
    const linkedBranches = await db
        .select({ id: schema_1.branches.id, name: schema_1.branches.name })
        .from(schema_1.branchFinancialAccounts)
        .innerJoin(schema_1.branches, (0, drizzle_orm_1.eq)(schema_1.branchFinancialAccounts.branch_id, schema_1.branches.id))
        .where((0, drizzle_orm_1.eq)(schema_1.branchFinancialAccounts.financial_account_id, row.id));
    return {
        id: row.id,
        name: row.name,
        nameAr: row.name_ar,
        startCash: (0, helpers_1.toNum)(row.start_cash, 0),
        balance: (0, helpers_1.toNum)(row.balance, 0),
        icon: row.icon ?? null,
        isDefault: Boolean(row.is_default),
        status: row.status,
        branches: linkedBranches,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}
async function listFinancialAccounts(req, res) {
    const db = req.db;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const whereClause = search
        ? (0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.financialAccounts.name, `%${search}%`), (0, drizzle_orm_1.like)(schema_1.financialAccounts.name_ar, `%${search}%`))
        : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.financialAccounts)
        .where(whereClause);
    const total = Number(countRow?.total || 0);
    const rows = await db
        .select()
        .from(schema_1.financialAccounts)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.financialAccounts.is_default), (0, drizzle_orm_1.desc)(schema_1.financialAccounts.createdAt))
        .limit(limit)
        .offset(offset);
    const items = await Promise.all(rows.map((r) => formatFinancialAccount(db, r)));
    return (0, response_1.SuccessResponse)(res, { items, page, limit, total }, 200);
}
async function selectFinancialAccounts(req, res) {
    const rows = await req.db
        .select({
        id: schema_1.financialAccounts.id,
        name: schema_1.financialAccounts.name,
        nameAr: schema_1.financialAccounts.name_ar,
        isDefault: schema_1.financialAccounts.is_default,
    })
        .from(schema_1.financialAccounts)
        .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.status, "active"))
        .orderBy((0, drizzle_orm_1.desc)(schema_1.financialAccounts.is_default), schema_1.financialAccounts.name);
    return (0, response_1.SuccessResponse)(res, rows, 200);
}
async function getFinancialAccountById(req, res) {
    const db = req.db;
    const [row] = await db
        .select()
        .from(schema_1.financialAccounts)
        .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, req.params.id))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Financial account not found");
    return (0, response_1.SuccessResponse)(res, await formatFinancialAccount(db, row), 200);
}
async function createFinancialAccount(req, res) {
    const db = req.db;
    const { name, nameAr, startCash, icon, status } = req.body;
    let iconUrl = null;
    if (req.file || (icon && String(icon).trim())) {
        iconUrl = (await (0, imageService_1.uploadImage)(req, req.file || icon, "uploads")) || null;
    }
    const id = (0, crypto_1.randomUUID)();
    const cashStr = (0, helpers_1.toDecimalStr)((0, helpers_1.toNum)(startCash, 0), 2);
    await db.insert(schema_1.financialAccounts).values({
        id,
        name,
        name_ar: nameAr,
        start_cash: cashStr,
        balance: cashStr,
        icon: iconUrl,
        is_default: false,
        status,
    });
    const [created] = await db
        .select()
        .from(schema_1.financialAccounts)
        .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, id))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, await formatFinancialAccount(db, created), 201);
}
async function updateFinancialAccount(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db
        .select()
        .from(schema_1.financialAccounts)
        .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, id))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Financial account not found");
    const { name, nameAr, startCash, icon, status } = req.body;
    const updateData = {};
    if (name !== undefined)
        updateData.name = name;
    if (nameAr !== undefined)
        updateData.name_ar = nameAr;
    if (status !== undefined)
        updateData.status = status;
    if (startCash !== undefined) {
        const [exp] = await db
            .select({ id: schema_1.expenses.id })
            .from(schema_1.expenses)
            .where((0, drizzle_orm_1.eq)(schema_1.expenses.financial_account_id, id))
            .limit(1);
        const [pay] = await db
            .select({ id: schema_1.purchasePayments.id })
            .from(schema_1.purchasePayments)
            .where((0, drizzle_orm_1.eq)(schema_1.purchasePayments.financial_account_id, id))
            .limit(1);
        if (exp || pay) {
            throw new Errors_1.BadRequest("startCash cannot be changed after an expense or purchase payment");
        }
        const cashStr = (0, helpers_1.toDecimalStr)((0, helpers_1.toNum)(startCash, 0), 2);
        updateData.start_cash = cashStr;
        updateData.balance = cashStr;
    }
    if (req.file) {
        updateData.icon = (await (0, imageService_1.updateImage)(req, req.file, "uploads", existing.icon)) || null;
    }
    else if (icon !== undefined && icon !== existing.icon) {
        if (icon === null || String(icon).trim() === "") {
            await (0, imageService_1.deleteImage)(existing.icon);
            updateData.icon = null;
        }
        else {
            updateData.icon = (await (0, imageService_1.updateImage)(req, icon, "uploads", existing.icon)) || null;
        }
    }
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.financialAccounts).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, id));
    }
    const [updated] = await db
        .select()
        .from(schema_1.financialAccounts)
        .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, id))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, await formatFinancialAccount(db, updated), 200);
}
async function deleteFinancialAccount(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db
        .select()
        .from(schema_1.financialAccounts)
        .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, id))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Financial account not found");
    if (existing.is_default) {
        throw new Errors_1.ConflictError("The default Cash account cannot be deleted; disable its status instead");
    }
    const [[bLink], [posLink], [exp], [pay]] = await Promise.all([
        db
            .select({ id: schema_1.branchFinancialAccounts.id })
            .from(schema_1.branchFinancialAccounts)
            .where((0, drizzle_orm_1.eq)(schema_1.branchFinancialAccounts.financial_account_id, id))
            .limit(1),
        db
            .select({ id: schema_1.pointOfSaleFinancialAccounts.id })
            .from(schema_1.pointOfSaleFinancialAccounts)
            .where((0, drizzle_orm_1.eq)(schema_1.pointOfSaleFinancialAccounts.financial_account_id, id))
            .limit(1),
        db
            .select({ id: schema_1.expenses.id })
            .from(schema_1.expenses)
            .where((0, drizzle_orm_1.eq)(schema_1.expenses.financial_account_id, id))
            .limit(1),
        db
            .select({ id: schema_1.purchasePayments.id })
            .from(schema_1.purchasePayments)
            .where((0, drizzle_orm_1.eq)(schema_1.purchasePayments.financial_account_id, id))
            .limit(1),
    ]);
    if (bLink || posLink || exp || pay) {
        throw new Errors_1.ConflictError("Financial account is still in use and cannot be deleted");
    }
    await (0, imageService_1.deleteImage)(existing.icon);
    await db.delete(schema_1.financialAccounts).where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, id));
    return (0, response_1.SuccessResponse)(res, { deleted: true }, 200);
}
