"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.selectPosCustomerGroups = selectPosCustomerGroups;
exports.getPosCustomerLists = getPosCustomerLists;
exports.createPosCustomer = createPosCustomer;
exports.listPosCustomers = listPosCustomers;
exports.getPosCustomerOrders = getPosCustomerOrders;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const helpers_1 = require("../../services/pos/helpers");
async function selectPosCustomerGroups(req, res) {
    const rows = await req.db
        .select({ id: schema_1.customerGroups.id, name: schema_1.customerGroups.name })
        .from(schema_1.customerGroups)
        .where((0, drizzle_orm_1.eq)(schema_1.customerGroups.status, "active"))
        .orderBy(schema_1.customerGroups.name);
    return (0, response_1.SuccessResponse)(res, rows, 200);
}
async function getPosCustomerLists(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const citiesRaw = await db
        .select({ id: schema_1.cities.id, name: schema_1.cities.name })
        .from(schema_1.cities)
        .where((0, drizzle_orm_1.eq)(schema_1.cities.status, true));
    return (0, response_1.SuccessResponse)(res, {
        cities: citiesRaw.map((c) => ({ id: c.id, name: (0, localization_1.getLocalizedText)(c.name, lang) })),
    }, 200);
}
async function createPosCustomer(req, res) {
    const db = req.db;
    const { name, phone, whats_app, email, address, city_id, groupId, note } = req.body;
    const [phoneTaken] = await db
        .select({ id: schema_1.customers.id })
        .from(schema_1.customers)
        .where((0, drizzle_orm_1.eq)(schema_1.customers.phone, phone.trim()))
        .limit(1);
    if (phoneTaken)
        throw new Errors_1.ConflictError("Phone already exists");
    if (email) {
        const [emailTaken] = await db
            .select({ id: schema_1.customers.id })
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.eq)(schema_1.customers.email, email.trim()))
            .limit(1);
        if (emailTaken)
            throw new Errors_1.ConflictError("Email already exists");
    }
    if (city_id) {
        const [cityExists] = await db
            .select({ id: schema_1.cities.id })
            .from(schema_1.cities)
            .where((0, drizzle_orm_1.eq)(schema_1.cities.id, city_id))
            .limit(1);
        if (!cityExists)
            throw new Errors_1.NotFound("City not found");
    }
    if (groupId) {
        const [groupExists] = await db
            .select({ id: schema_1.customerGroups.id })
            .from(schema_1.customerGroups)
            .where((0, drizzle_orm_1.eq)(schema_1.customerGroups.id, groupId))
            .limit(1);
        if (!groupExists)
            throw new Errors_1.BadRequest("Customer group not found");
    }
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.customers).values({
        id,
        name: name.trim(),
        phone: phone.trim(),
        whats_app: typeof whats_app === "string" && whats_app.trim() ? whats_app.trim() : null,
        email: email ? email.trim() : null,
        address: address ?? null,
        city_id: city_id ?? null,
        group_id: groupId ?? null,
        note: note ?? null,
        allow_due: false,
        allow_installment: false,
        password: null,
    });
    const [created] = await db.select().from(schema_1.customers).where((0, drizzle_orm_1.eq)(schema_1.customers.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, {
        id: created.id,
        name: created.name,
        phone: created.phone,
        whats_app: created.whats_app ?? null,
        email: created.email ?? null,
        address: created.address ?? null,
        city_id: created.city_id ?? null,
        groupId: created.group_id ?? null,
        note: created.note ?? null,
        allowDue: Boolean(created.allow_due),
        allowInstallment: Boolean(created.allow_installment),
    }, 201);
}
async function listPosCustomers(req, res) {
    const db = req.db;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const whereClause = search
        ? (0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.customers.name, `%${search}%`), (0, drizzle_orm_1.like)(schema_1.customers.phone, `%${search}%`), (0, drizzle_orm_1.like)(schema_1.customers.whats_app, `%${search}%`))
        : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.customers)
        .where(whereClause);
    const total = Number(countRow?.total || 0);
    const rows = await db
        .select()
        .from(schema_1.customers)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.customers.createdAt))
        .limit(limit)
        .offset(offset);
    return (0, response_1.SuccessResponse)(res, {
        items: rows.map((c) => ({
            id: c.id,
            name: c.name,
            phone: c.phone,
            whats_app: c.whats_app ?? null,
            email: c.email ?? null,
            address: c.address ?? null,
            city_id: c.city_id ?? null,
            groupId: c.group_id ?? null,
            allowDue: Boolean(c.allow_due),
            allowInstallment: Boolean(c.allow_installment),
            order_num: c.order_num,
            order_sum: c.order_sum,
        })),
        page,
        limit,
        total,
    }, 200);
}
async function getPosCustomerOrders(req, res) {
    const db = req.db;
    const { id } = req.params;
    const { page, limit, offset } = (0, helpers_1.getListPagination)(req);
    const [cust] = await db
        .select({ id: schema_1.customers.id })
        .from(schema_1.customers)
        .where((0, drizzle_orm_1.eq)(schema_1.customers.id, id))
        .limit(1);
    if (!cust)
        throw new Errors_1.NotFound("Customer not found");
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.orders)
        .where((0, drizzle_orm_1.eq)(schema_1.orders.customer_id, id));
    const total = Number(countRow?.total || 0);
    const rows = await db
        .select()
        .from(schema_1.orders)
        .where((0, drizzle_orm_1.eq)(schema_1.orders.customer_id, id))
        .orderBy((0, drizzle_orm_1.desc)(schema_1.orders.createdAt))
        .limit(limit)
        .offset(offset);
    return (0, response_1.SuccessResponse)(res, {
        orders: rows.map((row) => ({
            id: row.id,
            order_number: row.order_number,
            type: row.type,
            price: (0, helpers_1.toNum)(row.price, 0),
            discount: (0, helpers_1.toNum)(row.discount, 0),
            tax: (0, helpers_1.toNum)(row.tax, 0),
            final_price: (0, helpers_1.toNum)(row.final_price, 0),
            interestAmount: (0, helpers_1.toNum)(row.interest_amount, 0),
            paidAmount: (0, helpers_1.toNum)(row.paid_amount, 0),
            dueAmount: (0, helpers_1.toNum)(row.due_amount, 0),
            paymentStatus: row.payment_status,
            payment_method: row.payment_method,
            status: row.status,
            branchId: row.branch_id ?? null,
            branchName: row.branch_name ?? null,
            pointOfSaleId: row.point_of_sale_id ?? null,
            pointOfSaleName: row.point_of_sale_name ?? null,
            cashierName: row.cashier_name ?? null,
            createdAt: row.createdAt,
        })),
        page,
        limit,
        total,
    }, 200);
}
