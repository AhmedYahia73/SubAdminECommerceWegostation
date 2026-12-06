# توثيق APIs لوحة التحكم (Sub-Admin) — Popups

> **Base URL Prefix:** `/api/sub_admin/popups`  
> **Tenant Header:** `x-subdomain: <tenant_subdomain>`  
> **Auth:** يتطلب توكن Sub-Admin وصلاحية `popups` المناسبة (`view`, `add`, `edit`, `delete`).

---

## ملخص التعديلات (What Changed)

1. **تعديل جدول `popup` (`src/models/tenant/popups.ts`) ومزامنته في `tenantSchemaService.ts`:**
   - `type`: `ENUM('link', 'product', 'category', 'discount', 'without')` القيمة الافتراضية `'link'`.
   - `product_id`: `CHAR(36) NULL` — علاقة `FOREIGN KEY` إلى `products(id)` مع `ON DELETE CASCADE`.
   - `category_id`: `CHAR(36) NULL` — علاقة `FOREIGN KEY` إلى `category(id)` مع `ON DELETE CASCADE`.
   - `discount_id`: `CHAR(36) NULL` — علاقة `FOREIGN KEY` إلى `discount(id)` مع `ON DELETE CASCADE`.
2. **قواعد الـ Validation حسب `type`:**
   - إذا كان `type === "product"` ← `product_id` مطلوب ويجب أن يكون موجوداً في جدول المنتجات.
   - إذا كان `type === "category"` ← `category_id` مطلوب ويجب أن يكون موجوداً في جدول التصنيفات.
   - إذا كان `type === "discount"` ← `discount_id` مطلوب ويجب أن يكون موجوداً في جدول الخصومات.
   - إذا كان `type === "link"` ← `link` مطلوب.
   - إذا كان `type === "without"` ← لا يُشترط أي من الحقول السابقة.
3. **إضافة `leftJoin` عند الجلب (`getAllPopups` و `getPopupById`):**
   - إرجاع `product: { id, name }`, `category: { id, name }`, `discount: { id, name }` بالاسم المترجم حسب `?lang=...`.
4. **إضافة Endpoint القوائم (`GET /api/sub_admin/popups/lists`):**
   - يرجع قوائم `products`, `categories`, `discounts` بصيغة `[{ id, name }]` لاستخدامها في الـ Dropdowns داخل فورم الإنشاء والتعديل.

---

## 1. جلب كل الـ Popups (`getAllPopups`)

### الفائدة
عرض قائمة الـ Popups في لوحة التحكم مع Pagination وبيانات العنصر المرتبط (`product` أو `category` أو `discount`) عبر `leftJoin`.

### Endpoint
`GET /api/sub_admin/popups`

### Query Parameters
| Parameter | Type | Required | Default | Description |
|---|---|---|---|---|
| `page` | `number` | No | `1` | رقم الصفحة |
| `limit` | `number` | No | `10` | عدد العناصر في الصفحة |
| `lang` | `string` | No | أول لغة مفعلة | كود اللغة لترجمة الأسماء والوصف |

### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "popups": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "name": "خصم الصيف",
        "names": { "ar": "خصم الصيف", "en": "Summer Sale" },
        "image": [
          "https://ahmed.wego.com/uploads/popup-1.png"
        ],
        "type": "discount",
        "link": null,
        "product_id": null,
        "category_id": null,
        "discount_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        "product": null,
        "category": null,
        "discount": {
          "id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
          "name": "خصم 20%"
        },
        "description": "عروض الصيف",
        "descriptions": { "ar": "عروض الصيف", "en": "Summer offers" },
        "start_date": "2026-06-01",
        "end_date": "2026-06-30",
        "status": true,
        "createdAt": "2026-06-01T10:00:00.000Z",
        "updatedAt": "2026-06-01T10:00:00.000Z"
      }
    ],
    "pagination": {
      "total": 1,
      "page": 1,
      "limit": 10,
      "totalPages": 1
    }
  }
}
```

---

## 2. جلب قوائم الاختيار (`getPopupLists`)

### الفائدة
تزويد شاشة إضافة/تعديل الـ Popup بقوائم المنتجات والتصنيفات والخصومات المفعلة (`id`, `name` مترجم حسب `lang`) لعرضها في الـ Select/Dropdown حسب الـ `type` المختار.

### Endpoint
`GET /api/sub_admin/popups/lists`

### Query Parameters
| Parameter | Type | Required | Description |
|---|---|---|---|
| `lang` | `string` | No | كود اللغة المطلوبة (مثال: `ar`, `en`). |

### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "products": [
      { "id": "11111111-1111-1111-1111-111111111111", "name": "تيشيرت قطن" }
    ],
    "categories": [
      { "id": "22222222-2222-2222-2222-222222222222", "name": "ملابس رجالي" }
    ],
    "discounts": [
      { "id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d", "name": "خصم 20%" }
    ]
  }
}
```

---

## 3. جلب Popup واحد بالمعرّف (`getPopupById`)

### الفائدة
جلب تفاصيل Popup محدد لصفحة العرض أو التعديل مع بيانات `product`, `category`, `discount` عبر `leftJoin`.

### Endpoint
`GET /api/sub_admin/popups/:id`

### Path Parameters
| Parameter | Type | Required | Description |
|---|---|---|---|
| `id` | `string` | Yes | معرّف الـ Popup |

### Query Parameters
| Parameter | Type | Required | Description |
|---|---|---|---|
| `lang` | `string` | No | كود اللغة |

### Response (`200 OK`)
نفس بنية العنصر الواحد في `getAllPopups` داخل مفتاح `popup`.

---

## 4. إنشاء Popup جديد (`createPopup`)

### الفائدة
إنشاء Popup جديد مع رفع الصور عبر `multipart/form-data` (أو روابط مباشرة) والتحقق من الحقل المطلوب حسب `type`.

### Endpoint
`POST /api/sub_admin/popups`

### Request Body (`multipart/form-data` أو `application/json`)
| Field | Type | Required | Description |
|---|---|---|---|
| `name` | `object (JSON)` | Yes | الاسم متعدد اللغات، مثال: `{"ar": "عرض", "en": "Offer"}` (أول لغة مطلوبة) |
| `image` | `file[] / string[]` | Yes | صورة واحدة على الأقل (حد أقصى 10) |
| `type` | `enum` | No (default: `"link"`) | إحدى القيم: `link`, `product`, `category`, `discount`, `without` |
| `link` | `string \| null` | Conditional | **مطلوب** إذا كان `type === "link"` (حد أقصى 500 حرف) |
| `product_id` | `string \| null` | Conditional | **مطلوب** إذا كان `type === "product"` |
| `category_id` | `string \| null` | Conditional | **مطلوب** إذا كان `type === "category"` |
| `discount_id` | `string \| null` | Conditional | **مطلوب** إذا كان `type === "discount"` |
| `description` | `object \| null` | No | الوصف متعدد اللغات |
| `start_date` | `string \| null` | No | تاريخ البداية بصيغة `YYYY-MM-DD` |
| `end_date` | `string \| null` | No | تاريخ النهاية بصيغة `YYYY-MM-DD` (يجب أن يكون `>= start_date`) |
| `status` | `boolean` | No (default: `true`) | حالة التفعيل |

### Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "message": "Popup created successfully",
    "popup": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "خصم الصيف",
      "names": { "ar": "خصم الصيف", "en": "Summer Sale" },
      "image": ["https://ahmed.wego.com/uploads/popup-1.png"],
      "type": "discount",
      "link": null,
      "product_id": null,
      "category_id": null,
      "discount_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
      "product": null,
      "category": null,
      "discount": { "id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d", "name": "خصم 20%" },
      "description": null,
      "descriptions": null,
      "start_date": "2026-06-01",
      "end_date": "2026-06-30",
      "status": true,
      "createdAt": "2026-06-01T10:00:00.000Z",
      "updatedAt": "2026-06-01T10:00:00.000Z"
    }
  }
}
```

### Error Responses
- `400 Bad Request`: نقص الحقل المطلوب للـ `type` المختار، أو `end_date < start_date`.
- `404 Not Found`: إذا كان `product_id` أو `category_id` أو `discount_id` غير موجود في قاعدة البيانات.

---

## 5. تعديل Popup (`updatePopup`)

### الفائدة
تعديل بيانات الـ Popup جزئياً أو كلياً، مع التحقق من الحقل المطلوب بناءً على القيمة النهائية لـ `type` بعد الدمج مع البيانات الحالية، وحذف الصور المحذوفة من السيرفر تلقائياً.

### Endpoint
`PUT /api/sub_admin/popups/:id`

### Path Parameters
| Parameter | Type | Required | Description |
|---|---|---|---|
| `id` | `string` | Yes | معرّف الـ Popup |

### Request Body
نفس حقول `createPopup` وجميعها اختيارية (`optional`).

### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Popup updated successfully",
    "popup": { ... }
  }
}
```

---

## 6. باقي Endpoints الـ Popups
- `GET /api/sub_admin/popups/select`: قائمة مختصرة `[{ id, name }]` للـ Popups.
- `DELETE /api/sub_admin/popups/:id`: حذف Popup واحد مع حذف صوره من السيرفر.
- `POST /api/sub_admin/popups/bulk-delete` أو `DELETE /api/sub_admin/popups/bulk`: حذف مجموعة Popups (`body: { ids: string[] }`).
