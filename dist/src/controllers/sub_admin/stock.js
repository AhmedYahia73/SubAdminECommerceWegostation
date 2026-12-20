"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getWarehouseStock = getWarehouseStock;
exports.getBranchStock = getBranchStock;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const costService_1 = require("../../services/pos/costService");
const helpers_1 = require("../../services/pos/helpers");
const variantService_1 = require("../../services/pos/variantService");
async function listLocationStock(req, locationType) {
    const db = req.db;
    const locationId = req.params.id;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    if (locationType === "warehouse") {
        const [wh] = await db.select().from(schema_1.warehouses).where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, locationId)).limit(1);
        if (!wh)
            throw new Errors_1.NotFound("Warehouse not found");
    }
    else {
        const [br] = await db.select().from(schema_1.branches).where((0, drizzle_orm_1.eq)(schema_1.branches.id, locationId)).limit(1);
        if (!br)
            throw new Errors_1.NotFound("Branch not found");
    }
    const stockRows = await db
        .select()
        .from(schema_1.productStock)
        .where(locationType === "warehouse"
        ? (0, drizzle_orm_1.eq)(schema_1.productStock.warehouse_id, locationId)
        : (0, drizzle_orm_1.eq)(schema_1.productStock.branch_id, locationId));
    const productIds = Array.from(new Set(stockRows.map((s) => s.product_id)));
    if (productIds.length === 0) {
        return { items: [], page, limit, total: 0 };
    }
    const prodFilter = search
        ? (0, drizzle_orm_1.and)((0, drizzle_orm_1.inArray)(schema_1.products.id, productIds), (0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.products.code, `%${search}%`), (0, drizzle_orm_1.like)(schema_1.products.scan_code, `%${search}%`), (0, drizzle_orm_1.like)(schema_1.products.name, `%${search}%`)))
        : (0, drizzle_orm_1.inArray)(schema_1.products.id, productIds);
    const matchedProducts = await db.select().from(schema_1.products).where(prodFilter);
    const total = matchedProducts.length;
    const pagedProducts = matchedProducts.slice(offset, offset + limit);
    const pagedIds = pagedProducts.map((p) => p.id);
    const [{ byProductId }, serialRows] = await Promise.all([
        (0, variantService_1.resolveVariantsByProductIds)(db, pagedIds),
        pagedIds.length > 0
            ? db
                .select()
                .from(schema_1.productSerials)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.inArray)(schema_1.productSerials.product_id, pagedIds), (0, drizzle_orm_1.eq)(schema_1.productSerials.status, "in_stock"), locationType === "warehouse"
                ? (0, drizzle_orm_1.eq)(schema_1.productSerials.warehouse_id, locationId)
                : (0, drizzle_orm_1.eq)(schema_1.productSerials.branch_id, locationId)))
            : Promise.resolve([]),
    ]);
    const items = await Promise.all(pagedProducts.map(async (p) => {
        const variants = byProductId.get(p.id) ?? [];
        const rowsForProd = stockRows.filter((s) => s.product_id === p.id);
        const { name } = (0, helpers_1.extractLocalizedName)(p.name);
        if (variants.length === 0) {
            const sr = rowsForProd.find((r) => !r.product_value_id);
            const avg = await (0, costService_1.calculateAverageCost)(db, {
                locationType,
                locationId,
                productId: p.id,
                productValueId: null,
            });
            const serials = serialRows
                .filter((s) => s.product_id === p.id && !s.product_value_id)
                .map((s) => s.serial);
            const base = {
                productId: p.id,
                name,
                code: p.code ?? null,
                scanCode: p.scan_code ?? null,
                hasSerial: Boolean(p.has_serial),
                stock: sr ? (0, helpers_1.toNum)(sr.quantity, 0) : 0,
                averageCost: avg,
                lastCost: sr?.last_cost != null ? (0, helpers_1.toNum)(sr.last_cost) : null,
                serials,
                productValues: [],
            };
            if (locationType === "branch") {
                base.showedStock = sr?.showed_stock != null ? (0, helpers_1.toNum)(sr.showed_stock) : 0;
                base.hideStock = sr?.hide_stock != null ? (0, helpers_1.toNum)(sr.hide_stock) : 0;
            }
            return base;
        }
        const pvItems = await Promise.all(variants.map(async (v) => {
            const sr = rowsForProd.find((r) => r.product_value_id === v.productValueId);
            const avg = await (0, costService_1.calculateAverageCost)(db, {
                locationType,
                locationId,
                productId: p.id,
                productValueId: v.productValueId,
            });
            const serials = serialRows
                .filter((s) => s.product_id === p.id && s.product_value_id === v.productValueId)
                .map((s) => s.serial);
            const item = {
                productValueId: v.productValueId,
                sku: v.sku,
                price: v.price,
                stock: sr ? (0, helpers_1.toNum)(sr.quantity, 0) : 0,
                averageCost: avg,
                lastCost: sr?.last_cost != null ? (0, helpers_1.toNum)(sr.last_cost) : null,
                serials,
                attributes: v.attributes,
            };
            if (locationType === "branch") {
                item.showedStock = sr?.showed_stock != null ? (0, helpers_1.toNum)(sr.showed_stock) : 0;
                item.hideStock = sr?.hide_stock != null ? (0, helpers_1.toNum)(sr.hide_stock) : 0;
            }
            return item;
        }));
        const totalStock = (0, helpers_1.round3)(pvItems.reduce((sum, v) => sum + v.stock, 0));
        const weightedAvgNum = pvItems.reduce((sum, v) => sum + (v.averageCost !== null ? v.stock * v.averageCost : 0), 0);
        const weightedAvgDen = pvItems.reduce((sum, v) => sum + (v.averageCost !== null ? v.stock : 0), 0);
        const weightedLastNum = pvItems.reduce((sum, v) => sum + (v.lastCost !== null ? v.stock * v.lastCost : 0), 0);
        const weightedLastDen = pvItems.reduce((sum, v) => sum + (v.lastCost !== null ? v.stock : 0), 0);
        const base = {
            productId: p.id,
            name,
            code: p.code ?? null,
            scanCode: p.scan_code ?? null,
            hasSerial: Boolean(p.has_serial),
            stock: totalStock,
            averageCost: weightedAvgDen > 0 ? (0, helpers_1.round2)(weightedAvgNum / weightedAvgDen) : null,
            lastCost: weightedLastDen > 0 ? (0, helpers_1.round2)(weightedLastNum / weightedLastDen) : null,
            serials: [],
            productValues: pvItems,
        };
        if (locationType === "branch") {
            base.showedStock = (0, helpers_1.round3)(pvItems.reduce((sum, v) => sum + v.showedStock, 0));
            base.hideStock = (0, helpers_1.round3)(pvItems.reduce((sum, v) => sum + v.hideStock, 0));
        }
        return base;
    }));
    return { items, page, limit, total };
}
async function getWarehouseStock(req, res) {
    return (0, response_1.SuccessResponse)(res, await listLocationStock(req, "warehouse"), 200);
}
async function getBranchStock(req, res) {
    return (0, response_1.SuccessResponse)(res, await listLocationStock(req, "branch"), 200);
}
