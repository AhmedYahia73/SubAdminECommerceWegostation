"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.productsRelations = exports.products = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const categories_1 = require("./categories");
const brands_1 = require("./brands");
const discounts_1 = require("./discounts");
const flashDiscounts_1 = require("./flashDiscounts");
const taxes_1 = require("./taxes");
const customLabels_1 = require("./customLabels");
const warranties_1 = require("./warranties");
const sizeCharts_1 = require("./sizeCharts");
const units_1 = require("./units");
const productAttributes_1 = require("./productAttributes");
const productValues_1 = require("./productValues");
const productPriceTiers_1 = require("./productPriceTiers");
exports.products = (0, mysql_core_1.mysqlTable)("products", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    name: (0, mysql_core_1.json)("name").$type().notNull(),
    description: (0, mysql_core_1.json)("description").$type(),
    category_id: (0, mysql_core_1.char)("category_id", { length: 36 })
        .notNull()
        .references(() => categories_1.categories.id, { onDelete: "restrict" }),
    sub_category_id: (0, mysql_core_1.char)("sub_category_id", { length: 36 })
        .references(() => categories_1.categories.id, { onDelete: "set null" }),
    brand_id: (0, mysql_core_1.char)("brand_id", { length: 36 })
        .references(() => brands_1.brands.id, { onDelete: "set null" }),
    discount_id: (0, mysql_core_1.char)("discount_id", { length: 36 })
        .references(() => discounts_1.discounts.id, { onDelete: "set null" }),
    flash_discount_id: (0, mysql_core_1.char)("flash_discount_id", { length: 36 })
        .references(() => flashDiscounts_1.flashDiscounts.id, { onDelete: "set null" }),
    tax_id: (0, mysql_core_1.char)("tax_id", { length: 36 })
        .references(() => taxes_1.taxes.id, { onDelete: "set null" }),
    custom_label_id: (0, mysql_core_1.char)("custom_label_id", { length: 36 })
        .references(() => customLabels_1.customLabels.id, { onDelete: "set null" }),
    image: (0, mysql_core_1.varchar)("image", { length: 500 }).notNull(),
    warrantly_id: (0, mysql_core_1.char)("warrantly_id", { length: 36 })
        .references(() => warranties_1.warranties.id, { onDelete: "set null" }),
    warrantly_note: (0, mysql_core_1.text)("warrantly_note"),
    size_chart_id: (0, mysql_core_1.char)("size_chart_id", { length: 36 })
        .references(() => sizeCharts_1.sizeCharts.id, { onDelete: "set null" }),
    today_deal: (0, mysql_core_1.boolean)("today_deal").default(false).notNull(),
    free_shipping: (0, mysql_core_1.boolean)("free_shipping").default(false).notNull(),
    shipping_days: (0, mysql_core_1.int)("shipping_days").default(0).notNull(),
    stock: (0, mysql_core_1.int)("stock").default(0).notNull(),
    price: (0, mysql_core_1.decimal)("price", { precision: 10, scale: 2 }).default("0.00").notNull(),
    gallery: (0, mysql_core_1.json)("gallery").$type(),
    published: (0, mysql_core_1.boolean)("published").default(true).notNull(),
    seller_count: (0, mysql_core_1.int)("seller_count").default(0).notNull(),
    is_featured: (0, mysql_core_1.boolean)("is_featured").default(false).notNull(),
    recomm_products_ids: (0, mysql_core_1.json)("recomm_products_ids").$type(),
    related_stock: (0, mysql_core_1.boolean)("related_stock").default(true).notNull(),
    stock_status: (0, mysql_core_1.mysqlEnum)("stock_status", ["show", "hide", "specific"]).default("show").notNull(),
    specific_stock: (0, mysql_core_1.int)("specific_stock"),
    code: (0, mysql_core_1.varchar)("code", { length: 100 }).unique(),
    scan_code: (0, mysql_core_1.varchar)("scan_code", { length: 100 }).unique(),
    unit_id: (0, mysql_core_1.char)("unit_id", { length: 36 }).references(() => units_1.units.id, { onDelete: "restrict" }),
    has_serial: (0, mysql_core_1.boolean)("has_serial").default(false).notNull(),
    alert_stock: (0, mysql_core_1.decimal)("alert_stock", { precision: 14, scale: 3 }).default("0.000").notNull(),
    alert_expiry_date_by_days: (0, mysql_core_1.int)("alert_expiry_date_by_days"),
    visibility: (0, mysql_core_1.mysqlEnum)("visibility", ["all", "pos", "online"]).default("all").notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
exports.productsRelations = (0, drizzle_orm_1.relations)(exports.products, ({ one, many }) => ({
    category: one(categories_1.categories, {
        fields: [exports.products.category_id],
        references: [categories_1.categories.id],
    }),
    subCategory: one(categories_1.categories, {
        fields: [exports.products.sub_category_id],
        references: [categories_1.categories.id],
    }),
    brand: one(brands_1.brands, {
        fields: [exports.products.brand_id],
        references: [brands_1.brands.id],
    }),
    discount: one(discounts_1.discounts, {
        fields: [exports.products.discount_id],
        references: [discounts_1.discounts.id],
    }),
    flashDiscount: one(flashDiscounts_1.flashDiscounts, {
        fields: [exports.products.flash_discount_id],
        references: [flashDiscounts_1.flashDiscounts.id],
    }),
    tax: one(taxes_1.taxes, {
        fields: [exports.products.tax_id],
        references: [taxes_1.taxes.id],
    }),
    customLabel: one(customLabels_1.customLabels, {
        fields: [exports.products.custom_label_id],
        references: [customLabels_1.customLabels.id],
    }),
    warranty: one(warranties_1.warranties, {
        fields: [exports.products.warrantly_id],
        references: [warranties_1.warranties.id],
    }),
    sizeChart: one(sizeCharts_1.sizeCharts, {
        fields: [exports.products.size_chart_id],
        references: [sizeCharts_1.sizeCharts.id],
    }),
    attributes: many(productAttributes_1.productAttributes),
    variants: many(productValues_1.productValues),
    priceTiers: many(productPriceTiers_1.productPriceTiers),
}));
