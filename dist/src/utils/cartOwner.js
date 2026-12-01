"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractUniqueKey = extractUniqueKey;
exports.resolveCartOwner = resolveCartOwner;
exports.findCartByOwner = findCartByOwner;
exports.assertCartOwnership = assertCartOwnership;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../models/schema");
const Errors_1 = require("../Errors");
function extractUniqueKey(req) {
    const fromQuery = typeof req.query?.unique_key === "string" ? req.query.unique_key.trim() : "";
    if (fromQuery)
        return fromQuery;
    const fromBody = req.body && typeof req.body.unique_key === "string" ? req.body.unique_key.trim() : "";
    if (fromBody)
        return fromBody;
    const fromHeader = typeof req.headers["x-unique-key"] === "string" ? req.headers["x-unique-key"].trim() : "";
    if (fromHeader)
        return fromHeader;
    return "";
}
/**
 * Resolves cart/checkout ownership:
 * - Authenticated request -> customer_id = req.user.id (verified in customers table)
 * - Unauthenticated request -> unique_key is required
 */
async function resolveCartOwner(req) {
    const db = req.db;
    if (req.user?.id) {
        const [customer] = await db
            .select({
            id: schema_1.customers.id,
            name: schema_1.customers.name,
            phone: schema_1.customers.phone,
        })
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.eq)(schema_1.customers.id, req.user.id))
            .limit(1);
        if (!customer) {
            throw new Errors_1.NotFound("Customer not found");
        }
        return {
            isAuthenticated: true,
            customerId: customer.id,
            uniqueKey: null,
        };
    }
    const uniqueKey = extractUniqueKey(req);
    if (!uniqueKey) {
        throw new Errors_1.BadRequest("unique_key is required when not authenticated");
    }
    return {
        isAuthenticated: false,
        customerId: null,
        uniqueKey,
    };
}
async function findCartByOwner(db, owner) {
    const condition = owner.isAuthenticated
        ? (0, drizzle_orm_1.eq)(schema_1.orderCart.customer_id, owner.customerId)
        : (0, drizzle_orm_1.eq)(schema_1.orderCart.unique_key, owner.uniqueKey);
    const [cart] = await db.select().from(schema_1.orderCart).where(condition).limit(1);
    return cart || null;
}
function assertCartOwnership(cart, owner) {
    if (owner.isAuthenticated) {
        if (cart.customer_id !== owner.customerId) {
            throw new Errors_1.ForbiddenError("You do not have permission to modify this cart");
        }
    }
    else if (cart.unique_key !== owner.uniqueKey) {
        throw new Errors_1.ForbiddenError("Invalid unique_key for this cart");
    }
}
