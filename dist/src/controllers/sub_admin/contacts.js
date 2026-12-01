"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllContacts = getAllContacts;
exports.getContactById = getContactById;
exports.deleteContact = deleteContact;
exports.deleteContacts = deleteContacts;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const pagination_1 = require("../../utils/pagination");
// 1. Fetch Contacts (Paginated, newest first, without message)
async function getAllContacts(req, res) {
    const db = req.db;
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const [countResult] = await db.select({ total: (0, drizzle_orm_1.sql) `count(*)` }).from(schema_1.contacts);
    const total = Number(countResult?.total || 0);
    const list = await db
        .select({
        id: schema_1.contacts.id,
        f_name: schema_1.contacts.f_name,
        l_name: schema_1.contacts.l_name,
        phone: schema_1.contacts.phone,
        email: schema_1.contacts.email,
        title: schema_1.contacts.title,
        createdAt: schema_1.contacts.createdAt,
        updatedAt: schema_1.contacts.updatedAt,
    })
        .from(schema_1.contacts)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.contacts.createdAt))
        .limit(limit)
        .offset(offset);
    return (0, response_1.SuccessResponse)(res, {
        contacts: list,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
// 2. Fetch Single Contact by ID (includes message)
async function getContactById(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [contact] = await db
        .select()
        .from(schema_1.contacts)
        .where((0, drizzle_orm_1.eq)(schema_1.contacts.id, id))
        .limit(1);
    if (!contact)
        throw new Errors_1.NotFound("Contact not found");
    return (0, response_1.SuccessResponse)(res, { contact }, 200);
}
// 3. Delete single contact by ID
async function deleteContact(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db
        .select({ id: schema_1.contacts.id })
        .from(schema_1.contacts)
        .where((0, drizzle_orm_1.eq)(schema_1.contacts.id, id))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Contact not found");
    await db.delete(schema_1.contacts).where((0, drizzle_orm_1.eq)(schema_1.contacts.id, id));
    return (0, response_1.SuccessResponse)(res, { message: "Contact deleted successfully" }, 200);
}
// 4. Delete contacts (specific ids if provided, or all contacts)
async function deleteContacts(req, res) {
    const db = req.db;
    const ids = req.body?.ids;
    if (Array.isArray(ids) && ids.length > 0) {
        const existing = await db
            .select({ id: schema_1.contacts.id })
            .from(schema_1.contacts)
            .where((0, drizzle_orm_1.inArray)(schema_1.contacts.id, ids));
        if (existing.length === 0) {
            return (0, response_1.SuccessResponse)(res, { message: "No matching contacts found", deletedCount: 0 }, 200);
        }
        await db.delete(schema_1.contacts).where((0, drizzle_orm_1.inArray)(schema_1.contacts.id, ids));
        return (0, response_1.SuccessResponse)(res, {
            message: `${existing.length} contact(s) deleted successfully`,
            deletedCount: existing.length,
        }, 200);
    }
    await db.delete(schema_1.contacts);
    return (0, response_1.SuccessResponse)(res, { message: "All contacts deleted successfully" }, 200);
}
