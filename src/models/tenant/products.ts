import { mysqlTable, char, json, varchar, text, boolean, int, decimal, mysqlEnum, timestamp } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { categories } from "./categories";
import { brands } from "./brands";
import { discounts } from "./discounts";
import { flashDiscounts } from "./flashDiscounts";
import { taxes } from "./taxes";
import { customLabels } from "./customLabels";
import { warranties } from "./warranties";
import { sizeCharts } from "./sizeCharts";
import { units } from "./units";
import { productAttributes } from "./productAttributes";
import { productValues } from "./productValues";
import { productPriceTiers } from "./productPriceTiers";

export const products = mysqlTable("products", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  name: json("name").$type<{ [key: string]: string }>().notNull(),
  description: json("description").$type<{ [key: string]: string }>(),
  category_id: char("category_id", { length: 36 })
    .notNull()
    .references(() => categories.id, { onDelete: "restrict" }),
  sub_category_id: char("sub_category_id", { length: 36 })
    .references(() => categories.id, { onDelete: "set null" }),
  brand_id: char("brand_id", { length: 36 })
    .references(() => brands.id, { onDelete: "set null" }),
  discount_id: char("discount_id", { length: 36 })
    .references(() => discounts.id, { onDelete: "set null" }),
  flash_discount_id: char("flash_discount_id", { length: 36 })
    .references(() => flashDiscounts.id, { onDelete: "set null" }),
  tax_id: char("tax_id", { length: 36 })
    .references(() => taxes.id, { onDelete: "set null" }),
  custom_label_id: char("custom_label_id", { length: 36 })
    .references(() => customLabels.id, { onDelete: "set null" }),
  image: varchar("image", { length: 500 }).notNull(),
  warrantly_id: char("warrantly_id", { length: 36 })
    .references(() => warranties.id, { onDelete: "set null" }),
  warrantly_note: text("warrantly_note"),
  size_chart_id: char("size_chart_id", { length: 36 })
    .references(() => sizeCharts.id, { onDelete: "set null" }),
  today_deal: boolean("today_deal").default(false).notNull(),
  free_shipping: boolean("free_shipping").default(false).notNull(),
  shipping_days: int("shipping_days").default(0).notNull(),
  stock: int("stock").default(0).notNull(),
  price: decimal("price", { precision: 10, scale: 2 }).default("0.00").notNull(),
  gallery: json("gallery").$type<string[]>(),
  published: boolean("published").default(true).notNull(),
  seller_count: int("seller_count").default(0).notNull(),
  is_featured: boolean("is_featured").default(false).notNull(),
  recomm_products_ids: json("recomm_products_ids").$type<string[]>(),
  related_stock: boolean("related_stock").default(true).notNull(),
  stock_status: mysqlEnum("stock_status", ["show", "hide", "specific"]).default("show").notNull(),
  specific_stock: int("specific_stock"),
  code: varchar("code", { length: 100 }).unique(),
  scan_code: varchar("scan_code", { length: 100 }).unique(),
  unit_id: char("unit_id", { length: 36 }).references(() => units.id, { onDelete: "restrict" }),
  has_serial: boolean("has_serial").default(false).notNull(),
  alert_stock: decimal("alert_stock", { precision: 14, scale: 3 }).default("0.000").notNull(),
  alert_expiry_date_by_days: int("alert_expiry_date_by_days"),
  visibility: mysqlEnum("visibility", ["all", "pos", "online"]).default("all").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, {
    fields: [products.category_id],
    references: [categories.id],
  }),
  subCategory: one(categories, {
    fields: [products.sub_category_id],
    references: [categories.id],
  }),
  brand: one(brands, {
    fields: [products.brand_id],
    references: [brands.id],
  }),
  discount: one(discounts, {
    fields: [products.discount_id],
    references: [discounts.id],
  }),
  flashDiscount: one(flashDiscounts, {
    fields: [products.flash_discount_id],
    references: [flashDiscounts.id],
  }),
  tax: one(taxes, {
    fields: [products.tax_id],
    references: [taxes.id],
  }),
  customLabel: one(customLabels, {
    fields: [products.custom_label_id],
    references: [customLabels.id],
  }),
  warranty: one(warranties, {
    fields: [products.warrantly_id],
    references: [warranties.id],
  }),
  sizeChart: one(sizeCharts, {
    fields: [products.size_chart_id],
    references: [sizeCharts.id],
  }),
  attributes: many(productAttributes),
  variants: many(productValues),
  priceTiers: many(productPriceTiers),
}));
