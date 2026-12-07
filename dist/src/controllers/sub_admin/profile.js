"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAdminProfile = getAdminProfile;
exports.updateAdminProfile = updateAdminProfile;
const drizzle_orm_1 = require("drizzle-orm");
const bcrypt_1 = __importDefault(require("bcrypt"));
const schema_1 = require("../../models/schema");
const centralDb_1 = require("../../models/centralDb");
const users_1 = require("../../models/central/users");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const adminProfileSelect = {
    id: schema_1.admins.id,
    name: schema_1.admins.name,
    email: schema_1.admins.email,
    phone: schema_1.admins.phone,
    role_id: schema_1.admins.role_id,
    role_name: schema_1.roles.name,
    status: schema_1.admins.status,
    createdAt: schema_1.admins.createdAt,
    updatedAt: schema_1.admins.updatedAt,
};
// 1. Get Authenticated Sub-Admin Profile
async function getAdminProfile(req, res) {
    const db = req.db;
    const adminId = req.user.id;
    if (req.tenant && req.tenant.id === adminId) {
        return (0, response_1.SuccessResponse)(res, {
            admin: {
                id: req.tenant.id,
                name: req.tenant.name,
                email: req.tenant.email,
                phone: req.tenant.phone,
                role_id: null,
                role_name: null,
                status: true,
                createdAt: req.tenant.createdAt,
                updatedAt: req.tenant.updatedAt,
            },
        }, 200);
    }
    const [admin] = await db
        .select(adminProfileSelect)
        .from(schema_1.admins)
        .leftJoin(schema_1.roles, (0, drizzle_orm_1.eq)(schema_1.admins.role_id, schema_1.roles.id))
        .where((0, drizzle_orm_1.eq)(schema_1.admins.id, adminId))
        .limit(1);
    if (!admin) {
        throw new Errors_1.NotFound("Admin not found");
    }
    return (0, response_1.SuccessResponse)(res, { admin }, 200);
}
// 2. Update Authenticated Sub-Admin Profile
async function updateAdminProfile(req, res) {
    const db = req.db;
    const adminId = req.user.id;
    const { name, email, phone, password } = req.body;
    if (req.tenant && req.tenant.id === adminId) {
        const trimmedName = name?.trim();
        const trimmedEmail = email?.trim();
        const trimmedPhone = phone?.trim();
        if (trimmedEmail && trimmedEmail !== req.tenant.email) {
            const [emailTaken] = await centralDb_1.centralDb
                .select({ id: users_1.users.id })
                .from(users_1.users)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(users_1.users.email, trimmedEmail), (0, drizzle_orm_1.ne)(users_1.users.id, adminId)))
                .limit(1);
            if (emailTaken) {
                throw new Errors_1.ConflictError("Email already in use by another user");
            }
        }
        if (trimmedPhone && trimmedPhone !== req.tenant.phone) {
            const [phoneTaken] = await centralDb_1.centralDb
                .select({ id: users_1.users.id })
                .from(users_1.users)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(users_1.users.phone, trimmedPhone), (0, drizzle_orm_1.ne)(users_1.users.id, adminId)))
                .limit(1);
            if (phoneTaken) {
                throw new Errors_1.ConflictError("Phone number already in use by another user");
            }
        }
        const updateData = {};
        if (trimmedName !== undefined)
            updateData.name = trimmedName;
        if (trimmedEmail !== undefined)
            updateData.email = trimmedEmail;
        if (trimmedPhone !== undefined)
            updateData.phone = trimmedPhone;
        if (password !== undefined && password !== "") {
            updateData.password = await bcrypt_1.default.hash(password, 10);
        }
        if (Object.keys(updateData).length > 0) {
            await centralDb_1.centralDb.update(users_1.users).set(updateData).where((0, drizzle_orm_1.eq)(users_1.users.id, adminId));
        }
        const [updatedUser] = await centralDb_1.centralDb
            .select({
            id: users_1.users.id,
            name: users_1.users.name,
            email: users_1.users.email,
            phone: users_1.users.phone,
            createdAt: users_1.users.createdAt,
            updatedAt: users_1.users.updatedAt,
        })
            .from(users_1.users)
            .where((0, drizzle_orm_1.eq)(users_1.users.id, adminId))
            .limit(1);
        return (0, response_1.SuccessResponse)(res, {
            message: "Profile updated successfully",
            admin: updatedUser
                ? {
                    ...updatedUser,
                    role_id: null,
                    role_name: null,
                    status: true,
                }
                : null,
        }, 200);
    }
    const [existing] = await db
        .select()
        .from(schema_1.admins)
        .where((0, drizzle_orm_1.eq)(schema_1.admins.id, adminId))
        .limit(1);
    if (!existing) {
        throw new Errors_1.NotFound("Admin not found");
    }
    const trimmedName = name?.trim();
    const trimmedEmail = email?.trim();
    const trimmedPhone = phone?.trim();
    if (trimmedEmail && trimmedEmail !== existing.email) {
        const [emailTaken] = await db
            .select({ id: schema_1.admins.id })
            .from(schema_1.admins)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.admins.email, trimmedEmail), (0, drizzle_orm_1.ne)(schema_1.admins.id, adminId)))
            .limit(1);
        if (emailTaken) {
            throw new Errors_1.ConflictError("Email already in use by another admin");
        }
    }
    if (trimmedPhone && trimmedPhone !== existing.phone) {
        const [phoneTaken] = await db
            .select({ id: schema_1.admins.id })
            .from(schema_1.admins)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.admins.phone, trimmedPhone), (0, drizzle_orm_1.ne)(schema_1.admins.id, adminId)))
            .limit(1);
        if (phoneTaken) {
            throw new Errors_1.ConflictError("Phone number already in use by another admin");
        }
    }
    const updateData = {};
    if (trimmedName !== undefined)
        updateData.name = trimmedName;
    if (trimmedEmail !== undefined)
        updateData.email = trimmedEmail;
    if (trimmedPhone !== undefined)
        updateData.phone = trimmedPhone;
    if (password !== undefined && password !== "") {
        updateData.password = await bcrypt_1.default.hash(password, 10);
    }
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.admins).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.admins.id, adminId));
    }
    const [updatedAdmin] = await db
        .select(adminProfileSelect)
        .from(schema_1.admins)
        .leftJoin(schema_1.roles, (0, drizzle_orm_1.eq)(schema_1.admins.role_id, schema_1.roles.id))
        .where((0, drizzle_orm_1.eq)(schema_1.admins.id, adminId))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "Profile updated successfully",
        admin: updatedAdmin,
    }, 200);
}
