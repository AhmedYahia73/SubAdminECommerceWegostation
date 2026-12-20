"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.customerAuth = void 0;
const drizzle_orm_1 = require("drizzle-orm");
const Errors_1 = require("../Errors");
const auth_1 = require("../utils/auth");
const schema_1 = require("../models/schema");
/**
 * Authentication middleware for storefront customers.
 * Verifies JWT Bearer token (or cookie token) and ensures the customer exists in the tenant's `customer` table.
 */
const customerAuth = async (req, _res, next) => {
    try {
        const authHeader = req.headers.authorization;
        let token;
        if (authHeader && authHeader.startsWith("Bearer ")) {
            token = authHeader.split(" ")[1];
        }
        else if (req.cookies?.token) {
            token = req.cookies.token;
        }
        if (!token) {
            throw new Errors_1.UnauthorizedError("Authentication token is required");
        }
        const decoded = (0, auth_1.verifyToken)(token);
        if (!req.db) {
            throw new Errors_1.UnauthorizedError("Tenant database connection not initialized");
        }
        const [customer] = await req.db
            .select({
            id: schema_1.customers.id,
            name: schema_1.customers.name,
            email: schema_1.customers.email,
            phone: schema_1.customers.phone,
        })
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.eq)(schema_1.customers.id, decoded.id))
            .limit(1);
        if (!customer) {
            throw new Errors_1.UnauthorizedError("Access denied: Customer account not found");
        }
        req.user = {
            id: customer.id,
            name: customer.name,
            email: customer.email ?? undefined,
            phone: customer.phone,
            role: "customer",
        };
        return next();
    }
    catch (error) {
        next(error);
    }
};
exports.customerAuth = customerAuth;
