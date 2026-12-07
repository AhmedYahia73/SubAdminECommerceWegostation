"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.customerSignup = customerSignup;
exports.customerLogin = customerLogin;
const drizzle_orm_1 = require("drizzle-orm");
const bcrypt_1 = __importDefault(require("bcrypt"));
const crypto_1 = require("crypto");
const promises_1 = __importDefault(require("fs/promises"));
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const auth_1 = require("../../utils/auth");
const imageService_1 = require("../../services/imageService");
// 1. Customer Signup (returns JWT token usable for cart & checkout)
async function customerSignup(req, res) {
    const db = req.db;
    try {
        const { name, phone, whats_app, email, password, image } = req.body;
        const trimmedEmail = email.trim();
        const trimmedPhone = phone.trim();
        const trimmedWhatsApp = typeof whats_app === "string" && whats_app.trim() ? whats_app.trim() : null;
        const trimmedName = name.trim();
        const [existingEmail] = await db
            .select({ id: schema_1.customers.id })
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.eq)(schema_1.customers.email, trimmedEmail))
            .limit(1);
        if (existingEmail) {
            throw new Errors_1.ConflictError("Email already exists");
        }
        const [existingPhone] = await db
            .select({ id: schema_1.customers.id })
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.eq)(schema_1.customers.phone, trimmedPhone))
            .limit(1);
        if (existingPhone) {
            throw new Errors_1.ConflictError("Phone already exists");
        }
        let imageUrl = null;
        if (image) {
            imageUrl = await (0, imageService_1.uploadImage)(req, image, "uploads");
        }
        const hashedPassword = await bcrypt_1.default.hash(password, 10);
        const customerId = (0, crypto_1.randomUUID)();
        await db.insert(schema_1.customers).values({
            id: customerId,
            name: trimmedName,
            phone: trimmedPhone,
            whats_app: trimmedWhatsApp,
            email: trimmedEmail,
            image: imageUrl,
            password: hashedPassword,
        });
        const token = (0, auth_1.generateCustomerToken)({
            id: customerId,
            name: trimmedName,
            email: trimmedEmail,
            phone: trimmedPhone,
        });
        return (0, response_1.SuccessResponse)(res, {
            message: "Customer registered successfully",
            token,
            customer: {
                id: customerId,
                name: trimmedName,
                phone: trimmedPhone,
                whats_app: trimmedWhatsApp,
                email: trimmedEmail,
                image: imageUrl,
            },
        }, 201);
    }
    catch (error) {
        if (req.file?.path) {
            await promises_1.default.unlink(req.file.path).catch(() => undefined);
        }
        throw error;
    }
}
// 2. Customer Login using email & password (returns JWT token usable for cart & checkout)
async function customerLogin(req, res) {
    const db = req.db;
    const { email, password } = req.body;
    const trimmedEmail = email.trim();
    const [customer] = await db
        .select({
        id: schema_1.customers.id,
        name: schema_1.customers.name,
        phone: schema_1.customers.phone,
        email: schema_1.customers.email,
        image: schema_1.customers.image,
        password: schema_1.customers.password,
    })
        .from(schema_1.customers)
        .where((0, drizzle_orm_1.eq)(schema_1.customers.email, trimmedEmail))
        .limit(1);
    if (!customer) {
        throw new Errors_1.UnauthorizedError("Invalid email or password");
    }
    const isMatch = await bcrypt_1.default.compare(password, customer.password);
    if (!isMatch) {
        throw new Errors_1.UnauthorizedError("Invalid email or password");
    }
    const token = (0, auth_1.generateCustomerToken)({
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
    });
    return (0, response_1.SuccessResponse)(res, {
        message: "Customer login successful",
        token,
        customer: {
            id: customer.id,
            name: customer.name,
            phone: customer.phone,
            email: customer.email,
            image: customer.image,
        },
    }, 200);
}
