"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listExpenseCategories = listExpenseCategories;
exports.selectExpenseCategories = selectExpenseCategories;
exports.getExpenseCategoryById = getExpenseCategoryById;
exports.createExpenseCategory = createExpenseCategory;
exports.updateExpenseCategory = updateExpenseCategory;
exports.deleteExpenseCategory = deleteExpenseCategory;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
function formatCat(row) {
    return {
        id: row.id,
        name: row.name,
        nameAr: row.name_ar,
        status: row.status,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}
async function listExpenseCategories(req, res) {
    const db = req.db;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const whereClause = search
        ? (0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.expenseCategories.name, `%${search}%`), (0, drizzle_orm_1.like)(schema_1.expenseCategories.name_ar, `%${search}%`))
        : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.expenseCategories)
        .where(whereClause);
    const rows = await db
        .select()
        .from(schema_1.expenseCategories)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.expenseCategories.createdAt))
        .limit(limit)
        .offset(offset);
    return (0, response_1.SuccessResponse)(res, { items: rows.map(formatCat), page, limit, total: Number(countRow?.total || 0) }, 200);
}
async function selectExpenseCategories(req, res) {
    const rows = await req.db
        .select({
        id: schema_1.expenseCategories.id,
        name: schema_1.expenseCategories.name,
        nameAr: schema_1.expenseCategories.name_ar,
    })
        .from(schema_1.expenseCategories)
        .where((0, drizzle_orm_1.eq)(schema_1.expenseCategories.status, "active"))
        .orderBy(schema_1.expenseCategories.name);
    return (0, response_1.SuccessResponse)(res, rows, 200);
}
async function getExpenseCategoryById(req, res) {
    const [row] = await req.db
        .select()
        .from(schema_1.expenseCategories)
        .where((0, drizzle_orm_1.eq)(schema_1.expenseCategories.id, req.params.id))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Expense category not found");
    return (0, response_1.SuccessResponse)(res, formatCat(row), 200);
}
async function createExpenseCategory(req, res) {
    const db = req.db;
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.expenseCategories).values({
        id,
        name: req.body.name,
        name_ar: req.body.nameAr,
        status: req.body.status,
    });
    const [created] = await db
        .select()
        .from(schema_1.expenseCategories)
        .where((0, drizzle_orm_1.eq)(schema_1.expenseCategories.id, id))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, formatCat(created), 201);
}
async function updateExpenseCategory(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db
        .select()
        .from(schema_1.expenseCategories)
        .where((0, drizzle_orm_1.eq)(schema_1.expenseCategories.id, id))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Expense category not found");
    const updateData = {};
    if (req.body.name !== undefined)
        updateData.name = req.body.name;
    if (req.body.nameAr !== undefined)
        updateData.name_ar = req.body.nameAr;
    if (req.body.status !== undefined)
        updateData.status = req.body.status;
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.expenseCategories).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.expenseCategories.id, id));
    }
    const [updated] = await db
        .select()
        .from(schema_1.expenseCategories)
        .where((0, drizzle_orm_1.eq)(schema_1.expenseCategories.id, id))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, formatCat(updated), 200);
}
async function deleteExpenseCategory(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db
        .select()
        .from(schema_1.expenseCategories)
        .where((0, drizzle_orm_1.eq)(schema_1.expenseCategories.id, id))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Expense category not found");
    const [used] = await db
        .select({ id: schema_1.expenses.id })
        .from(schema_1.expenses)
        .where((0, drizzle_orm_1.eq)(schema_1.expenses.expense_category_id, id))
        .limit(1);
    if (used)
        throw new Errors_1.ConflictError("Cannot delete expense category still used by expenses");
    await db.delete(schema_1.expenseCategories).where((0, drizzle_orm_1.eq)(schema_1.expenseCategories.id, id));
    return (0, response_1.SuccessResponse)(res, { deleted: true }, 200);
}
