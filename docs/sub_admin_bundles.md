# Sub-Admin Bundles API Documentation

توثيق كامل لـ **Bundles CRUD** في لوحة تحكم التاجر (`sub_admin`) للـ Frontend.

---

## 1. Headers المطلوبة

| Header | Required | Description |
| --- | --- | --- |
| `Authorization` | Yes | `Bearer <sub_admin_jwt_token>` |
| `x-subdomain` | Optional* | اسم الـ Subdomain الخاص بالمتجر (أو يُؤخذ تلقائياً من الـ host مثل `store.domain.com`) |
| `Content-Type` | Yes | `multipart/form-data` في `POST` و `PUT` (لرفع `image` و `gallery`)، أو `application/json` في باقي الطلبات |
| `lang` | Optional | لغة العرض (`ar` أو `en`...)، ويمكن إرسالها أيضاً كـ Query Param `?lang=ar` |

---

## 2. Endpoints Overview

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/sub_admin/bundles` | جلب الباقات مع Pagination |
| `GET` | `/api/sub_admin/bundles/lists` | جلب القوائم المرتبطة (`taxes`, `products`, `values`) لصفحة الإنشاء/التعديل |
| `GET` | `/api/sub_admin/bundles/select` | جلب الباقات الفعّالة للـ Dropdowns |
| `GET` | `/api/sub_admin/bundles/:id` | جلب تفاصيل باقة محددة |
| `POST` | `/api/sub_admin/bundles` | إنشاء باقة جديدة |
| `PUT` | `/api/sub_admin/bundles/:id` | تعديل باقة |
| `DELETE` | `/api/sub_admin/bundles/:id` | حذف باقة (يمسح `image` و `gallery` من السيرفر أولاً) |
| `POST` / `DELETE` | `/api/sub_admin/bundles/bulk-delete` / `/bulk` | حذف جماعي للباقات (يمسح الصور من السيرفر أولاً) |

---

## 3. Endpoints Details

### 3.1 Get All Bundles (Paginated)
`GET /api/sub_admin/bundles`

**Query Parameters:**
- `page` (optional, default: `1`)
- `limit` (optional, default: `10`)
- `lang` (optional, e.g. `ar`, `en` — fallback لأول لغة متاحة)

**Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "bundles": [
      {
        "id": "b1a2c3d4-e5f6-7890-abcd-1234567890ab",
        "name": "باقة الصيف",
        "description": "خصم مميز على باقة الصيف",
        "image": "https://store.example.com/uploads/uuid-main.png",
        "price": "450.00",
        "status": true,
        "tax_id": "t1a2c3d4-0000-0000-0000-1234567890ab"
      }
    ],
    "pagination": {
      "total": 25,
      "page": 1,
      "limit": 10,
      "totalPages": 3
    }
  }
}
```

---

### 3.2 Get Relational Lists (Create / Edit Form)
`GET /api/sub_admin/bundles/lists?lang=ar`

يرجع كل الجداول المرتبطة بالـ Bundle في طلب واحد (بدون Pagination):
- `taxes`: الضرائب الفعّالة (`status = true`)
- `products`: المنتجات المنشورة (`published = true`)
- `values`: كل قيم الخصائص (`value`)

**Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "taxes": [
      { "id": "tax-uuid", "name": "ضريبة القيمة المضافة 14%" }
    ],
    "products": [
      { "id": "prod-uuid", "name": "تيشيرت قطن" }
    ],
    "values": [
      { "id": "val-uuid", "name": "أحمر" },
      { "id": "val-uuid-2", "name": "L" }
    ]
  }
}
```

---

### 3.3 Get Bundles Selection
`GET /api/sub_admin/bundles/select?lang=ar`

**Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "bundles": [
      { "id": "bundle-uuid", "name": "باقة الصيف" }
    ]
  }
}
```

---

### 3.4 Get Bundle By ID
`GET /api/sub_admin/bundles/:id?lang=ar`

**Path Params:**
- `id` (UUID, required)

**Response (`200 OK`):**
- `name` و `description` يرجعان كـ Object متعدد اللغات (للتعديل في الـ Form).
- `bundle_items` يرجع فيه كل منتج و `values` المختارة له مترجمة حسب `lang`.

```json
{
  "success": true,
  "data": {
    "bundle": {
      "id": "b1a2c3d4-e5f6-7890-abcd-1234567890ab",
      "name": { "ar": "باقة الصيف", "en": "Summer Bundle" },
      "description": { "ar": "وصف الباقة", "en": "Bundle description" },
      "image": "https://store.example.com/uploads/uuid-main.png",
      "gallery": [
        "https://store.example.com/uploads/uuid-1.png",
        "https://store.example.com/uploads/uuid-2.png"
      ],
      "price": "450.00",
      "status": true,
      "tax_id": "t1a2c3d4-0000-0000-0000-1234567890ab",
      "bundle_items": [
        {
          "id": "item-uuid-1",
          "product": {
            "id": "prod-uuid-1",
            "name": "تيشيرت قطن"
          },
          "values": [
            { "id": "val-uuid-1", "name": "أحمر" },
            { "id": "val-uuid-2", "name": "L" }
          ]
        }
      ]
    }
  }
}
```

---

### 3.5 Create Bundle
`POST /api/sub_admin/bundles`

> **هام للـ Frontend:** الإرسال يكون بـ `multipart/form-data`. الحقول النصية الـ JSON (مثل `name`, `description`, `bundle_items`) تُرسل كـ `JSON.stringify(...)` داخل الـ `FormData` والسيرفر بيعملها Parse تلقائياً. ممنوع إرسال Base64.

**FormData Fields:**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | JSON string / Object | Yes | اللغات، أول لغة مطلوبة مثال: `{"ar":"باقة","en":"Bundle"}` |
| `description` | JSON string / Object | No | وصف متعدد اللغات (nullable) |
| `image` | File (أو URL string) | Yes | الصورة الرئيسية (حد أقصى 15MB) |
| `gallery` | File[] (أو URL[]) | No | صور المعرض (حتى 10 صور) |
| `price` | Number / String | No (default `0`) | سعر الباقة (رقم غير سالب، حتى رقمين عشريين) |
| `status` | Boolean (`"true"` / `"false"`) | No (default `true`) | حالة التفعيل |
| `tax_id` | UUID string / `null` | No | معرف الضريبة من جدول `taxes` |
| `bundle_items` | JSON Array string | No | عناصر الباقة: `[{ "product_id": "uuid", "values_ids": ["uuid"] }]` |

> **ملاحظة:** `values_ids` داخل كل عنصر في `bundle_items` **غير مطلوب (`not required`)**؛ يمكن حذفه أو إرساله `[]` أو `null` إذا كان المنتج بدون Variants.

**Response (`201 Created`):**
```json
{
  "success": true,
  "data": {
    "message": "Bundle created successfully",
    "id": "b1a2c3d4-e5f6-7890-abcd-1234567890ab"
  }
}
```

---

### 3.6 Update Bundle
`PUT /api/sub_admin/bundles/:id`

**Path Params:**
- `id` (UUID, required)

**FormData Fields:**
كل الحقول اختيارية (`optional`) بنفس صيغة `Create Bundle`:
- لو تم رفع `image` جديد، السيرفر يحذف الصورة القديمة تلقائياً من `uploads/`.
- لو تم إرسال `gallery` (ملفات جديدة أو روابط متبقية)، أي رابط قديم غير موجود في المصفوفة الجديدة يُحذف فعلياً من السيرفر.
- لو تم إرسال `bundle_items`، يتم استبدال عناصر الباقة القديمة بالعناصر الجديدة.

**Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "message": "Bundle updated successfully"
  }
}
```

---

### 3.7 Delete Bundle & Bulk Delete
- `DELETE /api/sub_admin/bundles/:id`
- `POST /api/sub_admin/bundles/bulk-delete` أو `DELETE /api/sub_admin/bundles/bulk`
  - **Body:** `{ "ids": ["uuid-1", "uuid-2"] }`

**السلوك:** السيرفر يحذف ملفات `image` و `gallery` من مجلد `uploads/` أولاً قبل حذف السجلات من قاعدة البيانات.

**Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "message": "Bundle deleted successfully"
  }
}
```

---

## 4. ملخص التعديلات (Backend Changes Summary)
1. إضافة جدول `bundles` وجدول `bundle_items` في Tenant Models ومزامنتهما في `tenantSchemaService.ts` لكلا المشروعين (`TenantECommerce` و `SuperECommerce`).
2. دعم تعدد اللغات في `name` و `description`، ورفع الملفات عبر `multipart/form-data`.
3. جعل `values_ids` اختيارياً في `bundle_items` عند الإنشاء والتعديل.
4. حذف الصور المرفوعة فعلياً من السيرفر عند التعديل أو الحذف.
