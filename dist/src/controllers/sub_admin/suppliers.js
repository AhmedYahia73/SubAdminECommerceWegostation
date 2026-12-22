"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSupplierLists = getSupplierLists;
exports.listSuppliers = listSuppliers;
exports.selectSuppliers = selectSuppliers;
exports.getSupplierById = getSupplierById;
exports.createSupplier = createSupplier;
exports.updateSupplier = updateSupplier;
exports.deleteSupplier = deleteSupplier;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
const localization_1 = require("../../utils/localization");
function formatSupplier(row) {
    const debit = (0, helpers_1.toNum)(row.debit, 0);
    const credit = (0, helpers_1.toNum)(row.credit, 0);
    return {
        id: row.id,
        name: row.name,
        phone: row.phone,
        companyName: row.company_name ?? null,
        email: row.email ?? null,
        address: row.address ?? null,
        city_id: row.city_id ?? null,
        debit: (0, helpers_1.round2)(debit),
        credit: (0, helpers_1.round2)(credit),
        balance: (0, helpers_1.round2)(credit - debit),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}
async function getSupplierLists(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const citiesRaw = await db
        .select({ id: schema_1.cities.id, name: schema_1.cities.name })
        .from(schema_1.cities)
        .where((0, drizzle_orm_1.eq)(schema_1.cities.status, true));
    const citiesList = citiesRaw.map((c) => ({
        id: c.id,
        name: (0, localization_1.getLocalizedText)(c.name, lang),
    }));
    return (0, response_1.SuccessResponse)(res, { cities: citiesList }, 200);
}
async function listSuppliers(req, res) {
    const db = req.db;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const whereClause = search
        ? (0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.suppliers.name, `%${search}%`), (0, drizzle_orm_1.like)(schema_1.suppliers.phone, `%${search}%`))
        : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.suppliers)
        .where(whereClause);
    const total = Number(countRow?.total || 0);
    const rows = await db
        .select()
        .from(schema_1.suppliers)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.suppliers.createdAt))
        .limit(limit)
        .offset(offset);
    return (0, response_1.SuccessResponse)(res, { items: rows.map(formatSupplier), page, limit, total }, 200);
}
async function selectSuppliers(req, res) {
    const rows = await req.db
        .select({ id: schema_1.suppliers.id, name: schema_1.suppliers.name })
        .from(schema_1.suppliers)
        .orderBy(schema_1.suppliers.name);
    return (0, response_1.SuccessResponse)(res, rows, 200);
}
async function getSupplierById(req, res) {
    const [row] = await req.db
        .select()
        .from(schema_1.suppliers)
        .where((0, drizzle_orm_1.eq)(schema_1.suppliers.id, req.params.id))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Supplier not found");
    return (0, response_1.SuccessResponse)(res, formatSupplier(row), 200);
}
async function createSupplier(req, res) {
    const db = req.db;
    const { name, phone, companyName, email, address, city_id, debit, credit } = req.body;
    if (city_id) {
        const [cityExists] = await db.select({ id: schema_1.cities.id }).from(schema_1.cities).where((0, drizzle_orm_1.eq)(schema_1.cities.id, city_id)).limit(1);
        if (!cityExists)
            throw new Errors_1.NotFound("City not found");
    }
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.suppliers).values({
        id,
        name,
        phone,
        company_name: companyName ?? null,
        email: email ?? null,
        address: address ?? null,
        city_id: city_id ?? null,
        debit: (0, helpers_1.toDecimalStr)((0, helpers_1.toNum)(debit, 0), 2),
        credit: (0, helpers_1.toDecimalStr)((0, helpers_1.toNum)(credit, 0), 2),
    });
    const [created] = await db.select().from(schema_1.suppliers).where((0, drizzle_orm_1.eq)(schema_1.suppliers.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, formatSupplier(created), 201);
}
async function updateSupplier(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db.select().from(schema_1.suppliers).where((0, drizzle_orm_1.eq)(schema_1.suppliers.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Supplier not found");
    const { name, phone, companyName, email, address, city_id } = req.body;
    if (city_id !== undefined && city_id !== null) {
        const [cityExists] = await db.select({ id: schema_1.cities.id }).from(schema_1.cities).where((0, drizzle_orm_1.eq)(schema_1.cities.id, city_id)).limit(1);
        if (!cityExists)
            throw new Errors_1.NotFound("City not found");
    }
    const updateData = {};
    if (name !== undefined)
        updateData.name = name;
    if (phone !== undefined)
        updateData.phone = phone;
    if (companyName !== undefined)
        updateData.company_name = companyName;
    if (email !== undefined)
        updateData.email = email;
    if (address !== undefined)
        updateData.address = address;
    if (city_id !== undefined)
        updateData.city_id = city_id;
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.suppliers).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.suppliers.id, id));
    }
    const [updated] = await db.select().from(schema_1.suppliers).where((0, drizzle_orm_1.eq)(schema_1.suppliers.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, formatSupplier(updated), 200);
}
async function deleteSupplier(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db.select().from(schema_1.suppliers).where((0, drizzle_orm_1.eq)(schema_1.suppliers.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Supplier not found");
    const [p] = await db
        .select({ id: schema_1.purchases.id })
        .from(schema_1.purchases)
        .where((0, drizzle_orm_1.eq)(schema_1.purchases.supplier_id, id))
        .limit(1);
    if (p)
        throw new Errors_1.ConflictError("Cannot delete supplier with existing purchases");
    await db.delete(schema_1.suppliers).where((0, drizzle_orm_1.eq)(schema_1.suppliers.id, id));
    return (0, response_1.SuccessResponse)(res, { deleted: true }, 200);
}
