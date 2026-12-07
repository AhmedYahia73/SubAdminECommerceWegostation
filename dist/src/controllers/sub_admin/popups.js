"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllPopups = getAllPopups;
exports.getPopupLists = getPopupLists;
exports.getPopupsSelection = getPopupsSelection;
exports.getPopupById = getPopupById;
exports.createPopup = createPopup;
exports.updatePopup = updatePopup;
exports.deletePopup = deletePopup;
exports.bulkDeletePopups = bulkDeletePopups;
const schema_1 = require("../../models/schema");
const drizzle_orm_1 = require("drizzle-orm");
const crypto_1 = require("crypto");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const imageService_1 = require("../../services/imageService");
const pagination_1 = require("../../utils/pagination");
function formatImageUrl(req, img) {
    if (!img)
        return "";
    if (img.startsWith("http://") || img.startsWith("https://"))
        return img;
    const cleanPath = img.startsWith("/") ? img.slice(1) : img;
    return `${req.protocol}://${req.get("host")}/${cleanPath}`;
}
function parseImages(raw, req) {
    let list = [];
    if (Array.isArray(raw)) {
        list = raw;
    }
    else if (typeof raw === "string") {
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed))
                list = parsed;
            else if (typeof parsed === "string")
                list = [parsed];
        }
        catch {
            list = [raw];
        }
    }
    return list.map((img) => formatImageUrl(req, img));
}
async function validatePopupTarget(db, target) {
    if (target.type === "product" && !target.product_id) {
        throw new Errors_1.BadRequest("product_id is required when type is product");
    }
    if (target.type === "category" && !target.category_id) {
        throw new Errors_1.BadRequest("category_id is required when type is category");
    }
    if (target.type === "discount" && !target.discount_id) {
        throw new Errors_1.BadRequest("discount_id is required when type is discount");
    }
    if (target.type === "link" && !target.link?.trim()) {
        throw new Errors_1.BadRequest("link is required when type is link");
    }
    if (target.product_id) {
        const [prod] = await db
            .select({ id: schema_1.products.id })
            .from(schema_1.products)
            .where((0, drizzle_orm_1.eq)(schema_1.products.id, target.product_id))
            .limit(1);
        if (!prod)
            throw new Errors_1.NotFound("Product not found");
    }
    if (target.category_id) {
        const [cat] = await db
            .select({ id: schema_1.categories.id })
            .from(schema_1.categories)
            .where((0, drizzle_orm_1.eq)(schema_1.categories.id, target.category_id))
            .limit(1);
        if (!cat)
            throw new Errors_1.NotFound("Category not found");
    }
    if (target.discount_id) {
        const [disc] = await db
            .select({ id: schema_1.discounts.id })
            .from(schema_1.discounts)
            .where((0, drizzle_orm_1.eq)(schema_1.discounts.id, target.discount_id))
            .limit(1);
        if (!disc)
            throw new Errors_1.NotFound("Discount not found");
    }
}
function buildPopupSelect() {
    return {
        id: schema_1.popups.id,
        name: schema_1.popups.name,
        image: schema_1.popups.image,
        type: schema_1.popups.type,
        link: schema_1.popups.link,
        product_id: schema_1.popups.product_id,
        category_id: schema_1.popups.category_id,
        discount_id: schema_1.popups.discount_id,
        description: schema_1.popups.description,
        start_date: schema_1.popups.start_date,
        end_date: schema_1.popups.end_date,
        status: schema_1.popups.status,
        createdAt: schema_1.popups.createdAt,
        updatedAt: schema_1.popups.updatedAt,
        product_name: schema_1.products.name,
        category_name: schema_1.categories.name,
        discount_name: schema_1.discounts.name,
    };
}
function formatPopupRow(item, req, lang) {
    return {
        id: item.id,
        name: (0, localization_1.getLocalizedText)(item.name, lang),
        names: (0, localization_1.parseJsonIfNeeded)(item.name),
        image: parseImages(item.image, req),
        type: item.type,
        link: item.link,
        product_id: item.product_id ?? null,
        category_id: item.category_id ?? null,
        discount_id: item.discount_id ?? null,
        product: item.product_id
            ? { id: item.product_id, name: item.product_name ? (0, localization_1.getLocalizedText)(item.product_name, lang) : "" }
            : null,
        category: item.category_id
            ? { id: item.category_id, name: item.category_name ? (0, localization_1.getLocalizedText)(item.category_name, lang) : "" }
            : null,
        discount: item.discount_id
            ? { id: item.discount_id, name: item.discount_name ? (0, localization_1.getLocalizedText)(item.discount_name, lang) : "" }
            : null,
        description: item.description ? (0, localization_1.getLocalizedText)(item.description, lang) : null,
        descriptions: item.description !== null && item.description !== undefined
            ? (0, localization_1.parseJsonIfNeeded)(item.description)
            : null,
        start_date: item.start_date ?? null,
        end_date: item.end_date ?? null,
        status: item.status,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
    };
}
// 1. Get All Popups (Paginated, images as links, multilingual names, left joins)
async function getAllPopups(req, res) {
    const db = req.db;
    const lang = req.query.lang;
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const [countResult] = await db.select({ total: (0, drizzle_orm_1.sql) `count(*)` }).from(schema_1.popups);
    const total = Number(countResult?.total || 0);
    const list = await db
        .select(buildPopupSelect())
        .from(schema_1.popups)
        .leftJoin(schema_1.products, (0, drizzle_orm_1.eq)(schema_1.popups.product_id, schema_1.products.id))
        .leftJoin(schema_1.categories, (0, drizzle_orm_1.eq)(schema_1.popups.category_id, schema_1.categories.id))
        .leftJoin(schema_1.discounts, (0, drizzle_orm_1.eq)(schema_1.popups.discount_id, schema_1.discounts.id))
        .limit(limit)
        .offset(offset);
    const formatted = list.map((item) => formatPopupRow(item, req, lang));
    return (0, response_1.SuccessResponse)(res, {
        popups: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
// 2. Relational Lists Endpoint for Creating / Editing Popups (products, categories, discounts)
async function getPopupLists(req, res) {
    const db = req.db;
    const lang = req.query.lang;
    const [productsRaw, categoriesRaw, discountsRaw] = await Promise.all([
        db.select({ id: schema_1.products.id, name: schema_1.products.name }).from(schema_1.products),
        db.select({ id: schema_1.categories.id, name: schema_1.categories.name }).from(schema_1.categories),
        db.select({ id: schema_1.discounts.id, name: schema_1.discounts.name }).from(schema_1.discounts).where((0, drizzle_orm_1.eq)(schema_1.discounts.status, true)),
    ]);
    return (0, response_1.SuccessResponse)(res, {
        products: productsRaw.map((p) => ({ id: p.id, name: (0, localization_1.getLocalizedText)(p.name, lang) })),
        categories: categoriesRaw.map((c) => ({ id: c.id, name: (0, localization_1.getLocalizedText)(c.name, lang) })),
        discounts: discountsRaw.map((d) => ({ id: d.id, name: (0, localization_1.getLocalizedText)(d.name, lang) })),
    }, 200);
}
// 3. Get Popups Selection for Dropdowns (id, name)
async function getPopupsSelection(req, res) {
    const db = req.db;
    const lang = req.query.lang;
    const list = await db
        .select({
        id: schema_1.popups.id,
        name: schema_1.popups.name,
    })
        .from(schema_1.popups);
    const formatted = list.map((item) => ({
        id: item.id,
        name: (0, localization_1.getLocalizedText)(item.name, lang),
    }));
    return (0, response_1.SuccessResponse)(res, { popups: formatted }, 200);
}
// 4. Get Popup By ID
async function getPopupById(req, res) {
    const db = req.db;
    const { id } = req.params;
    const lang = req.query.lang;
    const row = await db
        .select(buildPopupSelect())
        .from(schema_1.popups)
        .leftJoin(schema_1.products, (0, drizzle_orm_1.eq)(schema_1.popups.product_id, schema_1.products.id))
        .leftJoin(schema_1.categories, (0, drizzle_orm_1.eq)(schema_1.popups.category_id, schema_1.categories.id))
        .leftJoin(schema_1.discounts, (0, drizzle_orm_1.eq)(schema_1.popups.discount_id, schema_1.discounts.id))
        .where((0, drizzle_orm_1.eq)(schema_1.popups.id, id))
        .limit(1);
    if (!row[0])
        throw new Errors_1.NotFound("Popup not found");
    return (0, response_1.SuccessResponse)(res, { popup: formatPopupRow(row[0], req, lang) }, 200);
}
// 5. Create Popup
async function createPopup(req, res) {
    const db = req.db;
    const { name, image, type = "link", link, product_id, category_id, discount_id, description, start_date, end_date, status, } = req.body;
    const popupType = type;
    await validatePopupTarget(db, {
        type: popupType,
        link: link ?? null,
        product_id: product_id ?? null,
        category_id: category_id ?? null,
        discount_id: discount_id ?? null,
    });
    // Upload images into uploads/ and collect URLs
    const imageUrls = await Promise.all(image.map(async (img) => {
        if (img.startsWith("http://") || img.startsWith("https://"))
            return img;
        return await (0, imageService_1.uploadImage)(req, img, "uploads");
    }));
    const popupId = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.popups).values({
        id: popupId,
        name,
        image: imageUrls,
        type: popupType,
        link: link ?? null,
        product_id: product_id ?? null,
        category_id: category_id ?? null,
        discount_id: discount_id ?? null,
        description: description ?? null,
        start_date: start_date ?? null,
        end_date: end_date ?? null,
        status: status !== undefined ? Boolean(status) : true,
    });
    const created = await db
        .select(buildPopupSelect())
        .from(schema_1.popups)
        .leftJoin(schema_1.products, (0, drizzle_orm_1.eq)(schema_1.popups.product_id, schema_1.products.id))
        .leftJoin(schema_1.categories, (0, drizzle_orm_1.eq)(schema_1.popups.category_id, schema_1.categories.id))
        .leftJoin(schema_1.discounts, (0, drizzle_orm_1.eq)(schema_1.popups.discount_id, schema_1.discounts.id))
        .where((0, drizzle_orm_1.eq)(schema_1.popups.id, popupId))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "Popup created successfully",
        popup: formatPopupRow(created[0], req),
    }, 201);
}
// 6. Update Popup
async function updatePopup(req, res) {
    const db = req.db;
    const { id } = req.params;
    const { name, image, type, link, product_id, category_id, discount_id, description, start_date, end_date, status, } = req.body;
    const existing = await db.select().from(schema_1.popups).where((0, drizzle_orm_1.eq)(schema_1.popups.id, id)).limit(1);
    if (!existing[0])
        throw new Errors_1.NotFound("Popup not found");
    const nextStartDate = start_date !== undefined ? start_date : existing[0].start_date;
    const nextEndDate = end_date !== undefined ? end_date : existing[0].end_date;
    if (nextStartDate && nextEndDate && nextEndDate < nextStartDate) {
        throw new Errors_1.BadRequest("end_date must be greater than or equal to start_date");
    }
    const nextType = (type !== undefined ? type : existing[0].type);
    const nextLink = link !== undefined ? link : existing[0].link;
    const nextProductId = product_id !== undefined ? product_id : existing[0].product_id;
    const nextCategoryId = category_id !== undefined ? category_id : existing[0].category_id;
    const nextDiscountId = discount_id !== undefined ? discount_id : existing[0].discount_id;
    await validatePopupTarget(db, {
        type: nextType,
        link: nextLink ?? null,
        product_id: nextProductId ?? null,
        category_id: nextCategoryId ?? null,
        discount_id: nextDiscountId ?? null,
    });
    const updateData = {};
    if (name !== undefined)
        updateData.name = name;
    if (type !== undefined)
        updateData.type = nextType;
    if (link !== undefined)
        updateData.link = link;
    if (product_id !== undefined)
        updateData.product_id = product_id;
    if (category_id !== undefined)
        updateData.category_id = category_id;
    if (discount_id !== undefined)
        updateData.discount_id = discount_id;
    if (description !== undefined)
        updateData.description = description;
    if (start_date !== undefined)
        updateData.start_date = start_date;
    if (end_date !== undefined)
        updateData.end_date = end_date;
    if (status !== undefined)
        updateData.status = Boolean(status);
    // Sync images array if provided
    if (image !== undefined) {
        const parsedOld = (0, localization_1.parseJsonIfNeeded)(existing[0].image);
        const oldImages = Array.isArray(parsedOld) ? parsedOld : [];
        const newImageList = Array.isArray(image) ? image : [];
        // Delete photos removed from old image list
        for (const oldUrl of oldImages) {
            if (!newImageList.includes(oldUrl)) {
                await (0, imageService_1.deleteImage)(oldUrl);
            }
        }
        // Upload any new photos in new image list
        const resolvedUrls = await Promise.all(newImageList.map(async (img) => {
            if (img.startsWith("http://") || img.startsWith("https://"))
                return img;
            return await (0, imageService_1.uploadImage)(req, img, "uploads");
        }));
        updateData.image = resolvedUrls;
    }
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.popups).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.popups.id, id));
    }
    const updated = await db
        .select(buildPopupSelect())
        .from(schema_1.popups)
        .leftJoin(schema_1.products, (0, drizzle_orm_1.eq)(schema_1.popups.product_id, schema_1.products.id))
        .leftJoin(schema_1.categories, (0, drizzle_orm_1.eq)(schema_1.popups.category_id, schema_1.categories.id))
        .leftJoin(schema_1.discounts, (0, drizzle_orm_1.eq)(schema_1.popups.discount_id, schema_1.discounts.id))
        .where((0, drizzle_orm_1.eq)(schema_1.popups.id, id))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "Popup updated successfully",
        popup: formatPopupRow(updated[0], req),
    }, 200);
}
// 6. Delete Popup (clean up all photos from uploads first)
async function deletePopup(req, res) {
    const db = req.db;
    const { id } = req.params;
    const existing = await db.select().from(schema_1.popups).where((0, drizzle_orm_1.eq)(schema_1.popups.id, id)).limit(1);
    if (!existing[0])
        throw new Errors_1.NotFound("Popup not found");
    // Delete all photos from disk first
    const parsedImages = (0, localization_1.parseJsonIfNeeded)(existing[0].image);
    const images = Array.isArray(parsedImages) ? parsedImages : [];
    for (const imgUrl of images) {
        await (0, imageService_1.deleteImage)(imgUrl);
    }
    await db.delete(schema_1.popups).where((0, drizzle_orm_1.eq)(schema_1.popups.id, id));
    return (0, response_1.SuccessResponse)(res, { message: "Popup deleted successfully" }, 200);
}
// 7. Bulk Delete Popups (clean up all photos across all matching popups first)
async function bulkDeletePopups(req, res) {
    const db = req.db;
    const { ids } = req.body;
    const existing = await db.select().from(schema_1.popups).where((0, drizzle_orm_1.inArray)(schema_1.popups.id, ids));
    if (existing.length === 0) {
        return (0, response_1.SuccessResponse)(res, { message: "No matching popups found", deletedCount: 0 }, 200);
    }
    // Delete all photos from disk first across all matching popups
    for (const item of existing) {
        const parsedImages = (0, localization_1.parseJsonIfNeeded)(item.image);
        const images = Array.isArray(parsedImages) ? parsedImages : [];
        for (const imgUrl of images) {
            await (0, imageService_1.deleteImage)(imgUrl);
        }
    }
    const popupIds = existing.map((p) => p.id);
    await db.delete(schema_1.popups).where((0, drizzle_orm_1.inArray)(schema_1.popups.id, popupIds));
    return (0, response_1.SuccessResponse)(res, {
        message: `${existing.length} popup(s) deleted successfully`,
        deletedCount: existing.length,
    }, 200);
}
