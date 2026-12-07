"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllSubCategories = getAllSubCategories;
exports.getSubCategoriesSelection = getSubCategoriesSelection;
exports.getSubCategoryById = getSubCategoryById;
exports.createSubCategory = createSubCategory;
exports.updateSubCategory = updateSubCategory;
exports.deleteSubCategory = deleteSubCategory;
exports.bulkDeleteSubCategories = bulkDeleteSubCategories;
const schema_1 = require("../../models/schema");
const drizzle_orm_1 = require("drizzle-orm");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const imageService_1 = require("../../services/imageService");
const pagination_1 = require("../../utils/pagination");
async function getAllSubCategories(req, res) {
    const db = req.db;
    const lang = req.query.lang;
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.categories)
        .where((0, drizzle_orm_1.sql) `${schema_1.categories.category_id} IS NOT NULL`);
    const total = Number(countResult?.total || 0);
    const list = await db
        .select()
        .from(schema_1.categories)
        .where((0, drizzle_orm_1.sql) `${schema_1.categories.category_id} IS NOT NULL`)
        .limit(limit)
        .offset(offset);
    const formatted = list.map((item) => ({
        ...item,
        name: (0, localization_1.getLocalizedText)(item.name, lang),
        names: (0, localization_1.parseJsonIfNeeded)(item.name),
    }));
    return (0, response_1.SuccessResponse)(res, {
        sub_categories: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
async function getSubCategoriesSelection(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const categoryId = req.query.category_id;
    let query = db
        .select({
        id: schema_1.categories.id,
        name: schema_1.categories.name,
    })
        .from(schema_1.categories)
        .where((0, drizzle_orm_1.sql) `${schema_1.categories.category_id} IS NOT NULL`);
    if (categoryId) {
        query = query.where((0, drizzle_orm_1.eq)(schema_1.categories.category_id, categoryId));
    }
    const list = await query;
    const formatted = list.map((item) => ({
        id: item.id,
        name: (0, localization_1.getLocalizedText)(item.name, lang),
    }));
    return (0, response_1.SuccessResponse)(res, { sub_categories: formatted }, 200);
}
async function getSubCategoryById(req, res) {
    const db = req.db;
    const { id } = req.params;
    const lang = req.query.lang;
    const row = await db.select().from(schema_1.categories).where((0, drizzle_orm_1.eq)(schema_1.categories.id, id)).limit(1);
    if (!row[0])
        throw new Errors_1.NotFound("Sub-category not found");
    if (!row[0].category_id)
        throw new Errors_1.NotFound("Sub-category not found");
    const sub_category = {
        ...row[0],
        featured: Boolean(row[0].featured),
        name: (0, localization_1.parseJsonIfNeeded)(row[0].name),
        localized_name: (0, localization_1.getLocalizedText)(row[0].name, lang),
    };
    return (0, response_1.SuccessResponse)(res, { sub_category }, 200);
}
async function createSubCategory(req, res) {
    const db = req.db;
    const { name, category_id, order_number, featured, banner, cover_image } = req.body;
    let bannerUrl = null;
    let coverImageUrl = null;
    if (banner)
        bannerUrl = await (0, imageService_1.uploadImage)(req, banner, "uploads");
    if (cover_image)
        coverImageUrl = await (0, imageService_1.uploadImage)(req, cover_image, "uploads");
    await db.insert(schema_1.categories).values({
        name,
        category_id,
        order_number: order_number ?? 0,
        featured,
        banner: bannerUrl,
        cover_image: coverImageUrl,
    });
    return (0, response_1.SuccessResponse)(res, { message: "Sub-category created successfully" }, 201);
}
async function updateSubCategory(req, res) {
    const db = req.db;
    const { id } = req.params;
    const { name, category_id, order_number, featured, banner, cover_image } = req.body;
    const existing = await db.select().from(schema_1.categories).where((0, drizzle_orm_1.eq)(schema_1.categories.id, id)).limit(1);
    if (!existing[0])
        throw new Errors_1.NotFound("Sub-category not found");
    if (!existing[0].category_id)
        throw new Errors_1.NotFound("Sub-category not found");
    const updateData = {};
    if (name !== undefined)
        updateData.name = name;
    if (category_id !== undefined)
        updateData.category_id = category_id;
    if (order_number !== undefined)
        updateData.order_number = order_number;
    if (featured !== undefined)
        updateData.featured = featured;
    if (banner !== undefined && banner !== existing[0].banner) {
        if (banner) {
            updateData.banner = await (0, imageService_1.updateImage)(req, banner, "uploads", existing[0].banner);
        }
        else {
            await (0, imageService_1.deleteImage)(existing[0].banner);
            updateData.banner = null;
        }
    }
    if (cover_image !== undefined && cover_image !== existing[0].cover_image) {
        if (cover_image) {
            updateData.cover_image = await (0, imageService_1.updateImage)(req, cover_image, "uploads", existing[0].cover_image);
        }
        else {
            await (0, imageService_1.deleteImage)(existing[0].cover_image);
            updateData.cover_image = null;
        }
    }
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.categories).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.categories.id, id));
    }
    return (0, response_1.SuccessResponse)(res, { message: "Sub-category updated successfully" }, 200);
}
async function deleteSubCategory(req, res) {
    const db = req.db;
    const { id } = req.params;
    const existing = await db.select().from(schema_1.categories).where((0, drizzle_orm_1.eq)(schema_1.categories.id, id)).limit(1);
    if (!existing[0])
        throw new Errors_1.NotFound("Sub-category not found");
    if (!existing[0].category_id)
        throw new Errors_1.NotFound("Sub-category not found");
    if (existing[0].banner) {
        await (0, imageService_1.deleteImage)(existing[0].banner);
    }
    if (existing[0].cover_image) {
        await (0, imageService_1.deleteImage)(existing[0].cover_image);
    }
    await db.delete(schema_1.categories).where((0, drizzle_orm_1.eq)(schema_1.categories.id, id));
    return (0, response_1.SuccessResponse)(res, { message: "Sub-category deleted successfully" }, 200);
}
async function bulkDeleteSubCategories(req, res) {
    const db = req.db;
    const { ids } = req.body;
    const existing = await db.select().from(schema_1.categories).where((0, drizzle_orm_1.inArray)(schema_1.categories.id, ids));
    // Filter to only sub-categories (category_id IS NOT NULL)
    const subCatIds = existing.filter((item) => item.category_id).map((item) => item.id);
    if (subCatIds.length === 0) {
        return (0, response_1.SuccessResponse)(res, { message: "No matching sub-categories found", deletedCount: 0 }, 200);
    }
    for (const item of existing.filter((item) => item.category_id)) {
        if (item.banner) {
            await (0, imageService_1.deleteImage)(item.banner);
        }
        if (item.cover_image) {
            await (0, imageService_1.deleteImage)(item.cover_image);
        }
    }
    await db.delete(schema_1.categories).where((0, drizzle_orm_1.inArray)(schema_1.categories.id, subCatIds));
    return (0, response_1.SuccessResponse)(res, {
        message: `${subCatIds.length} sub-category(ies) deleted successfully`,
        deletedCount: subCatIds.length,
    }, 200);
}
