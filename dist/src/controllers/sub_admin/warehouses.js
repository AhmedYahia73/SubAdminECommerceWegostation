"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listWarehouses = listWarehouses;
exports.selectWarehouses = selectWarehouses;
exports.getWarehouseById = getWarehouseById;
exports.createWarehouse = createWarehouse;
exports.updateWarehouse = updateWarehouse;
exports.deleteWarehouse = deleteWarehouse;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
async function formatWarehouse(db, row) {
    const links = row.all_branches
        ? []
        : await db
            .select({ id: schema_1.branches.id, name: schema_1.branches.name })
            .from(schema_1.warehouseBranches)
            .innerJoin(schema_1.branches, (0, drizzle_orm_1.eq)(schema_1.warehouseBranches.branch_id, schema_1.branches.id))
            .where((0, drizzle_orm_1.eq)(schema_1.warehouseBranches.warehouse_id, row.id));
    return {
        id: row.id,
        name: row.name,
        nameAr: row.name_ar,
        allBranches: Boolean(row.all_branches),
        branchIds: links.map((l) => l.id),
        branches: links,
        status: row.status,
        stock: (0, helpers_1.toNum)(row.stock, 0),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}
async function listWarehouses(req, res) {
    const db = req.db;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const whereClause = search
        ? (0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.warehouses.name, `%${search}%`), (0, drizzle_orm_1.like)(schema_1.warehouses.name_ar, `%${search}%`))
        : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.warehouses)
        .where(whereClause);
    const total = Number(countRow?.total || 0);
    const rows = await db
        .select()
        .from(schema_1.warehouses)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.warehouses.createdAt))
        .limit(limit)
        .offset(offset);
    const items = await Promise.all(rows.map((r) => formatWarehouse(db, r)));
    return (0, response_1.SuccessResponse)(res, { items, page, limit, total }, 200);
}
async function selectWarehouses(req, res) {
    const rows = await req.db
        .select({ id: schema_1.warehouses.id, name: schema_1.warehouses.name, nameAr: schema_1.warehouses.name_ar })
        .from(schema_1.warehouses)
        .where((0, drizzle_orm_1.eq)(schema_1.warehouses.status, "active"))
        .orderBy(schema_1.warehouses.name);
    return (0, response_1.SuccessResponse)(res, rows, 200);
}
async function getWarehouseById(req, res) {
    const db = req.db;
    const [row] = await db
        .select()
        .from(schema_1.warehouses)
        .where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, req.params.id))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Warehouse not found");
    return (0, response_1.SuccessResponse)(res, await formatWarehouse(db, row), 200);
}
async function syncWarehouseBranches(db, warehouseId, branchIds) {
    const uniqueIds = Array.from(new Set(branchIds));
    if (uniqueIds.length > 0) {
        const found = await db
            .select({ id: schema_1.branches.id })
            .from(schema_1.branches)
            .where((0, drizzle_orm_1.inArray)(schema_1.branches.id, uniqueIds));
        if (found.length !== uniqueIds.length) {
            throw new Errors_1.BadRequest("One or more branchIds do not belong to this store");
        }
    }
    await db.delete(schema_1.warehouseBranches).where((0, drizzle_orm_1.eq)(schema_1.warehouseBranches.warehouse_id, warehouseId));
    if (uniqueIds.length > 0) {
        await db
            .insert(schema_1.warehouseBranches)
            .values(uniqueIds.map((bid) => ({ warehouse_id: warehouseId, branch_id: bid })));
    }
}
async function createWarehouse(req, res) {
    const db = req.db;
    const { name, nameAr, branchIds, status } = req.body;
    const allBranches = branchIds.length === 0;
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.warehouses).values({
        id,
        name,
        name_ar: nameAr,
        all_branches: allBranches,
        status,
        stock: "0.000",
    });
    if (!allBranches) {
        await syncWarehouseBranches(db, id, branchIds);
    }
    const [created] = await db.select().from(schema_1.warehouses).where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, await formatWarehouse(db, created), 201);
}
async function updateWarehouse(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db.select().from(schema_1.warehouses).where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Warehouse not found");
    const { name, nameAr, branchIds, status } = req.body;
    const updateData = {};
    if (name !== undefined)
        updateData.name = name;
    if (nameAr !== undefined)
        updateData.name_ar = nameAr;
    if (status !== undefined)
        updateData.status = status;
    if (branchIds !== undefined) {
        updateData.all_branches = branchIds.length === 0;
        await syncWarehouseBranches(db, id, branchIds);
    }
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.warehouses).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, id));
    }
    const [updated] = await db.select().from(schema_1.warehouses).where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, await formatWarehouse(db, updated), 200);
}
async function deleteWarehouse(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db.select().from(schema_1.warehouses).where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Warehouse not found");
    const [stockRow] = await db
        .select({ id: schema_1.productStock.id })
        .from(schema_1.productStock)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productStock.warehouse_id, id), (0, drizzle_orm_1.gt)(schema_1.productStock.quantity, "0.000")))
        .limit(1);
    if (stockRow)
        throw new Errors_1.ConflictError("Cannot delete warehouse with stock greater than 0");
    const [tr] = await db
        .select({ id: schema_1.transfers.id })
        .from(schema_1.transfers)
        .where((0, drizzle_orm_1.or)((0, drizzle_orm_1.eq)(schema_1.transfers.from_warehouse_id, id), (0, drizzle_orm_1.eq)(schema_1.transfers.to_warehouse_id, id)))
        .limit(1);
    if (tr)
        throw new Errors_1.ConflictError("Cannot delete warehouse used in transfers");
    const [[purchaseRow], [wasteRow], [stockingRow]] = await Promise.all([
        db.select({ id: schema_1.purchases.id }).from(schema_1.purchases).where((0, drizzle_orm_1.eq)(schema_1.purchases.warehouse_id, id)).limit(1),
        db.select({ id: schema_1.wastedProducts.id }).from(schema_1.wastedProducts).where((0, drizzle_orm_1.eq)(schema_1.wastedProducts.warehouse_id, id)).limit(1),
        db.select({ id: schema_1.stockings.id }).from(schema_1.stockings).where((0, drizzle_orm_1.eq)(schema_1.stockings.warehouse_id, id)).limit(1),
    ]);
    if (purchaseRow || wasteRow || stockingRow) {
        throw new Errors_1.ConflictError("Cannot delete warehouse referenced by purchases, waste, or stocking records");
    }
    await db.delete(schema_1.warehouses).where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, id));
    return (0, response_1.SuccessResponse)(res, { deleted: true }, 200);
}
