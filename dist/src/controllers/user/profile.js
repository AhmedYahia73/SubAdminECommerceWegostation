"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCustomerProfile = getCustomerProfile;
exports.updateCustomerProfile = updateCustomerProfile;
const drizzle_orm_1 = require("drizzle-orm");
const bcrypt_1 = __importDefault(require("bcrypt"));
const promises_1 = __importDefault(require("fs/promises"));
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const imageService_1 = require("../../services/imageService");
const customerProfileSelect = {
    id: schema_1.customers.id,
    name: schema_1.customers.name,
    phone: schema_1.customers.phone,
    email: schema_1.customers.email,
    order_num: schema_1.customers.order_num,
    order_sum: schema_1.customers.order_sum,
    image: schema_1.customers.image,
    createdAt: schema_1.customers.createdAt,
    updatedAt: schema_1.customers.updatedAt,
};
// 1. Get Authenticated Customer Profile
async function getCustomerProfile(req, res) {
    const db = req.db;
    const customerId = req.user.id;
    const [customer] = await db
        .select(customerProfileSelect)
        .from(schema_1.customers)
        .where((0, drizzle_orm_1.eq)(schema_1.customers.id, customerId))
        .limit(1);
    if (!customer) {
        throw new Errors_1.NotFound("Customer not found");
    }
    return (0, response_1.SuccessResponse)(res, { customer }, 200);
}
// 2. Update Authenticated Customer Profile
async function updateCustomerProfile(req, res) {
    const db = req.db;
    const customerId = req.user.id;
    try {
        const { name, phone, email, password, image } = req.body;
        const [existing] = await db
            .select()
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.eq)(schema_1.customers.id, customerId))
            .limit(1);
        if (!existing) {
            throw new Errors_1.NotFound("Customer not found");
        }
        const trimmedEmail = email?.trim();
        const trimmedPhone = phone?.trim();
        const trimmedName = name?.trim();
        if (trimmedEmail && trimmedEmail !== existing.email) {
            const [emailTaken] = await db
                .select({ id: schema_1.customers.id })
                .from(schema_1.customers)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.customers.email, trimmedEmail), (0, drizzle_orm_1.ne)(schema_1.customers.id, customerId)))
                .limit(1);
            if (emailTaken) {
                throw new Errors_1.ConflictError("Email already exists");
            }
        }
        if (trimmedPhone && trimmedPhone !== existing.phone) {
            const [phoneTaken] = await db
                .select({ id: schema_1.customers.id })
                .from(schema_1.customers)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.customers.phone, trimmedPhone), (0, drizzle_orm_1.ne)(schema_1.customers.id, customerId)))
                .limit(1);
            if (phoneTaken) {
                throw new Errors_1.ConflictError("Phone already exists");
            }
        }
        const updateData = {};
        if (trimmedName !== undefined)
            updateData.name = trimmedName;
        if (trimmedPhone !== undefined)
            updateData.phone = trimmedPhone;
        if (trimmedEmail !== undefined)
            updateData.email = trimmedEmail;
        if (password !== undefined && password !== "") {
            updateData.password = await bcrypt_1.default.hash(password, 10);
        }
        // Delete old image from server first, then upload new or clear image if null/empty
        if (image !== undefined && image !== existing.image) {
            if (existing.image) {
                await (0, imageService_1.deleteImage)(existing.image);
            }
            if (image) {
                updateData.image = await (0, imageService_1.uploadImage)(req, image, "uploads");
            }
            else {
                updateData.image = null;
            }
        }
        if (Object.keys(updateData).length > 0) {
            await db.update(schema_1.customers).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.customers.id, customerId));
        }
        const [updatedCustomer] = await db
            .select(customerProfileSelect)
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.eq)(schema_1.customers.id, customerId))
            .limit(1);
        return (0, response_1.SuccessResponse)(res, {
            message: "Profile updated successfully",
            customer: updatedCustomer,
        }, 200);
    }
    catch (error) {
        if (req.file?.path) {
            await promises_1.default.unlink(req.file.path).catch(() => undefined);
        }
        throw error;
    }
}
