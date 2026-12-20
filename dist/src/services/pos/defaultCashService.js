"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureAndGetDefaultCashAccount = ensureAndGetDefaultCashAccount;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
/**
 * Finds the tenant's protected default Cash account (`is_default = true`),
 * creating it on the fly if somehow missing.
 */
async function ensureAndGetDefaultCashAccount(db) {
    const [found] = await db
        .select()
        .from(schema_1.financialAccounts)
        .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.is_default, true))
        .limit(1);
    if (found)
        return found;
    await db.insert(schema_1.financialAccounts).values({
        name: "Cash",
        name_ar: "نقدي",
        start_cash: "0.00",
        balance: "0.00",
        icon: null,
        is_default: true,
        status: "active",
    });
    const [created] = await db
        .select()
        .from(schema_1.financialAccounts)
        .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.is_default, true))
        .limit(1);
    return created;
}
