"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getProductBranchPrices = getProductBranchPrices;
exports.upsertProductBranchPrice = upsertProductBranchPrice;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
const variantService_1 = require("../../services/pos/variantService");
async function getProductBranchPrices(req, res) {
    const db = req.db;
    const productId = req.params.id;
    const [prod] = await db.select().from(schema_1.products).where((0, drizzle_orm_1.eq)(schema_1.products.id, productId)).limit(1);
    if (!prod)
        throw new Errors_1.NotFound("Product not found");
    const overrides = await db
        .select()
        .from(schema_1.productBranchPrices)
        .where((0, drizzle_orm_1.eq)(schema_1.productBranchPrices.product_id, productId));
    if (overrides.length === 0)
        return (0, response_1.SuccessResponse)(res, [], 200);
    const branchIds = overrides.map((o) => o.branch_id);
    const [branchRows, valueOverrides, { byVariantId }] = await Promise.all([
        db.select({ id: schema_1.branches.id, name: schema_1.branches.name }).from(schema_1.branches).where((0, drizzle_orm_1.inArray)(schema_1.branches.id, branchIds)),
        db
            .select()
            .from(schema_1.productBranchPriceValues)
            .where((0, drizzle_orm_1.inArray)(schema_1.productBranchPriceValues.product_branch_price_id, overrides.map((o) => o.id))),
        (0, variantService_1.resolveVariantsByProductIds)(db, [productId]),
    ]);
    const branchMap = new Map(branchRows.map((b) => [b.id, b.name]));
    const items = overrides.map((o) => ({
        branchId: o.branch_id,
        branchName: branchMap.get(o.branch_id) ?? null,
        mainPrice: (0, helpers_1.toNum)(prod.price, 0),
        price: (0, helpers_1.toNum)(o.price, 0),
        active: Boolean(o.active),
        values: valueOverrides
            .filter((vo) => vo.product_branch_price_id === o.id)
            .map((vo) => ({
            productValueId: vo.product_value_id,
            price: (0, helpers_1.toNum)(vo.price, 0),
            attributes: byVariantId.get(vo.product_value_id)?.attributes ?? [],
        })),
    }));
    return (0, response_1.SuccessResponse)(res, items, 200);
}
async function upsertProductBranchPrice(req, res) {
    const db = req.db;
    const productId = req.params.id;
    const { branchId, price, active, values: valOverrides = [] } = req.body;
    const [prod] = await db.select().from(schema_1.products).where((0, drizzle_orm_1.eq)(schema_1.products.id, productId)).limit(1);
    if (!prod)
        throw new Errors_1.NotFound("Product not found");
    const [branch] = await db.select().from(schema_1.branches).where((0, drizzle_orm_1.eq)(schema_1.branches.id, branchId)).limit(1);
    if (!branch)
        throw new Errors_1.BadRequest("Branch not found");
    if (valOverrides.length > 0) {
        const pvRows = await db
            .select({ id: schema_1.productValues.id })
            .from(schema_1.productValues)
            .where((0, drizzle_orm_1.eq)(schema_1.productValues.product_id, productId));
        const allowed = new Set(pvRows.map((r) => r.id));
        for (const v of valOverrides) {
            if (!allowed.has(v.productValueId)) {
                throw new Errors_1.BadRequest(`Unknown productValueId: ${v.productValueId}`);
            }
        }
    }
    const [existing] = await db
        .select()
        .from(schema_1.productBranchPrices)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productBranchPrices.product_id, productId), (0, drizzle_orm_1.eq)(schema_1.productBranchPrices.branch_id, branchId)))
        .limit(1);
    let recordId;
    if (existing) {
        recordId = existing.id;
        await db
            .update(schema_1.productBranchPrices)
            .set({ price: (0, helpers_1.toDecimalStr)(price, 2), active: Boolean(active) })
            .where((0, drizzle_orm_1.eq)(schema_1.productBranchPrices.id, recordId));
        await db
            .delete(schema_1.productBranchPriceValues)
            .where((0, drizzle_orm_1.eq)(schema_1.productBranchPriceValues.product_branch_price_id, recordId));
    }
    else {
        recordId = (0, crypto_1.randomUUID)();
        await db.insert(schema_1.productBranchPrices).values({
            id: recordId,
            product_id: productId,
            branch_id: branchId,
            price: (0, helpers_1.toDecimalStr)(price, 2),
            active: Boolean(active),
        });
    }
    if (valOverrides.length > 0) {
        await db.insert(schema_1.productBranchPriceValues).values(valOverrides.map((v) => ({
            id: (0, crypto_1.randomUUID)(),
            product_branch_price_id: recordId,
            product_value_id: v.productValueId,
            price: (0, helpers_1.toDecimalStr)(v.price, 2),
        })));
    }
    return getProductBranchPrices(req, res);
}
