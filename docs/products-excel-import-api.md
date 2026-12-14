# Products Bulk Excel Import API Documentation

توثيق كامل لـ APIs استيراد المنتجات بالجملة عبر ملف Excel (`.xlsx`) وتحميل التمبلت المخصص لكل متجر (Tenant).

---

## أين يوجد ملف التمبلت؟ (Template Location)

يوجد طريقتان للحصول على التمبلت:
1. **من الـ API مباشرة (الموصى به للـ Web/Frontend):**
   - `GET /api/sub_admin/products/import/template`
   - يقوم الـ API بتوليد ملف `.xlsx` ديناميكياً يحتوي على بيانات المتجر الحالية (الأقسام، الأقسام الفرعية، البراندات، الخصومات، الضرائب، الضمانات، المقاسات، وقيم الـ Attributes) داخل شيت `Lookups` المخفي مع قوائم منسدلة (Dropdowns) جاهزة.
2. **ملف التمبلت الجاهز داخل المشروع (Static Reference):**
   - `docs/products-import-template.xlsx`

---

## 1. Download Excel Import Template

تحميل ملف التمبلت (`.xlsx`) ليقوم الأدمن بملئه ثم رفعه.

- **Endpoint:** `GET /api/sub_admin/products/import/template`
- **Example URL:** `https://api-ahmed.wegostores.com/api/sub_admin/products/import/template?lang=ar`
- **Permission:** `products` -> `view` or `add`

### Headers
| Header | Required | Description |
|---|---|---|
| `Authorization` | Yes | `Bearer <token>` |
| `x-subdomain` | Optional | Tenant subdomain (إذا لم يُرسل من الدومين مباشرة) |

### Query Params
| Param | Type | Required | Default | Description |
|---|---|---|---|---|
| `lang` | string | No | `ar` | لغة عرض الأسماء داخل شيت `Lookups` المخفي (`ar`, `en`, ...) |

### Response (`200 OK`)
- **Content-Type:** `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
- **Content-Disposition:** `attachment; filename="products-import-template.xlsx"`
- **Body:** Binary `.xlsx` file stream.

---

## 2. Upload & Import Products from Excel

رفع ملف الإكسيل (`.xlsx`) عبر **`multipart/form-data`** (وليس JSON body) لفحصه أو حفظ المنتجات بالجملة.

- **Endpoint:** `POST /api/sub_admin/products/import`
- **Example URL:** `https://api-ahmed.wegostores.com/api/sub_admin/products/import?mode=validate`
- **Content-Type:** `multipart/form-data`
- **Permission:** `products` -> `add`

### Headers
| Header | Required | Description |
|---|---|---|
| `Authorization` | Yes | `Bearer <token>` |
| `Content-Type` | Yes | `multipart/form-data` (يُضبط تلقائياً مع `FormData`) |
| `x-subdomain` | Optional | Tenant subdomain |

### Query Params
| Param | Type | Required | Default | Allowed Values | Description |
|---|---|---|---|---|---|
| `mode` | string | No | `commit` | `validate`, `commit` | `validate`: فحص ومعاينة بدون حفظ في قاعدة البيانات.<br>`commit`: حفظ فعلي داخل Transaction (لا يُحفظ أي صف إذا وجد خطأ). |

### Form-Data (`multipart/form-data`)
> **ملاحظة:** البيانات تُرسل كـ **Form Data** وليس raw JSON body.

| Key | Type | Required | Description |
|---|---|---|---|
| `file` | File (`.xlsx`) | Yes | ملف الإكسيل بحد أقصى **5 MB** و **500 صف** لكل شيت |
| `mode` | Text | No | بديل للـ query param (`validate` أو `commit`)، الافتراضي `commit` |

#### مثال `FormData` في الـ Frontend (JavaScript / Axios / Fetch)
```js
const formData = new FormData();
formData.append("file", excelFile); // <input type="file" accept=".xlsx" />

// الخطوة 1: فحص الملف ومعاينة النتائج (Validate)
const validateRes = await fetch(
  "https://api-ahmed.wegostores.com/api/sub_admin/products/import?mode=validate",
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  }
);

// الخطوة 2: تأكيد الحفظ الفعلي (Commit)
const commitRes = await fetch(
  "https://api-ahmed.wegostores.com/api/sub_admin/products/import?mode=commit",
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  }
);
```

---

### Responses

#### A. Validate Mode (`200 OK`) — `mode=validate`
يُرجع نتيجة الفحص سواء كان صالحاً (`valid: true`) أو به أخطاء (`valid: false`) بدون أي تعديل على قاعدة البيانات.

```json
{
  "success": true,
  "data": {
    "valid": true,
    "mode": "validate",
    "summary": {
      "totalRows": 3,
      "validCount": 2,
      "createdCount": 0,
      "skippedCount": 1,
      "errorCount": 0
    },
    "preview": [
      {
        "row": 2,
        "name": { "ar": "تيشيرت قطن", "en": "Cotton T-Shirt" },
        "category_id": "cat-uuid-here",
        "price": "250.00",
        "stock": 20,
        "variantsCount": 2,
        "priceTiersCount": 1
      }
    ],
    "createdProducts": [],
    "skipped": [
      {
        "row": 4,
        "category": "ملابس رجالي",
        "name": "بنطلون جينز",
        "reason": "Product already exists in this category"
      }
    ],
    "errors": []
  }
}
```

#### B. Commit Mode Success (`201 Created`) — `mode=commit`
يُرجع المنتجات التي تم إنشاؤها فعلياً داخل Transaction واحد.

```json
{
  "success": true,
  "data": {
    "valid": true,
    "mode": "commit",
    "summary": {
      "totalRows": 3,
      "validCount": 2,
      "createdCount": 2,
      "skippedCount": 1,
      "errorCount": 0
    },
    "preview": [
      {
        "row": 2,
        "name": { "ar": "تيشيرت قطن", "en": "Cotton T-Shirt" },
        "category_id": "cat-uuid-here",
        "price": "250.00",
        "stock": 20,
        "variantsCount": 2,
        "priceTiersCount": 1
      }
    ],
    "createdProducts": [
      {
        "id": "new-product-uuid",
        "name": { "ar": "تيشيرت قطن", "en": "Cotton T-Shirt" },
        "row": 2
      }
    ],
    "skipped": [
      {
        "row": 4,
        "category": "ملابس رجالي",
        "name": "بنطلون جينز",
        "reason": "Product already exists in this category"
      }
    ],
    "errors": []
  }
}
```

#### C. Validation Error (`400 Bad Request`) — `mode=commit` with errors
إذا كان هناك أي خطأ في أي شيت أثناء `commit`، لا يتم حفظ أي منتج وترجع قائمة الأخطاء التفصيلية برقم الصف واسم العمود:

```json
{
  "success": false,
  "message": "Import failed due to validation errors. Nothing was saved.",
  "data": {
    "valid": false,
    "mode": "commit",
    "summary": {
      "totalRows": 2,
      "validCount": 1,
      "createdCount": 0,
      "skippedCount": 0,
      "errorCount": 2
    },
    "preview": [],
    "createdProducts": [],
    "skipped": [],
    "errors": [
      {
        "sheet": "Products",
        "row": 3,
        "column": "category",
        "message": "Category \"إلكترونيات\" not found"
      },
      {
        "sheet": "Variants",
        "row": 2,
        "column": "values",
        "message": "Attribute value \"غير موجود\" not found"
      }
    ]
  }
}
```

#### D. File Upload Errors (`400 Bad Request`)
- عدم إرسال ملف في حقل `file`: `"Excel file (.xlsx) is required in 'file' field"`
- امتداد غير `.xlsx`: `"Only .xlsx Excel files are allowed"`
- ملف تالف: `"Invalid or corrupted .xlsx Excel file"`
- عدم وجود شيت `Products`: `"Excel file must contain a \"Products\" sheet"`
- تجاوز 500 صف في أي شيت: `"Each sheet can contain at most 500 rows"`

---

## 3. شرح هيكل ملف الإكسيل وآلية البحث بالأسماء

### آلية المطابقة (`LIKE '%...%'`)
- الأدمن **لا يكتب أي IDs** نهائياً؛ يكتب الأسماء فقط (عربي أو إنجليزي).
- يتم البحث بمطابقة جزئية (`LIKE '%...%'`) مع:
  - تجاهل حالة الأحرف (Case-insensitive) والمسافات الزائدة.
  - توحيد الحروف العربية (`أ / إ / آ -> ا`، `ى -> ي`، `ة -> ه`) وتجاهل التشكيل.
  - تفضيل التطابق التام أولاً، ثم التطابق الجزئي الفريد؛ وإذا تطابق الاسم مع أكثر من سجل يظهر خطأ `Ambiguous ...`.

### الشيتات (Sheets)

1. **`Instructions`**: تعليمات الاستخدام بالعربية والإنجليزية.
2. **`Products`**:
   - **الأعمدة الإجبارية (لون برتقالي):**
     - `category`: اسم القسم
     - `name_ar`: اسم المنتج بالعربي
     - `price`: السعر (`>= 0`)
     - `image`: رابط الصورة الرئيسية (`http://` أو `https://`)
   - **الأعمدة الاختيارية (لون أزرق):**
     - `sub_category`, `name_en`, `description_ar`, `description_en`, `stock` (افتراضي `0`), `stock_status` (`show | hide | specific`، افتراضي `show`), `specific_stock` (إجباري `> 0` لو `specific`), `related_stock` (`yes | no`، افتراضي `yes`), `gallery` (روابط مفصولة بفاصلة), `brand`, `discount`, `flash_discount`, `tax`, `custom_label`, `warranty`, `warrantly_note`, `size_chart`, `published` (`yes | no`، افتراضي `yes`), `is_featured` (`yes | no`، افتراضي `no`), `today_deal` (`yes | no`، افتراضي `no`), `free_shipping` (`yes | no`، افتراضي `no`), `shipping_days` (افتراضي `0`), `recommended_products` (أسماء منتجات موجودة مفصولة بفاصلة).
3. **`Variants`** *(اختياري)*:
   - `product` *(إجباري)*: اسم المنتج من شيت `Products`
   - `values` *(إجباري)*: أسماء قيم الخصائص مفصولة بفاصلة (مثال: `أحمر, XL`)
   - `sku`, `quantity` (افتراضي `1`), `price` (افتراضي `0`), `image`
4. **`PriceTiers`** *(اختياري)*:
   - `product` *(إجباري)*: اسم المنتج من شيت `Products`
   - `variant_sku` *(اختياري)*: كود الـ SKU لو الشريحة السعرية خاصة بـ Variant معين
   - `quantity` *(إجباري)*: أقل كمية (`>= 1`)
   - `price` *(إجباري)*: السعر (`>= 0`)
5. **`Lookups`** *(مخفي)*: يحتوي على القيم الحقيقية للـ Tenant لتغذية القوائم المنسدلة (Dropdowns).
