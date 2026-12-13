"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_COLOR_VALUES = exports.DEFAULT_COLOR_ATTRIBUTE_NAME = void 0;
exports.ensureDefaultColorAttribute = ensureDefaultColorAttribute;
const crypto_1 = __importDefault(require("crypto"));
exports.DEFAULT_COLOR_ATTRIBUTE_NAME = {
    ar: "اللون",
    en: "Color",
};
exports.DEFAULT_COLOR_VALUES = [
    { ar: "أبيض عتيق", en: "AntiqueWhite", code: "#FAEBD7" },
    { ar: "فضي", en: "Silver", code: "#C0C0C0" },
    { ar: "وردي ضبابي", en: "MistyRose", code: "#FFE4E1" },
    { ar: "رمادي أردوازي", en: "SlateGray", code: "#708090" },
    { ar: "رمادي", en: "Gray", code: "#808080" },
    { ar: "كتاني", en: "Linen", code: "#FAF0E6" },
    { ar: "أسود", en: "Black", code: "#000000" },
    { ar: "رمادي داكن", en: "DarkGray", code: "#A9A9A9" },
    { ar: "رمادي أردوازي داكن", en: "DarkSlateGray", code: "#2F4F4F" },
    { ar: "رمادي باهت", en: "DimGray", code: "#696969" },
    { ar: "رمادي فاتح", en: "LightGrey", code: "#D3D3D3" },
    { ar: "رمادي أردوازي فاتح", en: "LightSlateGray", code: "#778899" },
    { ar: "عاجي", en: "Ivory", code: "#FFFFF0" },
    { ar: "رمادي جينزبورو", en: "Gainsboro", code: "#DCDCDC" },
    { ar: "خزامى محمر", en: "LavenderBlush", code: "#FFF0F5" },
    { ar: "بني", en: "Brown", code: "#A52A2A" },
    { ar: "دانتيل قديم", en: "OldLace", code: "#FDF5E6" },
    { ar: "كستنائي", en: "Maroon", code: "#800000" },
    { ar: "بيج", en: "Beige", code: "#F5F5DC" },
    { ar: "صدفي", en: "Seashell", code: "#FFF5EE" },
    { ar: "أبيض زهري", en: "FloralWhite", code: "#FFFAF0" },
    { ar: "أبيض", en: "White", code: "#FFFFFF" },
    { ar: "أزرق أليس", en: "AliceBlue", code: "#F0F8FF" },
    { ar: "كريم النعناع", en: "MintCream", code: "#F5FFFA" },
    { ar: "أبيض شبحي", en: "GhostWhite", code: "#F8F8FF" },
    { ar: "ثلجي", en: "Snow", code: "#FFFAFA" },
    { ar: "ندى العسل", en: "Honeydew", code: "#F0FFF0" },
    { ar: "بني محروق (سيينا)", en: "Sienna", code: "#A0522D" },
    { ar: "أزرق سماوي صافي (لازوردي)", en: "Azure", code: "#F0FFFF" },
    { ar: "دخاني أبيض", en: "WhiteSmoke", code: "#F5F5F5" },
    { ar: "بني بيرو", en: "Peru", code: "#CD853F" },
    { ar: "شوكولاتة", en: "Chocolate", code: "#D2691E" },
    { ar: "عصا الذهب", en: "Goldenrod", code: "#DAA520" },
    { ar: "حرير الذرة", en: "Cornsilk", code: "#FFF8DC" },
    { ar: "بني السرج", en: "SaddleBrown", code: "#8B4513" },
    { ar: "بيسك (بني فاتح مائل للوردي)", en: "Bisque", code: "#FFE4C4" },
    { ar: "أبيض نافاهو", en: "NavajoWhite", code: "#FFDEAD" },
    { ar: "قمحى", en: "Wheat", code: "#F5DEB3" },
    { ar: "خشبي متين", en: "BurlyWood", code: "#DEB887" },
    { ar: "كحلي", en: "Navy", code: "#000080" },
    { ar: "فيروزي متوسط", en: "MediumTurquoise", code: "#48D1CC" },
    { ar: "فيروزي", en: "Turquoise", code: "#40E0D0" },
    { ar: "أخضر بحري فاتح", en: "LightSeaGreen", code: "#20B2AA" },
    { ar: "أزرق فولاذي", en: "SteelBlue", code: "#4682B4" },
    { ar: "زبرجد", en: "Aquamarine", code: "#7FFFD4" },
    { ar: "أزرق كاديت", en: "CadetBlue", code: "#5F9EA0" },
    { ar: "أزرق فولاذي فاتح", en: "LightSteelBlue", code: "#B0C4DE" },
    { ar: "زبرجد متوسط", en: "MediumAquamarine", code: "#66CDAA" },
    { ar: "سماوي داكن", en: "DarkCyan", code: "#008B8B" },
    { ar: "أزرق مخضر (تيل)", en: "Teal", code: "#008080" },
    { ar: "أزرق ملكي", en: "RoyalBlue", code: "#4169E1" },
    { ar: "سماوي فاتح", en: "LightCyan", code: "#E0FFFF" },
    { ar: "فيروزي داكن", en: "DarkTurquoise", code: "#00CED1" },
    { ar: "أزرق داكن", en: "DarkBlue", code: "#00008B" },
    { ar: "أزرق سماوي عميق", en: "DeepSkyBlue", code: "#00BFFF" },
    { ar: "أزرق", en: "Blue", code: "#0000FF" },
    { ar: "أزرق سماوي", en: "SkyBlue", code: "#87CEEB" },
    { ar: "أزرق سماوي فاتح", en: "LightSkyBlue", code: "#87CEFA" },
    { ar: "أزرق دودجر", en: "DodgerBlue", code: "#1E90FF" },
    { ar: "أزرق زهرة الذرة", en: "CornflowerBlue", code: "#6495ED" },
    { ar: "أزرق متوسط", en: "MediumBlue", code: "#0000CD" },
    { ar: "زيتوني", en: "Olive", code: "#808000" },
    { ar: "أخضر الغابات", en: "ForestGreen", code: "#228B22" },
    { ar: "أخضر", en: "Green", code: "#008000" },
    { ar: "أخضر داكن", en: "DarkGreen", code: "#006400" },
    { ar: "أخضر مصفر", en: "YellowGreen", code: "#9ACD32" },
    { ar: "زيتوني باهت", en: "OliveDrab", code: "#6B8E23" },
    { ar: "كاكي", en: "Khaki", code: "#F0E68C" },
    { ar: "عصا الذهب الشاحب", en: "PaleGoldenrod", code: "#EEE8AA" },
    { ar: "أخضر ربيعي", en: "SpringGreen", code: "#00FF7F" },
    { ar: "أخضر ليموني", en: "LimeGreen", code: "#32CD32" },
    { ar: "أخضر شاحب", en: "PaleGreen", code: "#98FB98" },
    { ar: "أخضر فاتح", en: "LightGreen", code: "#90EE90" },
    { ar: "أخضر ربيعي متوسط", en: "MediumSpringGreen", code: "#00FA9A" },
    { ar: "أخضر بحري متوسط", en: "MediumSeaGreen", code: "#3CB371" },
    { ar: "أخضر بحري", en: "SeaGreen", code: "#2E8B57" },
    { ar: "موكاسين", en: "Moccasin", code: "#FFE4B5" },
    { ar: "كريمة البابايا", en: "PapayaWhip", code: "#FFEFD5" },
    { ar: "أزرق أردوازي", en: "SlateBlue", code: "#6A5ACD" },
    { ar: "أزرق أردوازي داكن", en: "DarkSlateBlue", code: "#483D8B" },
    { ar: "أزرق أردوازي متوسط", en: "MediumSlateBlue", code: "#7B68EE" },
    { ar: "ليموني", en: "Lime", code: "#00FF00" },
    { ar: "شارتروز (أخضر مصفر فاقع)", en: "Chartreuse", code: "#7FFF00" },
    { ar: "أصفر مخضر", en: "GreenYellow", code: "#ADFF2F" },
    { ar: "أخضر العشب", en: "LawnGreen", code: "#7CFC00" },
    { ar: "أرجواني (بنفسجي)", en: "Purple", code: "#800080" },
    { ar: "نيلي", en: "Indigo", code: "#4B0082" },
    { ar: "أوركيد", en: "Orchid", code: "#DA70D6" },
    { ar: "أرجواني داكن", en: "DarkMagenta", code: "#8B008B" },
    { ar: "أحمر بنفسجي متوسط", en: "MediumVioletRed", code: "#C71585" },
    { ar: "أحمر", en: "Red", code: "#FF0000" },
    { ar: "وردي فاتح", en: "LightPink", code: "#FFB6C1" },
    { ar: "وردي", en: "Pink", code: "#FFC0CB" },
    { ar: "قرمزي", en: "Crimson", code: "#DC143C" },
    { ar: "سلموني فاتح", en: "LightSalmon", code: "#FFA07A" },
    { ar: "أحمر بنفسجي شاحب", en: "PaleVioletRed", code: "#DB7093" },
    { ar: "أحمر برتقالي", en: "OrangeRed", code: "#FF4500" },
    { ar: "برتقالي داكن", en: "DarkOrange", code: "#FF8C00" },
    { ar: "برتقالي", en: "Orange", code: "#FFA500" },
    { ar: "ذهبي", en: "Gold", code: "#FFD700" },
    { ar: "أصفر", en: "Yellow", code: "#FFFF00" },
    { ar: "أصفر فاتح", en: "LightYellow", code: "#FFFFE0" },
    { ar: "شيفون ليموني", en: "LemonChiffon", code: "#FFFACD" },
    { ar: "طماطمي", en: "Tomato", code: "#FF6347" },
    { ar: "مرجاني", en: "Coral", code: "#FF7F50" },
    { ar: "أحمر هندي", en: "IndianRed", code: "#CD5C5C" },
];
function parseNameJson(raw) {
    if (!raw)
        return {};
    if (typeof raw === "string") {
        try {
            return JSON.parse(raw);
        }
        catch {
            return {};
        }
    }
    if (typeof raw === "object") {
        return raw;
    }
    return {};
}
/**
 * Ensures the default "Color" attribute and its color values exist inside a tenant schema.
 * Safe and idempotent for both newly created tenants and existing tenant migrations.
 */
async function ensureDefaultColorAttribute(connection, subdomain) {
    const [attrRows] = (await connection.query(`SELECT \`id\` FROM \`${subdomain}\`.\`attribute\`
     WHERE LOWER(JSON_UNQUOTE(JSON_EXTRACT(\`name\`, '$.en'))) = 'color'
        OR JSON_UNQUOTE(JSON_EXTRACT(\`name\`, '$.ar')) IN ('Color', 'اللون')
     LIMIT 1;`));
    let attributeId;
    if (Array.isArray(attrRows) && attrRows.length > 0) {
        attributeId = attrRows[0].id;
    }
    else {
        attributeId = crypto_1.default.randomUUID();
        await connection.query(`INSERT INTO \`${subdomain}\`.\`attribute\` (\`id\`, \`name\`) VALUES (?, ?);`, [attributeId, JSON.stringify(exports.DEFAULT_COLOR_ATTRIBUTE_NAME)]);
    }
    const [existingRows] = (await connection.query(`SELECT \`id\`, \`name\`, \`value\` FROM \`${subdomain}\`.\`value\` WHERE \`attribute_id\` = ?;`, [attributeId]));
    const existingByEn = new Map();
    if (Array.isArray(existingRows)) {
        for (const row of existingRows) {
            const parsed = parseNameJson(row.name);
            const enKey = (parsed.en || "").trim().toLowerCase();
            if (enKey) {
                existingByEn.set(enKey, { id: row.id, value: row.value ?? null });
            }
        }
    }
    const toInsert = [];
    for (const color of exports.DEFAULT_COLOR_VALUES) {
        const existing = existingByEn.get(color.en.toLowerCase());
        if (!existing) {
            toInsert.push([
                crypto_1.default.randomUUID(),
                JSON.stringify({ ar: color.ar, en: color.en }),
                color.code,
                attributeId,
            ]);
        }
        else if (!existing.value) {
            await connection.query(`UPDATE \`${subdomain}\`.\`value\` SET \`value\` = ? WHERE \`id\` = ?;`, [color.code, existing.id]);
        }
    }
    if (toInsert.length > 0) {
        const placeholders = toInsert.map(() => "(?, ?, ?, ?)").join(", ");
        const params = toInsert.flat();
        await connection.query(`INSERT INTO \`${subdomain}\`.\`value\` (\`id\`, \`name\`, \`value\`, \`attribute_id\`) VALUES ${placeholders};`, params);
    }
}
