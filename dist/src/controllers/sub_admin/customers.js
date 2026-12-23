"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCustomerLists = getCustomerLists;
exports.getAllCustomers = getAllCustomers;
exports.getCustomersSelection = getCustomersSelection;
exports.getCustomerById = getCustomerById;
exports.createCustomer = createCustomer;
exports.updateCustomer = updateCustomer;
exports.deleteCustomer = deleteCustomer;
exports.bulkDeleteCustomers = bulkDeleteCustomers;
const schema_1 = require("../../models/schema");
const drizzle_orm_1 = require("drizzle-orm");
const bcrypt_1 = __importDefault(require("bcrypt"));
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const imageService_1 = require("../../services/imageService");
const pagination_1 = require("../../utils/pagination");
const search_1 = require("../../utils/search");
const localization_1 = require("../../utils/localization");
async function getCustomerLists(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const [citiesRaw, groupsRaw] = await Promise.all([
        db.select({ id: schema_1.cities.id, name: schema_1.cities.name }).from(schema_1.cities).where((0, drizzle_orm_1.eq)(schema_1.cities.status, true)),
        db.select({ id: schema_1.customerGroups.id, name: schema_1.customerGroups.name }).from(schema_1.customerGroups).where((0, drizzle_orm_1.eq)(schema_1.customerGroups.status, "active")),
    ]);
    const citiesList = citiesRaw.map((c) => ({
        id: c.id,
        name: (0, localization_1.getLocalizedText)(c.name, lang),
    }));
    return (0, response_1.SuccessResponse)(res, { cities: citiesList, customer_groups: groupsRaw }, 200);
}
async function getAllCustomers(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const search = (0, search_1.extractSearchTerm)(req);
    const whereCondition = (0, search_1.buildTextSearchCondition)([schema_1.customers.name, schema_1.customers.phone, schema_1.customers.whats_app, schema_1.customers.email], search);
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.customers)
        .where(whereCondition);
    const total = Number(countResult?.total || 0);
    const rawList = await db
        .select({
        id: schema_1.customers.id,
        name: schema_1.customers.name,
        phone: schema_1.customers.phone,
        whats_app: schema_1.customers.whats_app,
        email: schema_1.customers.email,
        address: schema_1.customers.address,
        city_id: schema_1.customers.city_id,
        city_name_raw: schema_1.cities.name,
        note: schema_1.customers.note,
        groupId: schema_1.customers.group_id,
        order_num: schema_1.customers.order_num,
        order_sum: schema_1.customers.order_sum,
        allowDue: schema_1.customers.allow_due,
        allowInstallment: schema_1.customers.allow_installment,
        image: schema_1.customers.image,
        createdAt: schema_1.customers.createdAt,
        updatedAt: schema_1.customers.updatedAt,
    })
        .from(schema_1.customers)
        .leftJoin(schema_1.cities, (0, drizzle_orm_1.eq)(schema_1.customers.city_id, schema_1.cities.id))
        .where(whereCondition)
        .limit(limit)
        .offset(offset);
    const list = rawList.map(({ city_name_raw, ...item }) => ({
        ...item,
        city: item.city_id
            ? { id: item.city_id, name: city_name_raw ? (0, localization_1.getLocalizedText)(city_name_raw, lang) : null }
            : null,
    }));
    return (0, response_1.SuccessResponse)(res, {
        customers: list,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
async function getCustomersSelection(req, res) {
    const db = req.db;
    const list = await db
        .select({
        id: schema_1.customers.id,
        name: schema_1.customers.name,
    })
        .from(schema_1.customers);
    return (0, response_1.SuccessResponse)(res, { customers: list }, 200);
}
async function getCustomerById(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const { id } = req.params;
    const row = await db
        .select({
        id: schema_1.customers.id,
        name: schema_1.customers.name,
        phone: schema_1.customers.phone,
        whats_app: schema_1.customers.whats_app,
        email: schema_1.customers.email,
        address: schema_1.customers.address,
        city_id: schema_1.customers.city_id,
        city_name_raw: schema_1.cities.name,
        note: schema_1.customers.note,
        groupId: schema_1.customers.group_id,
        order_num: schema_1.customers.order_num,
        order_sum: schema_1.customers.order_sum,
        allowDue: schema_1.customers.allow_due,
        allowInstallment: schema_1.customers.allow_installment,
        image: schema_1.customers.image,
        createdAt: schema_1.customers.createdAt,
        updatedAt: schema_1.customers.updatedAt,
    })
        .from(schema_1.customers)
        .leftJoin(schema_1.cities, (0, drizzle_orm_1.eq)(schema_1.customers.city_id, schema_1.cities.id))
        .where((0, drizzle_orm_1.eq)(schema_1.customers.id, id))
        .limit(1);
    if (!row[0])
        throw new Errors_1.NotFound("Customer not found");
    const { city_name_raw, ...customerData } = row[0];
    return (0, response_1.SuccessResponse)(res, {
        customer: {
            ...customerData,
            city: customerData.city_id
                ? { id: customerData.city_id, name: city_name_raw ? (0, localization_1.getLocalizedText)(city_name_raw, lang) : null }
                : null,
        },
    }, 200);
}
async function createCustomer(req, res) {
    const db = req.db;
    const { name, phone, whats_app, email, address, city_id, note, groupId, allowDue, allowInstallment, image, password, } = req.body;
    const order_num = req.body.order_num !== undefined ? Number(req.body.order_num) : undefined;
    const order_sum = req.body.order_sum !== undefined ? Number(req.body.order_sum) : undefined;
    if (email) {
        const existingEmail = await db.select({ id: schema_1.customers.id }).from(schema_1.customers).where((0, drizzle_orm_1.eq)(schema_1.customers.email, email)).limit(1);
        if (existingEmail[0])
            throw new Errors_1.ConflictError("Email already exists");
    }
    const existingPhone = await db.select({ id: schema_1.customers.id }).from(schema_1.customers).where((0, drizzle_orm_1.eq)(schema_1.customers.phone, phone)).limit(1);
    if (existingPhone[0])
        throw new Errors_1.ConflictError("Phone already exists");
    if (city_id) {
        const [cityExists] = await db.select({ id: schema_1.cities.id }).from(schema_1.cities).where((0, drizzle_orm_1.eq)(schema_1.cities.id, city_id)).limit(1);
        if (!cityExists)
            throw new Errors_1.NotFound("City not found");
    }
    if (groupId) {
        const [g] = await db.select({ id: schema_1.customerGroups.id }).from(schema_1.customerGroups).where((0, drizzle_orm_1.eq)(schema_1.customerGroups.id, groupId)).limit(1);
        if (!g)
            throw new Errors_1.BadRequest("Customer group not found");
    }
    let imageUrl = null;
    if (image) {
        imageUrl = await (0, imageService_1.uploadImage)(req, image, "uploads");
    }
    const hashedPassword = password ? await bcrypt_1.default.hash(password, 10) : null;
    await db.insert(schema_1.customers).values({
        name,
        phone,
        whats_app: typeof whats_app === "string" && whats_app.trim() ? whats_app.trim() : null,
        email: email ?? null,
        address: address ?? null,
        city_id: city_id ?? null,
        note: note ?? null,
        group_id: groupId ?? null,
        order_num: order_num ?? 0,
        order_sum: order_sum ?? 0,
        allow_due: Boolean(allowDue ?? false),
        allow_installment: Boolean(allowInstallment ?? false),
        image: imageUrl,
        password: hashedPassword,
    });
    return (0, response_1.SuccessResponse)(res, { message: "Customer created successfully" }, 201);
}
async function updateCustomer(req, res) {
    const db = req.db;
    const { id } = req.params;
    const { name, phone, whats_app, email, address, city_id, note, groupId, allowDue, allowInstallment, image, password, } = req.body;
    const order_num = req.body.order_num !== undefined ? Number(req.body.order_num) : undefined;
    const order_sum = req.body.order_sum !== undefined ? Number(req.body.order_sum) : undefined;
    const existing = await db.select().from(schema_1.customers).where((0, drizzle_orm_1.eq)(schema_1.customers.id, id)).limit(1);
    if (!existing[0])
        throw new Errors_1.NotFound("Customer not found");
    if (email && email !== existing[0].email) {
        const emailTaken = await db.select({ id: schema_1.customers.id }).from(schema_1.customers).where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.customers.email, email), (0, drizzle_orm_1.ne)(schema_1.customers.id, id))).limit(1);
        if (emailTaken[0])
            throw new Errors_1.ConflictError("Email already exists");
    }
    if (phone && phone !== existing[0].phone) {
        const phoneTaken = await db.select({ id: schema_1.customers.id }).from(schema_1.customers).where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.customers.phone, phone), (0, drizzle_orm_1.ne)(schema_1.customers.id, id))).limit(1);
        if (phoneTaken[0])
            throw new Errors_1.ConflictError("Phone already exists");
    }
    if (city_id !== undefined && city_id !== null) {
        const [cityExists] = await db.select({ id: schema_1.cities.id }).from(schema_1.cities).where((0, drizzle_orm_1.eq)(schema_1.cities.id, city_id)).limit(1);
        if (!cityExists)
            throw new Errors_1.NotFound("City not found");
    }
    if (groupId) {
        const [g] = await db.select({ id: schema_1.customerGroups.id }).from(schema_1.customerGroups).where((0, drizzle_orm_1.eq)(schema_1.customerGroups.id, groupId)).limit(1);
        if (!g)
            throw new Errors_1.BadRequest("Customer group not found");
    }
    const updateData = {};
    if (name !== undefined)
        updateData.name = name;
    if (phone !== undefined)
        updateData.phone = phone;
    if (whats_app !== undefined) {
        updateData.whats_app = typeof whats_app === "string" && whats_app.trim() ? whats_app.trim() : null;
    }
    if (email !== undefined)
        updateData.email = email;
    if (address !== undefined)
        updateData.address = address;
    if (city_id !== undefined)
        updateData.city_id = city_id;
    if (note !== undefined)
        updateData.note = note;
    if (groupId !== undefined)
        updateData.group_id = groupId;
    if (order_num !== undefined)
        updateData.order_num = order_num;
    if (order_sum !== undefined)
        updateData.order_sum = order_sum;
    if (allowDue !== undefined)
        updateData.allow_due = Boolean(allowDue);
    if (allowInstallment !== undefined)
        updateData.allow_installment = Boolean(allowInstallment);
    if (password !== undefined) {
        updateData.password = password ? await bcrypt_1.default.hash(password, 10) : null;
    }
    if (image !== undefined && image !== existing[0].image) {
        if (image) {
            updateData.image = await (0, imageService_1.updateImage)(req, image, "uploads", existing[0].image);
        }
        else {
            await (0, imageService_1.deleteImage)(existing[0].image);
            updateData.image = null;
        }
    }
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.customers).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.customers.id, id));
    }
    return (0, response_1.SuccessResponse)(res, { message: "Customer updated successfully" }, 200);
}
async function deleteCustomer(req, res) {
    const db = req.db;
    const { id } = req.params;
    const existing = await db.select().from(schema_1.customers).where((0, drizzle_orm_1.eq)(schema_1.customers.id, id)).limit(1);
    if (!existing[0])
        throw new Errors_1.NotFound("Customer not found");
    if (existing[0].image) {
        await (0, imageService_1.deleteImage)(existing[0].image);
    }
    await db.delete(schema_1.customers).where((0, drizzle_orm_1.eq)(schema_1.customers.id, id));
    return (0, response_1.SuccessResponse)(res, { message: "Customer deleted successfully" }, 200);
}
async function bulkDeleteCustomers(req, res) {
    const db = req.db;
    const { ids } = req.body;
    const existing = await db.select().from(schema_1.customers).where((0, drizzle_orm_1.inArray)(schema_1.customers.id, ids));
    if (existing.length === 0) {
        return (0, response_1.SuccessResponse)(res, { message: "No matching customers found", deletedCount: 0 }, 200);
    }
    for (const item of existing) {
        if (item.image) {
            await (0, imageService_1.deleteImage)(item.image);
        }
    }
    await db.delete(schema_1.customers).where((0, drizzle_orm_1.inArray)(schema_1.customers.id, ids));
    return (0, response_1.SuccessResponse)(res, {
        message: `${existing.length} customer(s) deleted successfully`,
        deletedCount: existing.length,
    }, 200);
}
