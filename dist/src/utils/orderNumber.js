"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateUniqueOrderNumber = generateUniqueOrderNumber;
const crypto_1 = __importDefault(require("crypto"));
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../models/schema");
/**
 * Generates a cryptographically random, non-incrementing, unique 12-digit order number.
 */
async function generateUniqueOrderNumber(db) {
    for (let attempt = 0; attempt < 10; attempt++) {
        const candidate = String(crypto_1.default.randomInt(100000000000, 1000000000000));
        const [existing] = await db
            .select({ id: schema_1.orders.id })
            .from(schema_1.orders)
            .where((0, drizzle_orm_1.eq)(schema_1.orders.order_number, candidate))
            .limit(1);
        if (!existing) {
            return candidate;
        }
    }
    // Numeric 12-digit fallback if collisions occur
    return String(crypto_1.default.randomInt(100000000000, 1000000000000));
}
