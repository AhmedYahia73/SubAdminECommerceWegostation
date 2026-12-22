"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeSearchText = normalizeSearchText;
exports.generateProductImportTemplateBuffer = generateProductImportTemplateBuffer;
exports.importProductsFromExcel = importProductsFromExcel;
const exceljs_1 = __importDefault(require("exceljs"));
const jszip_1 = __importDefault(require("jszip"));
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../models/schema");
const Errors_1 = require("../Errors");
const localization_1 = require("../utils/localization");
const MAX_ROWS_PER_SHEET = 500;
/**
 * Normalizes text for flexible matching:
 * - trims and collapses whitespace
 * - lowercases
 * - strips Arabic diacritics & tatweel
 * - unifies Arabic alef (أ/إ/آ -> ا), ya (ى -> ي), ta marbuta (ة -> ه)
 */
function normalizeSearchText(input) {
    return String(input ?? "")
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase()
        .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
        .replace(/[أإآ]/g, "ا")
        .replace(/ى/g, "ي")
        .replace(/ة/g, "ه");
}
function extractAllLocalizedStrings(raw) {
    const parsed = (0, localization_1.parseJsonIfNeeded)(raw);
    if (!parsed)
        return [];
    if (typeof parsed === "string")
        return parsed.trim() ? [parsed.trim()] : [];
    if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v ?? "").trim()).filter(Boolean);
    }
    if (typeof parsed === "object") {
        return Object.values(parsed)
            .map((v) => String(v ?? "").trim())
            .filter(Boolean);
    }
    return [];
}
function getPreferredName(raw, lang) {
    const parsed = (0, localization_1.parseJsonIfNeeded)(raw);
    if (!parsed)
        return "";
    if (typeof parsed === "string")
        return parsed.trim();
    if (typeof parsed === "object" && !Array.isArray(parsed)) {
        const obj = parsed;
        if (lang && obj[lang])
            return String(obj[lang]).trim();
        if (obj.ar)
            return String(obj.ar).trim();
        if (obj.en)
            return String(obj.en).trim();
        const first = Object.values(obj).find((v) => typeof v === "string" && v.trim());
        return first ? String(first).trim() : "";
    }
    return "";
}
function buildCandidates(rows, getNameField, extraFields) {
    return rows.map((row) => {
        const names = [
            ...extractAllLocalizedStrings(getNameField(row)),
            ...(extraFields ? extraFields(row).filter(Boolean) : []),
        ];
        const uniqueNames = Array.from(new Set(names));
        return {
            id: row.id,
            names: uniqueNames,
            normalizedNames: uniqueNames.map(normalizeSearchText).filter(Boolean),
            displayName: uniqueNames[0] || row.id,
        };
    });
}
/**
 * Resolves a single entity by name using LIKE '%...%' semantics (substring match on normalized names).
 * Prefers exact normalized match first; otherwise requires a unique substring match.
 */
function resolveByNameLike(query, candidates, entityLabel) {
    const normQuery = normalizeSearchText(query);
    if (!normQuery)
        return { error: `${entityLabel} name is empty` };
    const exactMatches = candidates.filter((c) => c.normalizedNames.some((n) => n === normQuery));
    if (exactMatches.length === 1)
        return { id: exactMatches[0].id };
    if (exactMatches.length > 1) {
        return {
            error: `Ambiguous ${entityLabel} "${query}" matched multiple records (${exactMatches.map((m) => m.displayName).slice(0, 3).join(", ")})`,
        };
    }
    const likeMatches = candidates.filter((c) => c.normalizedNames.some((n) => n.includes(normQuery)));
    if (likeMatches.length === 1)
        return { id: likeMatches[0].id };
    if (likeMatches.length > 1) {
        return {
            error: `Ambiguous ${entityLabel} "${query}" matched multiple records (${likeMatches.map((m) => m.displayName).slice(0, 3).join(", ")})`,
        };
    }
    return { error: `${entityLabel} "${query}" not found` };
}
function getCellText(cell) {
    const val = cell.value;
    if (val === null || val === undefined)
        return "";
    if (typeof val === "object") {
        if ("text" in val && typeof val.text === "string") {
            return val.text.trim();
        }
        if ("richText" in val && Array.isArray(val.richText)) {
            return val.richText.map((r) => r.text ?? "").join("").trim();
        }
        if ("result" in val && val.result !== undefined) {
            return String(val.result).trim();
        }
        if ("hyperlink" in val && typeof val.hyperlink === "string") {
            return val.hyperlink.trim();
        }
    }
    return String(val).trim();
}
function parseYesNo(raw, defaultVal) {
    const norm = raw.trim().toLowerCase();
    if (!norm)
        return { value: defaultVal, valid: true };
    if (["yes", "y", "true", "1", "نعم"].includes(norm))
        return { value: true, valid: true };
    if (["no", "n", "false", "0", "لا"].includes(norm))
        return { value: false, valid: true };
    return { value: defaultVal, valid: false };
}
function parseNonNegativeInt(raw, defaultVal) {
    const trimmed = raw.trim();
    if (!trimmed)
        return { value: defaultVal, valid: true };
    const num = Number(trimmed);
    if (!Number.isInteger(num) || num < 0)
        return { value: defaultVal, valid: false };
    return { value: num, valid: true };
}
function parseNonNegativeDecimal(raw) {
    const trimmed = raw.trim();
    if (!trimmed)
        return { value: "0.00", num: 0, valid: false };
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
        const num = Number(trimmed);
        if (!Number.isFinite(num) || num < 0)
            return { value: "0.00", num: 0, valid: false };
        return { value: num.toFixed(2), num, valid: true };
    }
    return { value: Number(trimmed).toFixed(2), num: Number(trimmed), valid: true };
}
function isValidHttpUrl(url) {
    return /^https?:\/\/.+/i.test(url.trim());
}
function findWorksheet(wb, targetName) {
    const norm = targetName.trim().toLowerCase();
    return wb.worksheets.find((ws) => ws.name.trim().toLowerCase() === norm);
}
function readSheetRows(worksheet) {
    if (!worksheet)
        return { headers: [], rows: [] };
    const headerRow = worksheet.getRow(1);
    const headers = [];
    headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        headers[colNumber] = getCellText(cell).toLowerCase();
    });
    const rows = [];
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        if (rowNumber === 1)
            return;
        const data = {};
        let hasAnyValue = false;
        headers.forEach((header, colNumber) => {
            if (!header)
                return;
            const text = getCellText(row.getCell(colNumber));
            data[header] = text;
            if (text !== "")
                hasAnyValue = true;
        });
        if (hasAnyValue) {
            rows.push({ rowNumber, data });
        }
    });
    return { headers, rows };
}
/**
 * Generates an Excel (.xlsx) import template populated with live tenant Lookups.
 */
async function generateProductImportTemplateBuffer(db, lang) {
    const [allCategories, allBrands, allDiscounts, allFlashDiscounts, allTaxes, allCustomLabels, allWarranties, allSizeCharts, allValues,] = await Promise.all([
        db.select({ id: schema_1.categories.id, name: schema_1.categories.name, category_id: schema_1.categories.category_id }).from(schema_1.categories),
        db.select({ id: schema_1.brands.id, name: schema_1.brands.name }).from(schema_1.brands),
        db.select({ id: schema_1.discounts.id, name: schema_1.discounts.name }).from(schema_1.discounts).where((0, drizzle_orm_1.eq)(schema_1.discounts.status, true)),
        db.select({ id: schema_1.flashDiscounts.id, name: schema_1.flashDiscounts.name }).from(schema_1.flashDiscounts).where((0, drizzle_orm_1.eq)(schema_1.flashDiscounts.status, true)),
        db.select({ id: schema_1.taxes.id, name: schema_1.taxes.name }).from(schema_1.taxes).where((0, drizzle_orm_1.eq)(schema_1.taxes.status, true)),
        db.select({ id: schema_1.customLabels.id, name: schema_1.customLabels.name }).from(schema_1.customLabels).where((0, drizzle_orm_1.eq)(schema_1.customLabels.status, true)),
        db.select({ id: schema_1.warranties.id, text: schema_1.warranties.text }).from(schema_1.warranties),
        db.select({ id: schema_1.sizeCharts.id, name: schema_1.sizeCharts.name }).from(schema_1.sizeCharts),
        db.select({ id: schema_1.values.id, name: schema_1.values.name, value: schema_1.values.value }).from(schema_1.values),
    ]);
    const parentCats = allCategories.filter((c) => !c.category_id);
    const subCats = allCategories.filter((c) => Boolean(c.category_id));
    const categoryLookupNames = (parentCats.length > 0 ? parentCats : allCategories)
        .map((c) => getPreferredName(c.name, lang))
        .filter(Boolean);
    const subCategoryLookupNames = subCats.map((c) => getPreferredName(c.name, lang)).filter(Boolean);
    const brandLookupNames = allBrands.map((b) => b.name).filter(Boolean);
    const discountLookupNames = allDiscounts.map((d) => getPreferredName(d.name, lang)).filter(Boolean);
    const flashDiscountLookupNames = allFlashDiscounts.map((fd) => getPreferredName(fd.name, lang)).filter(Boolean);
    const taxLookupNames = allTaxes.map((t) => getPreferredName(t.name, lang)).filter(Boolean);
    const customLabelLookupNames = allCustomLabels.map((cl) => getPreferredName(cl.name, lang)).filter(Boolean);
    const warrantyLookupNames = allWarranties.map((w) => getPreferredName(w.text, lang)).filter(Boolean);
    const sizeChartLookupNames = allSizeCharts.map((sc) => getPreferredName(sc.name, lang)).filter(Boolean);
    const valueLookupNames = allValues
        .map((v) => getPreferredName(v.name, lang) || v.value || "")
        .filter(Boolean);
    const wb = new exceljs_1.default.Workbook();
    wb.creator = "WegoStores SubAdmin";
    wb.created = new Date();
    const orangeFill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC55A11" } };
    const blueFill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E78" } };
    const headerFont = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    // 1. Instructions sheet
    const instSheet = wb.addWorksheet("Instructions");
    instSheet.getColumn(1).width = 110;
    const instructionsLines = [
        "Products Bulk Import Template",
        "",
        "How to use:",
        "1. Fill the Products sheet (one row per product).",
        "2. (Optional) Fill the Variants sheet (one row per product variant/combination).",
        "3. (Optional) Fill the PriceTiers sheet (one row per wholesale quantity tier).",
        "4. Upload the .xlsx file with mode=validate to preview & check errors, then mode=commit to import.",
        "   Nothing is saved if any row has an error.",
        "",
        "Rules:",
        "• Use names, NOT IDs. Names are matched using LIKE '%...%' (ignoring case, extra spaces, Arabic diacritics, and أ/إ/آ, ى/ي, ة/ه).",
        "• Required columns have an ORANGE header: Products: category, name_ar, price, image. Variants: product, values. PriceTiers: product, quantity, price.",
        "• Optional columns have a BLUE header.",
        "• Rows that already exist (same category + product name) are skipped and listed in 'skipped'.",
        "• Duplicate category + product name within the same Excel file is an error.",
        "• Images must be valid URLs starting with http:// or https://. For gallery, separate multiple URLs with commas.",
        "• yes / no columns: related_stock, published, is_featured, today_deal, free_shipping.",
        "• stock_status allowed values: show | hide | specific (default: show). If specific, specific_stock must be > 0.",
        "• Limits: .xlsx files only, max 5 MB, max 500 rows per sheet.",
        "• Available dropdown values are stored in the hidden Lookups sheet (right-click any sheet tab -> Unhide).",
        "",
        "تعليمات مختصرة:",
        "• اكتب الأسماء وليس الـ IDs (البحث يتم بـ LIKE '%...%' مع تجاهل التشكيل وحروف أ/إ/آ و ى/ي و ة/ه).",
        "• الأعمدة الإجبارية لونها برتقالي، والأعمدة الاختيارية لونها أزرق.",
        "• الصور يجب أن تكون روابط تبدأ بـ http:// أو https://.",
        "• المنتجات الموجودة بالفعل في نفس القسم يتم تخطيها ولا تتكرر.",
    ];
    instructionsLines.forEach((line, idx) => {
        const cell = instSheet.getCell(idx + 1, 1);
        cell.value = line;
        if (idx === 0) {
            cell.font = { bold: true, size: 14, color: { argb: "FF1F4E78" } };
        }
        else if (["How to use:", "Rules:", "تعليمات مختصرة:"].includes(line)) {
            cell.font = { bold: true, size: 12, color: { argb: "FFC55A11" } };
        }
    });
    // 2. Products sheet
    const productsSheet = wb.addWorksheet("Products", { views: [{ state: "frozen", ySplit: 1 }] });
    const productColumns = [
        { key: "category", width: 22, required: true, comment: "Required. Existing category name (matched by LIKE '%...%')." },
        { key: "sub_category", width: 22, required: false, comment: "Optional. Existing sub-category name under the category." },
        { key: "name_ar", width: 28, required: true, comment: "Required. Product Arabic name (primary language)." },
        { key: "name_en", width: 28, required: false, comment: "Optional. Product English name." },
        { key: "description_ar", width: 34, required: false, comment: "Optional. Arabic description." },
        { key: "description_en", width: 34, required: false, comment: "Optional. English description." },
        { key: "price", width: 14, required: true, comment: "Required. Product price >= 0, e.g. 150 or 150.50." },
        { key: "stock", width: 12, required: false, comment: "Optional. Whole number >= 0. Default: 0." },
        { key: "stock_status", width: 15, required: false, comment: "Optional. show, hide, specific. Default: show." },
        { key: "specific_stock", width: 16, required: false, comment: "Required (> 0) only when stock_status is specific." },
        { key: "related_stock", width: 14, required: false, comment: "Optional. yes or no. Default: yes." },
        { key: "image", width: 36, required: true, comment: "Required. Main image URL starting with http:// or https://." },
        { key: "gallery", width: 38, required: false, comment: "Optional. Comma-separated image URLs." },
        { key: "brand", width: 20, required: false, comment: "Optional. Existing brand name." },
        { key: "discount", width: 20, required: false, comment: "Optional. Existing active discount name." },
        { key: "flash_discount", width: 20, required: false, comment: "Optional. Existing active flash discount name." },
        { key: "tax", width: 18, required: false, comment: "Optional. Existing active tax name." },
        { key: "custom_label", width: 20, required: false, comment: "Optional. Existing active custom label name." },
        { key: "warranty", width: 22, required: false, comment: "Optional. Existing warranty text." },
        { key: "warrantly_note", width: 26, required: false, comment: "Optional. Warranty note." },
        { key: "size_chart", width: 20, required: false, comment: "Optional. Existing size chart name." },
        { key: "published", width: 12, required: false, comment: "Optional. yes or no. Default: yes." },
        { key: "is_featured", width: 13, required: false, comment: "Optional. yes or no. Default: no." },
        { key: "today_deal", width: 13, required: false, comment: "Optional. yes or no. Default: no." },
        { key: "free_shipping", width: 14, required: false, comment: "Optional. yes or no. Default: no." },
        { key: "shipping_days", width: 15, required: false, comment: "Optional. Whole number >= 0. Default: 0." },
        { key: "recommended_products", width: 30, required: false, comment: "Optional. Comma-separated existing product names." },
    ];
    productsSheet.columns = productColumns.map((c) => ({ header: c.key, key: c.key, width: c.width }));
    productColumns.forEach((col, idx) => {
        const cell = productsSheet.getCell(1, idx + 1);
        cell.fill = col.required ? orangeFill : blueFill;
        cell.font = headerFont;
        cell.alignment = { vertical: "middle", horizontal: "center" };
        cell.note = col.comment;
    });
    // 3. Variants sheet
    const variantsSheet = wb.addWorksheet("Variants", { views: [{ state: "frozen", ySplit: 1 }] });
    const variantColumns = [
        { key: "product", width: 28, required: true, comment: "Required. Product name_ar (or name_en) from Products sheet." },
        { key: "values", width: 30, required: true, comment: "Required. Comma-separated attribute value names (e.g. Red, XL)." },
        { key: "sku", width: 18, required: false, comment: "Optional. Variant SKU." },
        { key: "quantity", width: 12, required: false, comment: "Optional. Whole number >= 0. Default: 1." },
        { key: "price", width: 14, required: false, comment: "Optional. Variant price >= 0. Default: 0." },
        { key: "image", width: 36, required: false, comment: "Optional. Variant image URL starting with http:// or https://." },
    ];
    variantsSheet.columns = variantColumns.map((c) => ({ header: c.key, key: c.key, width: c.width }));
    variantColumns.forEach((col, idx) => {
        const cell = variantsSheet.getCell(1, idx + 1);
        cell.fill = col.required ? orangeFill : blueFill;
        cell.font = headerFont;
        cell.alignment = { vertical: "middle", horizontal: "center" };
        cell.note = col.comment;
    });
    // 4. PriceTiers sheet
    const tiersSheet = wb.addWorksheet("PriceTiers", { views: [{ state: "frozen", ySplit: 1 }] });
    const tierColumns = [
        { key: "product", width: 28, required: true, comment: "Required. Product name_ar (or name_en) from Products sheet." },
        { key: "variant_sku", width: 20, required: false, comment: "Optional. Variant SKU from Variants sheet; leave empty for product-level tier." },
        { key: "quantity", width: 14, required: true, comment: "Required. Minimum quantity >= 1." },
        { key: "price", width: 14, required: true, comment: "Required. Tier price >= 0." },
    ];
    tiersSheet.columns = tierColumns.map((c) => ({ header: c.key, key: c.key, width: c.width }));
    tierColumns.forEach((col, idx) => {
        const cell = tiersSheet.getCell(1, idx + 1);
        cell.fill = col.required ? orangeFill : blueFill;
        cell.font = headerFont;
        cell.alignment = { vertical: "middle", horizontal: "center" };
        cell.note = col.comment;
    });
    // 5. Lookups sheet (hidden)
    const lookupsSheet = wb.addWorksheet("Lookups", { state: "hidden" });
    const lookupLists = [
        { header: "categories", colLetter: "A", items: categoryLookupNames, targetCol: "A" },
        { header: "sub_categories", colLetter: "B", items: subCategoryLookupNames, targetCol: "B" },
        { header: "brands", colLetter: "C", items: brandLookupNames, targetCol: "N" },
        { header: "discounts", colLetter: "D", items: discountLookupNames, targetCol: "O" },
        { header: "flash_discounts", colLetter: "E", items: flashDiscountLookupNames, targetCol: "P" },
        { header: "taxes", colLetter: "F", items: taxLookupNames, targetCol: "Q" },
        { header: "custom_labels", colLetter: "G", items: customLabelLookupNames, targetCol: "R" },
        { header: "warranties", colLetter: "H", items: warrantyLookupNames, targetCol: "S" },
        { header: "size_charts", colLetter: "I", items: sizeChartLookupNames, targetCol: "U" },
        { header: "attribute_values", colLetter: "J", items: valueLookupNames },
    ];
    lookupLists.forEach((list, colIdx) => {
        const colNum = colIdx + 1;
        lookupsSheet.getColumn(colNum).width = 24;
        const hCell = lookupsSheet.getCell(1, colNum);
        hCell.value = list.header;
        hCell.font = { bold: true };
        list.items.forEach((val, rowIdx) => {
            lookupsSheet.getCell(rowIdx + 2, colNum).value = val;
        });
        if (list.targetCol && list.items.length > 0) {
            const formula = `=Lookups!$${list.colLetter}$2:$${list.colLetter}$${list.items.length + 1}`;
            for (let r = 2; r <= 501; r++) {
                productsSheet.getCell(`${list.targetCol}${r}`).dataValidation = {
                    type: "list",
                    allowBlank: true,
                    formulae: [formula],
                };
            }
        }
    });
    // Add static enum dropdowns on Products sheet
    for (let r = 2; r <= 501; r++) {
        productsSheet.getCell(`I${r}`).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: ['"show,hide,specific"'],
        };
        for (const ynCol of ["K", "V", "W", "X", "Y"]) {
            productsSheet.getCell(`${ynCol}${r}`).dataValidation = {
                type: "list",
                allowBlank: true,
                formulae: ['"yes,no"'],
            };
        }
    }
    const out = await wb.xlsx.writeBuffer();
    return Buffer.from(out);
}
/**
 * Strips worksheet comment/vmlDrawing relationships that trigger an ExcelJS v4.4.0 bug
 * ("Cannot read properties of undefined (reading 'comments')") when comment XML paths
 * or targets don't match ExcelJS's hardcoded `../comments<N>.xml` pattern.
 */
async function sanitizeXlsxBuffer(fileBuffer) {
    const zip = await jszip_1.default.loadAsync(fileBuffer);
    const relsFiles = Object.keys(zip.files).filter((name) => /^xl\/worksheets\/_rels\/sheet\d+\.xml\.rels$/i.test(name));
    let modified = false;
    for (const relsPath of relsFiles) {
        const file = zip.file(relsPath);
        if (!file)
            continue;
        const xml = await file.async("string");
        const cleaned = xml.replace(/<Relationship\b[^>]*Type=["'][^"']*\/(comments|threadedComment|vmlDrawing)["'][^>]*\/?>(\s*<\/Relationship>)?/gi, "");
        if (cleaned !== xml) {
            zip.file(relsPath, cleaned);
            modified = true;
        }
    }
    if (!modified)
        return fileBuffer;
    return zip.generateAsync({ type: "nodebuffer" });
}
/**
 * Parses, validates (with LIKE '%...%' name resolution), and optionally commits bulk products from an .xlsx buffer.
 */
async function importProductsFromExcel(db, fileBuffer, mode = "commit") {
    const wb = new exceljs_1.default.Workbook();
    try {
        const sanitizedBuffer = await sanitizeXlsxBuffer(fileBuffer);
        await wb.xlsx.load(sanitizedBuffer);
    }
    catch (err) {
        console.error("[importProductsFromExcel] Failed to load .xlsx:", err);
        const reason = err?.message ? `: ${err.message}` : "";
        throw new Errors_1.BadRequest(`Invalid or corrupted .xlsx Excel file${reason}`);
    }
    const productsSheet = findWorksheet(wb, "Products");
    if (!productsSheet) {
        throw new Errors_1.BadRequest('Excel file must contain a "Products" sheet');
    }
    const { rows: productRows } = readSheetRows(productsSheet);
    const { rows: variantRows } = readSheetRows(findWorksheet(wb, "Variants"));
    const { rows: tierRows } = readSheetRows(findWorksheet(wb, "PriceTiers"));
    if (productRows.length === 0) {
        throw new Errors_1.BadRequest('The "Products" sheet has no data rows');
    }
    if (productRows.length > MAX_ROWS_PER_SHEET ||
        variantRows.length > MAX_ROWS_PER_SHEET ||
        tierRows.length > MAX_ROWS_PER_SHEET) {
        throw new Errors_1.BadRequest(`Each sheet can contain at most ${MAX_ROWS_PER_SHEET} rows`);
    }
    // Load lookup tables once
    const [allCategories, allBrands, allDiscounts, allFlashDiscounts, allTaxes, allCustomLabels, allWarranties, allSizeCharts, allAttributes, allValues, allActiveLangs, existingProducts,] = await Promise.all([
        db.select({ id: schema_1.categories.id, name: schema_1.categories.name, category_id: schema_1.categories.category_id }).from(schema_1.categories),
        db.select({ id: schema_1.brands.id, name: schema_1.brands.name }).from(schema_1.brands),
        db.select({ id: schema_1.discounts.id, name: schema_1.discounts.name }).from(schema_1.discounts).where((0, drizzle_orm_1.eq)(schema_1.discounts.status, true)),
        db.select({ id: schema_1.flashDiscounts.id, name: schema_1.flashDiscounts.name }).from(schema_1.flashDiscounts).where((0, drizzle_orm_1.eq)(schema_1.flashDiscounts.status, true)),
        db.select({ id: schema_1.taxes.id, name: schema_1.taxes.name }).from(schema_1.taxes).where((0, drizzle_orm_1.eq)(schema_1.taxes.status, true)),
        db.select({ id: schema_1.customLabels.id, name: schema_1.customLabels.name }).from(schema_1.customLabels).where((0, drizzle_orm_1.eq)(schema_1.customLabels.status, true)),
        db.select({ id: schema_1.warranties.id, text: schema_1.warranties.text }).from(schema_1.warranties),
        db.select({ id: schema_1.sizeCharts.id, name: schema_1.sizeCharts.name }).from(schema_1.sizeCharts),
        db.select({ id: schema_1.attributes.id, name: schema_1.attributes.name }).from(schema_1.attributes),
        db.select({ id: schema_1.values.id, name: schema_1.values.name, value: schema_1.values.value }).from(schema_1.values),
        db.select({ name: schema_1.languages.name }).from(schema_1.languages).where((0, drizzle_orm_1.eq)(schema_1.languages.status, true)),
        db.select({ id: schema_1.products.id, name: schema_1.products.name, category_id: schema_1.products.category_id }).from(schema_1.products),
    ]);
    const primaryLang = allActiveLangs[0]?.name || "ar";
    const topLevelCategories = allCategories.filter((c) => !c.category_id);
    const topLevelCategoryCandidates = buildCandidates(topLevelCategories, (c) => c.name);
    const allCategoryCandidates = buildCandidates(allCategories, (c) => c.name);
    const subCategoryMapByParent = new Map();
    for (const cat of allCategories) {
        if (cat.category_id) {
            const list = subCategoryMapByParent.get(cat.category_id) ?? [];
            list.push(...buildCandidates([cat], (c) => c.name));
            subCategoryMapByParent.set(cat.category_id, list);
        }
    }
    const brandCandidates = buildCandidates(allBrands, (b) => b.name);
    const discountCandidates = buildCandidates(allDiscounts, (d) => d.name);
    const flashDiscountCandidates = buildCandidates(allFlashDiscounts, (fd) => fd.name);
    const taxCandidates = buildCandidates(allTaxes, (t) => t.name);
    const customLabelCandidates = buildCandidates(allCustomLabels, (cl) => cl.name);
    const warrantyCandidates = buildCandidates(allWarranties, (w) => w.text);
    const sizeChartCandidates = buildCandidates(allSizeCharts, (sc) => sc.name);
    const attributeCandidates = buildCandidates(allAttributes, (a) => a.name);
    const valueCandidates = buildCandidates(allValues, (v) => v.name, (v) => (v.value ? [v.value] : []));
    const existingProductCandidates = buildCandidates(existingProducts, (p) => p.name);
    // Build existing (category_id + normalized_name) set to skip duplicates
    const existingProductKeys = new Set();
    for (const ep of existingProducts) {
        for (const nm of extractAllLocalizedStrings(ep.name)) {
            existingProductKeys.add(`${ep.category_id}::${normalizeSearchText(nm)}`);
        }
    }
    const errors = [];
    const skipped = [];
    const parsedProducts = [];
    const pendingNewCategories = [];
    const pendingNewCategoryByKey = new Map();
    const pendingNewAttributes = [];
    const pendingNewAttributeByKey = new Map();
    const pendingNewValues = [];
    const pendingNewValueByKey = new Map();
    const seenFileKeys = new Set();
    const productLookupByName = new Map();
    const buildCategoryNameObj = (rawName) => {
        const trimmed = rawName.trim();
        const obj = {};
        if (allActiveLangs.length > 0) {
            for (const l of allActiveLangs) {
                obj[l.name] = trimmed;
            }
        }
        else {
            obj[primaryLang] = trimmed;
        }
        return obj;
    };
    const getOrQueueAttribute = (rawAttrName) => {
        const trimmed = (rawAttrName || "").trim();
        if (trimmed) {
            const existing = resolveByNameLike(trimmed, attributeCandidates, "Attribute");
            if (existing.id)
                return existing.id;
            const key = normalizeSearchText(trimmed);
            const queued = pendingNewAttributeByKey.get(key);
            if (queued)
                return queued;
            const id = (0, crypto_1.randomUUID)();
            const name = buildCategoryNameObj(trimmed);
            pendingNewAttributeByKey.set(key, id);
            pendingNewAttributes.push({ id, name });
            attributeCandidates.push(...buildCandidates([{ id, name }], (a) => a.name));
            return id;
        }
        // Default attribute ("Options" / "خيارات") when no explicit attribute column is provided
        for (const fallback of ["Options", "خيارات"]) {
            const existing = resolveByNameLike(fallback, attributeCandidates, "Attribute");
            if (existing.id)
                return existing.id;
        }
        const defaultKey = "__default_options__";
        const queuedDefault = pendingNewAttributeByKey.get(defaultKey);
        if (queuedDefault)
            return queuedDefault;
        const id = (0, crypto_1.randomUUID)();
        const name = { ar: "خيارات", en: "Options" };
        for (const l of allActiveLangs) {
            if (!name[l.name])
                name[l.name] = "Options";
        }
        pendingNewAttributeByKey.set(defaultKey, id);
        pendingNewAttributes.push({ id, name });
        attributeCandidates.push(...buildCandidates([{ id, name }], (a) => a.name));
        return id;
    };
    const queueNewValue = (rawValName, attributeId) => {
        const trimmed = rawValName.trim();
        const key = normalizeSearchText(trimmed);
        const queued = pendingNewValueByKey.get(key);
        if (queued)
            return queued;
        const id = (0, crypto_1.randomUUID)();
        const name = buildCategoryNameObj(trimmed);
        pendingNewValueByKey.set(key, id);
        pendingNewValues.push({ id, attribute_id: attributeId, name, value: trimmed });
        valueCandidates.push(...buildCandidates([{ id, name, value: trimmed }], (v) => v.name, (v) => [v.value]));
        return id;
    };
    const queueNewCategory = (rawName, parentId) => {
        const key = `${parentId ?? "root"}::${normalizeSearchText(rawName)}`;
        const existingId = pendingNewCategoryByKey.get(key);
        if (existingId)
            return existingId;
        const id = (0, crypto_1.randomUUID)();
        const name = buildCategoryNameObj(rawName);
        pendingNewCategoryByKey.set(key, id);
        pendingNewCategories.push({ id, name, category_id: parentId });
        const newCandidates = buildCandidates([{ id, name }], (c) => c.name);
        allCategoryCandidates.push(...newCandidates);
        if (parentId === null) {
            topLevelCategoryCandidates.push(...newCandidates);
        }
        else {
            const list = subCategoryMapByParent.get(parentId) ?? [];
            list.push(...newCandidates);
            subCategoryMapByParent.set(parentId, list);
        }
        return id;
    };
    const registerProductNameLookup = (normKey, item) => {
        if (!normKey)
            return;
        const list = productLookupByName.get(normKey) ?? [];
        if (!list.includes(item)) {
            list.push(item);
            productLookupByName.set(normKey, list);
        }
    };
    const resolveProductFromSheet = (prodRef, sheet, rowNumber) => {
        const matches = productLookupByName.get(normalizeSearchText(prodRef));
        if (!matches || matches.length === 0) {
            errors.push({
                sheet,
                row: rowNumber,
                column: "product",
                message: `Product "${prodRef}" not found in Products sheet (or was skipped)`,
            });
            return null;
        }
        if (matches.length > 1) {
            errors.push({
                sheet,
                row: rowNumber,
                column: "product",
                message: `Ambiguous product "${prodRef}" appears multiple times in Products sheet`,
            });
            return null;
        }
        return matches[0];
    };
    for (const { rowNumber, data } of productRows) {
        const categoryInput = data.category || "";
        const nameAr = data.name_ar || data.name || "";
        const nameEn = data.name_en || "";
        if (!categoryInput) {
            errors.push({ sheet: "Products", row: rowNumber, column: "category", message: "Category is required" });
        }
        if (!nameAr && !nameEn) {
            errors.push({ sheet: "Products", row: rowNumber, column: "name_ar", message: "Product name (name_ar) is required" });
        }
        let catResolved = {};
        if (categoryInput) {
            catResolved = resolveByNameLike(categoryInput, topLevelCategoryCandidates, "Category");
            if (catResolved.error && catResolved.error.endsWith("not found")) {
                catResolved = resolveByNameLike(categoryInput, allCategoryCandidates, "Category");
            }
            if (catResolved.error && catResolved.error.endsWith("not found")) {
                catResolved = { id: queueNewCategory(categoryInput, null) };
            }
        }
        if (categoryInput && catResolved.error) {
            errors.push({ sheet: "Products", row: rowNumber, column: "category", message: catResolved.error });
        }
        const primaryName = nameAr || nameEn;
        const normPrimary = normalizeSearchText(primaryName);
        const normEn = nameEn ? normalizeSearchText(nameEn) : "";
        // Duplicate check within file & existing DB
        if (catResolved.id && normPrimary) {
            const fileKey = `${catResolved.id}::${normPrimary}`;
            if (seenFileKeys.has(fileKey)) {
                errors.push({
                    sheet: "Products",
                    row: rowNumber,
                    column: "name_ar",
                    message: `Duplicate product "${primaryName}" in the same category inside Excel file`,
                });
                continue;
            }
            seenFileKeys.add(fileKey);
            const isAlreadyInDb = existingProductKeys.has(fileKey) ||
                (normEn ? existingProductKeys.has(`${catResolved.id}::${normEn}`) : false);
            if (isAlreadyInDb) {
                skipped.push({
                    row: rowNumber,
                    category: categoryInput,
                    name: primaryName,
                    reason: "Product already exists in this category",
                });
                continue;
            }
        }
        // Sub-category lookup (scoped to resolved category; auto-created if not found)
        let subCategoryId = null;
        if (data.sub_category && catResolved.id) {
            const subCandidates = subCategoryMapByParent.get(catResolved.id) ?? [];
            const subRes = resolveByNameLike(data.sub_category, subCandidates, "Sub-category");
            if (subRes.error && subRes.error.endsWith("not found")) {
                subCategoryId = queueNewCategory(data.sub_category, catResolved.id);
            }
            else if (subRes.error) {
                errors.push({ sheet: "Products", row: rowNumber, column: "sub_category", message: subRes.error });
            }
            else {
                subCategoryId = subRes.id ?? null;
            }
        }
        // Optional relational lookups
        const resolveOptional = (rawVal, candidates, label, col) => {
            if (!rawVal)
                return null;
            const res = resolveByNameLike(rawVal, candidates, label);
            if (res.error) {
                errors.push({ sheet: "Products", row: rowNumber, column: col, message: res.error });
                return null;
            }
            return res.id ?? null;
        };
        const brandId = resolveOptional(data.brand, brandCandidates, "Brand", "brand");
        const discountId = resolveOptional(data.discount, discountCandidates, "Discount", "discount");
        const flashDiscountId = resolveOptional(data.flash_discount, flashDiscountCandidates, "Flash discount", "flash_discount");
        const taxId = resolveOptional(data.tax, taxCandidates, "Tax", "tax");
        const customLabelId = resolveOptional(data.custom_label, customLabelCandidates, "Custom label", "custom_label");
        const warrantyId = resolveOptional(data.warranty, warrantyCandidates, "Warranty", "warranty");
        const sizeChartId = resolveOptional(data.size_chart, sizeChartCandidates, "Size chart", "size_chart");
        // Price & Stock
        const priceRes = parseNonNegativeDecimal(data.price || "");
        if (!priceRes.valid) {
            errors.push({ sheet: "Products", row: rowNumber, column: "price", message: "Price is required and must be a number >= 0" });
        }
        const stockRes = parseNonNegativeInt(data.stock || "", 0);
        if (!stockRes.valid) {
            errors.push({ sheet: "Products", row: rowNumber, column: "stock", message: "Stock must be a whole number >= 0" });
        }
        const shippingDaysRes = parseNonNegativeInt(data.shipping_days || "", 0);
        if (!shippingDaysRes.valid) {
            errors.push({ sheet: "Products", row: rowNumber, column: "shipping_days", message: "shipping_days must be a whole number >= 0" });
        }
        const rawStockStatus = (data.stock_status || "show").toLowerCase();
        if (!["show", "hide", "specific"].includes(rawStockStatus)) {
            errors.push({ sheet: "Products", row: rowNumber, column: "stock_status", message: "stock_status must be show, hide, or specific" });
        }
        const stockStatus = (["show", "hide", "specific"].includes(rawStockStatus) ? rawStockStatus : "show");
        let specificStock = null;
        if (stockStatus === "specific") {
            const specRes = parseNonNegativeInt(data.specific_stock || "", 0);
            if (!data.specific_stock || !specRes.valid || specRes.value <= 0) {
                errors.push({
                    sheet: "Products",
                    row: rowNumber,
                    column: "specific_stock",
                    message: "specific_stock is required and must be > 0 when stock_status is specific",
                });
            }
            else {
                specificStock = specRes.value;
            }
        }
        // Booleans
        const parseBoolField = (col, def) => {
            const res = parseYesNo(data[col] || "", def);
            if (!res.valid) {
                errors.push({ sheet: "Products", row: rowNumber, column: col, message: `${col} must be yes or no` });
            }
            return res.value;
        };
        const relatedStock = parseBoolField("related_stock", true);
        const published = parseBoolField("published", true);
        const isFeatured = parseBoolField("is_featured", false);
        const todayDeal = parseBoolField("today_deal", false);
        const freeShipping = parseBoolField("free_shipping", false);
        // Image & Gallery
        const mainImage = (data.image || "").trim();
        if (!mainImage || !isValidHttpUrl(mainImage)) {
            errors.push({
                sheet: "Products",
                row: rowNumber,
                column: "image",
                message: "Main image URL is required and must start with http:// or https://",
            });
        }
        const galleryUrls = [];
        if (data.gallery) {
            const parts = data.gallery.split(",").map((s) => s.trim()).filter(Boolean);
            for (const url of parts) {
                if (!isValidHttpUrl(url)) {
                    errors.push({
                        sheet: "Products",
                        row: rowNumber,
                        column: "gallery",
                        message: `Invalid gallery image URL "${url}" (must start with http:// or https://)`,
                    });
                }
                else {
                    galleryUrls.push(url);
                }
            }
        }
        // Recommended products (comma-separated names)
        const recommIds = [];
        if (data.recommended_products) {
            const parts = data.recommended_products.split(",").map((s) => s.trim()).filter(Boolean);
            for (const prodName of parts) {
                const res = resolveByNameLike(prodName, existingProductCandidates, "Recommended product");
                if (res.error) {
                    errors.push({ sheet: "Products", row: rowNumber, column: "recommended_products", message: res.error });
                }
                else if (res.id) {
                    recommIds.push(res.id);
                }
            }
        }
        // Build multilingual name & description (supports name_ar, name_en, and any extra name_<lang> columns)
        const nameObj = {};
        if (nameAr)
            nameObj[primaryLang === "en" ? "ar" : primaryLang] = nameAr;
        if (nameEn)
            nameObj.en = nameEn;
        for (const [colKey, colVal] of Object.entries(data)) {
            if (colKey.startsWith("name_") && colVal) {
                const langCode = colKey.slice("name_".length).trim();
                if (langCode && !nameObj[langCode]) {
                    nameObj[langCode] = colVal;
                }
            }
        }
        if (Object.keys(nameObj).length === 0 && primaryName) {
            nameObj[primaryLang] = primaryName;
        }
        const descAr = data.description_ar || "";
        const descEn = data.description_en || "";
        const descObjCandidate = {};
        if (descAr)
            descObjCandidate.ar = descAr;
        if (descEn)
            descObjCandidate.en = descEn;
        for (const [colKey, colVal] of Object.entries(data)) {
            if (colKey.startsWith("description_") && colVal) {
                const langCode = colKey.slice("description_".length).trim();
                if (langCode && !descObjCandidate[langCode]) {
                    descObjCandidate[langCode] = colVal;
                }
            }
        }
        const descObj = Object.keys(descObjCandidate).length > 0 ? descObjCandidate : null;
        const parsedItem = {
            row: rowNumber,
            name: nameObj,
            description: descObj,
            category_id: catResolved.id || "",
            sub_category_id: subCategoryId,
            brand_id: brandId,
            discount_id: discountId,
            flash_discount_id: flashDiscountId,
            tax_id: taxId,
            custom_label_id: customLabelId,
            warrantly_id: warrantyId,
            warrantly_note: data.warrantly_note || null,
            size_chart_id: sizeChartId,
            today_deal: todayDeal,
            free_shipping: freeShipping,
            shipping_days: shippingDaysRes.value,
            stock: stockRes.value,
            price: priceRes.value,
            published,
            is_featured: isFeatured,
            recomm_products_ids: Array.from(new Set(recommIds)),
            related_stock: relatedStock,
            stock_status: stockStatus,
            specific_stock: specificStock,
            image: mainImage,
            gallery: galleryUrls,
            price_tiers: [],
            variants: [],
        };
        parsedProducts.push(parsedItem);
        registerProductNameLookup(normPrimary, parsedItem);
        registerProductNameLookup(normEn, parsedItem);
    }
    // Parse Variants sheet
    const variantsBySku = new Map();
    for (const { rowNumber, data } of variantRows) {
        const prodRef = data.product || "";
        if (!prodRef) {
            errors.push({ sheet: "Variants", row: rowNumber, column: "product", message: "Product name is required" });
            continue;
        }
        const targetProduct = resolveProductFromSheet(prodRef, "Variants", rowNumber);
        if (!targetProduct)
            continue;
        const rawValues = data.values || "";
        if (!rawValues) {
            errors.push({ sheet: "Variants", row: rowNumber, column: "values", message: "Variant values are required" });
            continue;
        }
        const valueParts = rawValues.split(",").map((s) => s.trim()).filter(Boolean);
        const rowAttributeName = (data.attribute || "").trim();
        const valueIds = [];
        for (const valName of valueParts) {
            const res = resolveByNameLike(valName, valueCandidates, "Attribute value");
            if (res.error && res.error.endsWith("not found")) {
                const attrId = getOrQueueAttribute(rowAttributeName || undefined);
                valueIds.push(queueNewValue(valName, attrId));
            }
            else if (res.error) {
                errors.push({ sheet: "Variants", row: rowNumber, column: "values", message: res.error });
            }
            else if (res.id) {
                valueIds.push(res.id);
            }
        }
        const uniqueValueIds = Array.from(new Set(valueIds));
        const qtyRes = parseNonNegativeInt(data.quantity || "", 1);
        if (!qtyRes.valid) {
            errors.push({ sheet: "Variants", row: rowNumber, column: "quantity", message: "Quantity must be a whole number >= 0" });
        }
        const priceRes = data.price ? parseNonNegativeDecimal(data.price) : { value: "0.00", num: 0, valid: true };
        if (!priceRes.valid) {
            errors.push({ sheet: "Variants", row: rowNumber, column: "price", message: "Price must be >= 0" });
        }
        const varImg = (data.image || "").trim();
        if (varImg && !isValidHttpUrl(varImg)) {
            errors.push({ sheet: "Variants", row: rowNumber, column: "image", message: "Variant image must start with http:// or https://" });
        }
        const sku = (data.sku || "").trim() || null;
        const skuKey = sku ? `${targetProduct.row}::${sku.toLowerCase()}` : null;
        if (skuKey && variantsBySku.has(skuKey)) {
            errors.push({
                sheet: "Variants",
                row: rowNumber,
                column: "sku",
                message: `Duplicate variant SKU "${sku}" for product "${prodRef}"`,
            });
        }
        const variantItem = {
            row: rowNumber,
            productKey: normalizeSearchText(prodRef),
            value_ids: uniqueValueIds,
            sku,
            quantity: qtyRes.value,
            price: priceRes.value,
            image: varImg || null,
            price_tiers: [],
        };
        targetProduct.variants.push(variantItem);
        if (skuKey) {
            variantsBySku.set(skuKey, variantItem);
        }
    }
    // Parse PriceTiers sheet
    for (const { rowNumber, data } of tierRows) {
        const prodRef = data.product || "";
        if (!prodRef) {
            errors.push({ sheet: "PriceTiers", row: rowNumber, column: "product", message: "Product name is required" });
            continue;
        }
        const targetProduct = resolveProductFromSheet(prodRef, "PriceTiers", rowNumber);
        if (!targetProduct)
            continue;
        const qtyRes = parseNonNegativeInt(data.quantity || "", 0);
        if (!data.quantity || !qtyRes.valid || qtyRes.value < 1) {
            errors.push({ sheet: "PriceTiers", row: rowNumber, column: "quantity", message: "Tier quantity must be >= 1" });
        }
        const priceRes = parseNonNegativeDecimal(data.price || "");
        if (!priceRes.valid) {
            errors.push({ sheet: "PriceTiers", row: rowNumber, column: "price", message: "Tier price is required and must be >= 0" });
        }
        const variantSku = (data.variant_sku || "").trim();
        if (variantSku) {
            const targetVariant = variantsBySku.get(`${targetProduct.row}::${variantSku.toLowerCase()}`);
            if (!targetVariant) {
                errors.push({
                    sheet: "PriceTiers",
                    row: rowNumber,
                    column: "variant_sku",
                    message: `Variant SKU "${variantSku}" not found for product "${prodRef}"`,
                });
            }
            else if (targetVariant.price_tiers.some((t) => t.quantity === qtyRes.value)) {
                errors.push({
                    sheet: "PriceTiers",
                    row: rowNumber,
                    column: "quantity",
                    message: `Duplicate tier quantity ${qtyRes.value} for variant SKU "${variantSku}"`,
                });
            }
            else {
                targetVariant.price_tiers.push({ quantity: qtyRes.value, price: priceRes.value });
            }
        }
        else if (targetProduct.price_tiers.some((t) => t.quantity === qtyRes.value)) {
            errors.push({
                sheet: "PriceTiers",
                row: rowNumber,
                column: "quantity",
                message: `Duplicate tier quantity ${qtyRes.value} for product "${prodRef}"`,
            });
        }
        else {
            targetProduct.price_tiers.push({ quantity: qtyRes.value, price: priceRes.value });
        }
    }
    const valid = errors.length === 0;
    const preview = parsedProducts.map((p) => ({
        row: p.row,
        name: p.name,
        category_id: p.category_id,
        price: p.price,
        stock: p.stock,
        variantsCount: p.variants.length,
        priceTiersCount: p.price_tiers.length + p.variants.reduce((acc, v) => acc + v.price_tiers.length, 0),
    }));
    if (!valid || mode === "validate") {
        return {
            valid,
            mode,
            summary: {
                totalRows: productRows.length,
                validCount: parsedProducts.length,
                createdCount: 0,
                skippedCount: skipped.length,
                errorCount: errors.length,
            },
            preview,
            createdCategories: [],
            createdAttributes: [],
            createdValues: [],
            createdProducts: [],
            skipped,
            errors,
        };
    }
    // Commit all new categories, attributes/values, and valid products inside a single transaction
    const createdProducts = [];
    await db.transaction(async (tx) => {
        const rootNewCategories = pendingNewCategories.filter((c) => !c.category_id);
        const childNewCategories = pendingNewCategories.filter((c) => !!c.category_id);
        for (const cat of [...rootNewCategories, ...childNewCategories]) {
            await tx.insert(schema_1.categories).values({
                id: cat.id,
                name: cat.name,
                category_id: cat.category_id,
            });
        }
        for (const attr of pendingNewAttributes) {
            await tx.insert(schema_1.attributes).values({
                id: attr.id,
                name: attr.name,
            });
        }
        for (const val of pendingNewValues) {
            await tx.insert(schema_1.values).values({
                id: val.id,
                attribute_id: val.attribute_id,
                name: val.name,
                value: val.value,
            });
        }
        for (const item of parsedProducts) {
            const productId = (0, crypto_1.randomUUID)();
            await tx.insert(schema_1.products).values({
                id: productId,
                name: item.name,
                description: item.description,
                category_id: item.category_id,
                sub_category_id: item.sub_category_id,
                brand_id: item.brand_id,
                discount_id: item.discount_id,
                flash_discount_id: item.flash_discount_id,
                tax_id: item.tax_id,
                custom_label_id: item.custom_label_id,
                warrantly_id: item.warrantly_id,
                warrantly_note: item.warrantly_note,
                size_chart_id: item.size_chart_id,
                today_deal: item.today_deal,
                free_shipping: item.free_shipping,
                shipping_days: item.shipping_days,
                stock: item.stock,
                price: item.price,
                published: item.published,
                seller_count: 0,
                is_featured: item.is_featured,
                recomm_products_ids: item.recomm_products_ids,
                related_stock: item.related_stock,
                stock_status: item.stock_status,
                specific_stock: item.specific_stock,
                image: item.image,
                gallery: item.gallery,
            });
            if (item.price_tiers.length > 0) {
                await tx.insert(schema_1.productPriceTiers).values(item.price_tiers.map((t) => ({
                    product_id: productId,
                    product_value_id: null,
                    quantity: t.quantity,
                    price: t.price,
                })));
            }
            for (const v of item.variants) {
                const variantId = (0, crypto_1.randomUUID)();
                await tx.insert(schema_1.productValues).values({
                    id: variantId,
                    product_id: productId,
                    value_ids: v.value_ids,
                    sku: v.sku,
                    quantity: v.quantity,
                    price: v.price,
                    image: v.image,
                });
                if (v.price_tiers.length > 0) {
                    await tx.insert(schema_1.productPriceTiers).values(v.price_tiers.map((t) => ({
                        product_id: productId,
                        product_value_id: variantId,
                        quantity: t.quantity,
                        price: t.price,
                    })));
                }
            }
            createdProducts.push({ id: productId, name: item.name, row: item.row });
        }
    });
    return {
        valid: true,
        mode: "commit",
        summary: {
            totalRows: productRows.length,
            validCount: parsedProducts.length,
            createdCount: createdProducts.length,
            skippedCount: skipped.length,
            errorCount: 0,
        },
        preview,
        createdCategories: pendingNewCategories,
        createdAttributes: pendingNewAttributes,
        createdValues: pendingNewValues,
        createdProducts,
        skipped,
        errors: [],
    };
}
