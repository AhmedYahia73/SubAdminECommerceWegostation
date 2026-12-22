"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listBranches = listBranches;
exports.selectBranches = selectBranches;
exports.getBranchById = getBranchById;
exports.createBranch = createBranch;
exports.updateBranch = updateBranch;
exports.deleteBranch = deleteBranch;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
const defaultCashService_1 = require("../../services/pos/defaultCashService");
async function formatBranch(db, row) {
    const links = await db
        .select({
        id: schema_1.financialAccounts.id,
        name: schema_1.financialAccounts.name,
        nameAr: schema_1.financialAccounts.name_ar,
        isDefault: schema_1.financialAccounts.is_default,
        status: schema_1.financialAccounts.status,
    })
        .from(schema_1.branchFinancialAccounts)
        .innerJoin(schema_1.financialAccounts, (0, drizzle_orm_1.eq)(schema_1.branchFinancialAccounts.financial_account_id, schema_1.financialAccounts.id))
        .where((0, drizzle_orm_1.eq)(schema_1.branchFinancialAccounts.branch_id, row.id));
    return {
        id: row.id,
        name: row.name,
        nameAr: row.name_ar,
        status: row.status,
        lat: row.lat !== null ? (0, helpers_1.toNum)(row.lat) : null,
        lng: row.lng !== null ? (0, helpers_1.toNum)(row.lng) : null,
        stock: (0, helpers_1.toNum)(row.stock, 0),
        showedStock: (0, helpers_1.toNum)(row.showed_stock, 0),
        hideStock: (0, helpers_1.toNum)(row.hide_stock, 0),
        financialAccountIds: links.map((l) => l.id),
        financialAccounts: links,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}
async function listBranches(req, res) {
    const db = req.db;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const whereClause = search
        ? (0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.branches.name, `%${search}%`), (0, drizzle_orm_1.like)(schema_1.branches.name_ar, `%${search}%`))
        : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.branches)
        .where(whereClause);
    const total = Number(countRow?.total || 0);
    const rows = await db
        .select()
        .from(schema_1.branches)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.branches.createdAt))
        .limit(limit)
        .offset(offset);
    const items = await Promise.all(rows.map((r) => formatBranch(db, r)));
    return (0, response_1.SuccessResponse)(res, { items, page, limit, total }, 200);
}
async function selectBranches(req, res) {
    const rows = await req.db
        .select({ id: schema_1.branches.id, name: schema_1.branches.name, nameAr: schema_1.branches.name_ar })
        .from(schema_1.branches)
        .where((0, drizzle_orm_1.eq)(schema_1.branches.status, "active"))
        .orderBy(schema_1.branches.name);
    return (0, response_1.SuccessResponse)(res, rows, 200);
}
async function getBranchById(req, res) {
    const db = req.db;
    const [row] = await db.select().from(schema_1.branches).where((0, drizzle_orm_1.eq)(schema_1.branches.id, req.params.id)).limit(1);
    if (!row)
        throw new Errors_1.NotFound("Branch not found");
    return (0, response_1.SuccessResponse)(res, await formatBranch(db, row), 200);
}
async function resolveBranchAccountIds(db, requestedIds) {
    const uniqueIds = Array.from(new Set(requestedIds));
    if (uniqueIds.length > 0) {
        const found = await db
            .select({ id: schema_1.financialAccounts.id })
            .from(schema_1.financialAccounts)
            .where((0, drizzle_orm_1.inArray)(schema_1.financialAccounts.id, uniqueIds));
        if (found.length !== uniqueIds.length) {
            throw new Errors_1.BadRequest("One or more financialAccountIds do not belong to this store");
        }
    }
    const defaultCash = await (0, defaultCashService_1.ensureAndGetDefaultCashAccount)(db);
    if (!uniqueIds.includes(defaultCash.id)) {
        uniqueIds.push(defaultCash.id);
    }
    return uniqueIds;
}
async function createBranch(req, res) {
    const db = req.db;
    const { name, nameAr, financialAccountIds, status, lat, lng } = req.body;
    const accountIds = await resolveBranchAccountIds(db, financialAccountIds);
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.branches).values({
        id,
        name,
        name_ar: nameAr,
        status,
        lat: lat != null ? String(lat) : null,
        lng: lng != null ? String(lng) : null,
        stock: "0.000",
        showed_stock: "0.000",
        hide_stock: "0.000",
    });
    if (accountIds.length > 0) {
        await db.insert(schema_1.branchFinancialAccounts).values(accountIds.map((aid) => ({
            branch_id: id,
            financial_account_id: aid,
        })));
    }
    const [created] = await db.select().from(schema_1.branches).where((0, drizzle_orm_1.eq)(schema_1.branches.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, await formatBranch(db, created), 201);
}
async function updateBranch(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db.select().from(schema_1.branches).where((0, drizzle_orm_1.eq)(schema_1.branches.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Branch not found");
    const { name, nameAr, financialAccountIds, status, lat, lng } = req.body;
    if (financialAccountIds !== undefined) {
        const nextIds = await resolveBranchAccountIds(db, financialAccountIds);
        const currentLinks = await db
            .select({ aid: schema_1.branchFinancialAccounts.financial_account_id })
            .from(schema_1.branchFinancialAccounts)
            .where((0, drizzle_orm_1.eq)(schema_1.branchFinancialAccounts.branch_id, id));
        const removedIds = currentLinks.map((c) => c.aid).filter((aid) => !nextIds.includes(aid));
        if (removedIds.length > 0) {
            const posRows = await db
                .select({ id: schema_1.pointsOfSale.id })
                .from(schema_1.pointsOfSale)
                .where((0, drizzle_orm_1.eq)(schema_1.pointsOfSale.branch_id, id));
            if (posRows.length > 0) {
                const posLinks = await db
                    .select({ id: schema_1.pointOfSaleFinancialAccounts.id })
                    .from(schema_1.pointOfSaleFinancialAccounts)
                    .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.inArray)(schema_1.pointOfSaleFinancialAccounts.point_of_sale_id, posRows.map((p) => p.id)), (0, drizzle_orm_1.inArray)(schema_1.pointOfSaleFinancialAccounts.financial_account_id, removedIds)))
                    .limit(1);
                if (posLinks.length > 0) {
                    throw new Errors_1.ConflictError("Cannot remove a financial account still used by a point of sale on this branch");
                }
            }
        }
        await db.delete(schema_1.branchFinancialAccounts).where((0, drizzle_orm_1.eq)(schema_1.branchFinancialAccounts.branch_id, id));
        if (nextIds.length > 0) {
            await db.insert(schema_1.branchFinancialAccounts).values(nextIds.map((aid) => ({
                branch_id: id,
                financial_account_id: aid,
            })));
        }
    }
    const updateData = {};
    if (name !== undefined)
        updateData.name = name;
    if (nameAr !== undefined)
        updateData.name_ar = nameAr;
    if (status !== undefined)
        updateData.status = status;
    if (lat !== undefined)
        updateData.lat = lat === null ? null : String(lat);
    if (lng !== undefined)
        updateData.lng = lng === null ? null : String(lng);
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.branches).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.branches.id, id));
    }
    const [updated] = await db.select().from(schema_1.branches).where((0, drizzle_orm_1.eq)(schema_1.branches.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, await formatBranch(db, updated), 200);
}
async function deleteBranch(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db.select().from(schema_1.branches).where((0, drizzle_orm_1.eq)(schema_1.branches.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Branch not found");
    const posRows = await db
        .select({ id: schema_1.pointsOfSale.id })
        .from(schema_1.pointsOfSale)
        .where((0, drizzle_orm_1.eq)(schema_1.pointsOfSale.branch_id, id));
    if (posRows.length > 0) {
        throw new Errors_1.ConflictError("Cannot delete branch with points of sale");
    }
    const [stockRow] = await db
        .select({ id: schema_1.productStock.id })
        .from(schema_1.productStock)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productStock.branch_id, id), (0, drizzle_orm_1.gt)(schema_1.productStock.quantity, "0.000")))
        .limit(1);
    if (stockRow) {
        throw new Errors_1.ConflictError("Cannot delete branch with stock greater than 0");
    }
    const [transferRow] = await db
        .select({ id: schema_1.transfers.id })
        .from(schema_1.transfers)
        .where((0, drizzle_orm_1.or)((0, drizzle_orm_1.eq)(schema_1.transfers.from_branch_id, id), (0, drizzle_orm_1.eq)(schema_1.transfers.to_branch_id, id)))
        .limit(1);
    if (transferRow) {
        throw new Errors_1.ConflictError("Cannot delete branch used in transfers");
    }
    const [[purchaseRow], [wasteRow], [stockingRow]] = await Promise.all([
        db.select({ id: schema_1.purchases.id }).from(schema_1.purchases).where((0, drizzle_orm_1.eq)(schema_1.purchases.branch_id, id)).limit(1),
        db.select({ id: schema_1.wastedProducts.id }).from(schema_1.wastedProducts).where((0, drizzle_orm_1.eq)(schema_1.wastedProducts.branch_id, id)).limit(1),
        db.select({ id: schema_1.stockings.id }).from(schema_1.stockings).where((0, drizzle_orm_1.eq)(schema_1.stockings.branch_id, id)).limit(1),
    ]);
    if (purchaseRow || wasteRow || stockingRow) {
        throw new Errors_1.ConflictError("Cannot delete branch referenced by purchases, waste, or stocking records");
    }
    await db.delete(schema_1.branches).where((0, drizzle_orm_1.eq)(schema_1.branches.id, id));
    return (0, response_1.SuccessResponse)(res, { deleted: true }, 200);
}
