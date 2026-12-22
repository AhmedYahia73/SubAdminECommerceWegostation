"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listPointsOfSale = listPointsOfSale;
exports.selectPointsOfSale = selectPointsOfSale;
exports.getPointOfSaleById = getPointOfSaleById;
exports.createPointOfSale = createPointOfSale;
exports.updatePointOfSale = updatePointOfSale;
exports.deletePointOfSale = deletePointOfSale;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
const defaultCashService_1 = require("../../services/pos/defaultCashService");
async function formatPos(db, row) {
    const [branchRow] = await db
        .select({ id: schema_1.branches.id, name: schema_1.branches.name })
        .from(schema_1.branches)
        .where((0, drizzle_orm_1.eq)(schema_1.branches.id, row.branch_id))
        .limit(1);
    const accLinks = await db
        .select({
        id: schema_1.financialAccounts.id,
        name: schema_1.financialAccounts.name,
        nameAr: schema_1.financialAccounts.name_ar,
        isDefault: schema_1.financialAccounts.is_default,
    })
        .from(schema_1.pointOfSaleFinancialAccounts)
        .innerJoin(schema_1.financialAccounts, (0, drizzle_orm_1.eq)(schema_1.pointOfSaleFinancialAccounts.financial_account_id, schema_1.financialAccounts.id))
        .where((0, drizzle_orm_1.eq)(schema_1.pointOfSaleFinancialAccounts.point_of_sale_id, row.id));
    const [openShift] = await db
        .select({ id: schema_1.cashierShifts.id })
        .from(schema_1.cashierShifts)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShifts.point_of_sale_id, row.id), (0, drizzle_orm_1.isNull)(schema_1.cashierShifts.end_time)))
        .limit(1);
    const openCashiers = openShift
        ? await db
            .select({
            id: schema_1.cashierShiftCashiers.cashier_id,
            name: schema_1.cashierShiftCashiers.cashier_name,
        })
            .from(schema_1.cashierShiftCashiers)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_shift_id, openShift.id), (0, drizzle_orm_1.isNull)(schema_1.cashierShiftCashiers.left_at)))
        : [];
    return {
        id: row.id,
        name: row.name,
        nameAr: row.name_ar,
        branchId: row.branch_id,
        branchName: branchRow?.name ?? null,
        printType: row.print_type,
        printerHost: row.printer_host ?? null,
        printerName: row.printer_name,
        printerIp: row.printer_ip,
        status: row.status,
        financialAccountIds: accLinks.map((a) => a.id),
        financialAccounts: accLinks,
        openShiftId: openShift?.id ?? null,
        openCashiers,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}
async function validatePosAccountsForBranch(db, branchId, requestedIds) {
    const uniqueIds = Array.from(new Set(requestedIds));
    const defaultCash = await (0, defaultCashService_1.ensureAndGetDefaultCashAccount)(db);
    if (!uniqueIds.includes(defaultCash.id)) {
        uniqueIds.push(defaultCash.id);
    }
    const branchLinks = await db
        .select({ aid: schema_1.branchFinancialAccounts.financial_account_id })
        .from(schema_1.branchFinancialAccounts)
        .where((0, drizzle_orm_1.eq)(schema_1.branchFinancialAccounts.branch_id, branchId));
    const allowedSet = new Set(branchLinks.map((l) => l.aid));
    allowedSet.add(defaultCash.id);
    for (const aid of uniqueIds) {
        if (!allowedSet.has(aid)) {
            throw new Errors_1.BadRequest("Every financial account must already be linked to the POS branch");
        }
    }
    return uniqueIds;
}
async function listPointsOfSale(req, res) {
    const db = req.db;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const whereClause = search
        ? (0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.pointsOfSale.name, `%${search}%`), (0, drizzle_orm_1.like)(schema_1.pointsOfSale.name_ar, `%${search}%`))
        : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.pointsOfSale)
        .where(whereClause);
    const total = Number(countRow?.total || 0);
    const rows = await db
        .select()
        .from(schema_1.pointsOfSale)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.pointsOfSale.createdAt))
        .limit(limit)
        .offset(offset);
    const items = await Promise.all(rows.map((r) => formatPos(db, r)));
    return (0, response_1.SuccessResponse)(res, { items, page, limit, total }, 200);
}
async function selectPointsOfSale(req, res) {
    const rows = await req.db
        .select({ id: schema_1.pointsOfSale.id, name: schema_1.pointsOfSale.name, nameAr: schema_1.pointsOfSale.name_ar })
        .from(schema_1.pointsOfSale)
        .where((0, drizzle_orm_1.eq)(schema_1.pointsOfSale.status, "active"))
        .orderBy(schema_1.pointsOfSale.name);
    return (0, response_1.SuccessResponse)(res, rows, 200);
}
async function getPointOfSaleById(req, res) {
    const db = req.db;
    const [row] = await db
        .select()
        .from(schema_1.pointsOfSale)
        .where((0, drizzle_orm_1.eq)(schema_1.pointsOfSale.id, req.params.id))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Point of sale not found");
    return (0, response_1.SuccessResponse)(res, await formatPos(db, row), 200);
}
async function createPointOfSale(req, res) {
    const db = req.db;
    const { name, nameAr, branchId, printType, printerHost, printerName, printerIp, status, financialAccountIds } = req.body;
    const [branch] = await db.select().from(schema_1.branches).where((0, drizzle_orm_1.eq)(schema_1.branches.id, branchId)).limit(1);
    if (!branch)
        throw new Errors_1.BadRequest("Branch not found");
    if (branch.status !== "active")
        throw new Errors_1.BadRequest("Branch must be active");
    const accountIds = await validatePosAccountsForBranch(db, branchId, financialAccountIds);
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.pointsOfSale).values({
        id,
        name,
        name_ar: nameAr,
        branch_id: branchId,
        print_type: printType,
        printer_host: printType === "network" ? printerHost : null,
        printer_name: printerName,
        printer_ip: printerIp,
        status,
    });
    await db
        .insert(schema_1.pointOfSaleFinancialAccounts)
        .values(accountIds.map((aid) => ({ point_of_sale_id: id, financial_account_id: aid })));
    const [created] = await db.select().from(schema_1.pointsOfSale).where((0, drizzle_orm_1.eq)(schema_1.pointsOfSale.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, await formatPos(db, created), 201);
}
async function updatePointOfSale(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db
        .select()
        .from(schema_1.pointsOfSale)
        .where((0, drizzle_orm_1.eq)(schema_1.pointsOfSale.id, id))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Point of sale not found");
    const nextBranchId = req.body.branchId ?? existing.branch_id;
    if (req.body.branchId) {
        const [branch] = await db
            .select()
            .from(schema_1.branches)
            .where((0, drizzle_orm_1.eq)(schema_1.branches.id, nextBranchId))
            .limit(1);
        if (!branch)
            throw new Errors_1.BadRequest("Branch not found");
        if (branch.status !== "active")
            throw new Errors_1.BadRequest("Branch must be active");
    }
    const nextPrintType = req.body.printType ?? existing.print_type;
    const nextPrinterHost = req.body.printerHost !== undefined ? req.body.printerHost : existing.printer_host;
    if (nextPrintType === "network" && !nextPrinterHost) {
        throw new Errors_1.BadRequest("printerHost is required when printType is network");
    }
    if (nextPrintType === "usb" && nextPrinterHost) {
        throw new Errors_1.BadRequest("printerHost must be null when printType is usb");
    }
    if (req.body.financialAccountIds !== undefined || req.body.branchId !== undefined) {
        const currentLinks = await db
            .select({ aid: schema_1.pointOfSaleFinancialAccounts.financial_account_id })
            .from(schema_1.pointOfSaleFinancialAccounts)
            .where((0, drizzle_orm_1.eq)(schema_1.pointOfSaleFinancialAccounts.point_of_sale_id, id));
        const desiredIds = req.body.financialAccountIds ?? currentLinks.map((c) => c.aid);
        const nextIds = await validatePosAccountsForBranch(db, nextBranchId, desiredIds);
        await db
            .delete(schema_1.pointOfSaleFinancialAccounts)
            .where((0, drizzle_orm_1.eq)(schema_1.pointOfSaleFinancialAccounts.point_of_sale_id, id));
        await db
            .insert(schema_1.pointOfSaleFinancialAccounts)
            .values(nextIds.map((aid) => ({ point_of_sale_id: id, financial_account_id: aid })));
    }
    const updateData = {};
    if (req.body.name !== undefined)
        updateData.name = req.body.name;
    if (req.body.nameAr !== undefined)
        updateData.name_ar = req.body.nameAr;
    if (req.body.branchId !== undefined)
        updateData.branch_id = nextBranchId;
    if (req.body.printType !== undefined)
        updateData.print_type = nextPrintType;
    if (req.body.printerHost !== undefined || req.body.printType === "usb") {
        updateData.printer_host = nextPrintType === "network" ? nextPrinterHost : null;
    }
    if (req.body.printerName !== undefined)
        updateData.printer_name = req.body.printerName;
    if (req.body.printerIp !== undefined)
        updateData.printer_ip = req.body.printerIp;
    if (req.body.status !== undefined)
        updateData.status = req.body.status;
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.pointsOfSale).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.pointsOfSale.id, id));
    }
    const [updated] = await db
        .select()
        .from(schema_1.pointsOfSale)
        .where((0, drizzle_orm_1.eq)(schema_1.pointsOfSale.id, id))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, await formatPos(db, updated), 200);
}
async function deletePointOfSale(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db
        .select()
        .from(schema_1.pointsOfSale)
        .where((0, drizzle_orm_1.eq)(schema_1.pointsOfSale.id, id))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Point of sale not found");
    const [shift] = await db
        .select({ id: schema_1.cashierShifts.id })
        .from(schema_1.cashierShifts)
        .where((0, drizzle_orm_1.eq)(schema_1.cashierShifts.point_of_sale_id, id))
        .limit(1);
    if (shift) {
        throw new Errors_1.ConflictError("Cannot delete point of sale with worked-shift history");
    }
    await db.delete(schema_1.pointsOfSale).where((0, drizzle_orm_1.eq)(schema_1.pointsOfSale.id, id));
    return (0, response_1.SuccessResponse)(res, { deleted: true }, 200);
}
