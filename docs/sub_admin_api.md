# Sub-Admin API Documentation

Base Prefix: `/api/sub_admin`

## Common Headers
| Header | Required | Description |
| :--- | :---: | :--- |
| `x-subdomain` | Yes (or subdomain in host) | معرف المتجر (Tenant Subdomain)، مثل `ahmed` |
| `Authorization` | Yes | `Bearer <admin_jwt_token>` (يتم التحقق عبر `checkOnlyAdmin`) |
| `Content-Type` | Conditional | `application/json` أو `multipart/form-data` (في endpoints رفع الصور مثل Categories) |

---

## 1. Privacy Policy (`/api/sub_admin/privacy_policy`)

### 1.1 Fetch Privacy Policy
- **Method & Path**: `GET /api/sub_admin/privacy_policy`
- **Headers**: `x-subdomain`, `Authorization`
- **Params / Query / Body**: لا يوجد
- **الشرح**: جلب سجل سياسة الخصوصية الوحيد (Singleton) الخاص بالمتجر. يرجع `null` إذا لم يتم إنشاؤه بعد.
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "privacy_policy": {
      "id": "uuid",
      "privacy": "نص الخصوصية الطويل...",
      "policy": "نص السياسة الطويل...",
      "createdAt": "2026-12-03T12:00:00.000Z",
      "updatedAt": "2026-12-03T12:00:00.000Z"
    }
  }
}
```
*(في حالة عدم وجود سجل: `"privacy_policy": null`)*

### 1.2 Create or Update Privacy Policy
- **Method & Path**: `POST /api/sub_admin/privacy_policy` أو `PUT /api/sub_admin/privacy_policy`
- **Headers**: `x-subdomain`, `Authorization`, `Content-Type: application/json`
- **Body**:
```json
{
  "privacy": "نص الخصوصية (اختياري / nullable)",
  "policy": "نص السياسة (اختياري / nullable)"
}
```
- **الشرح**:
  - إذا كان الجدول فارغاً: يتم إنشاء سجل جديد وإرجاع كود `201`.
  - إذا كان السجل موجوداً بالفعل: يتم تحديث الحقول المرسلة فقط وإرجاع كود `200`.
  - القيم الفارغة (`""` أو `null`) يتم حفظها كـ `null`.
- **Response (`201 Created` عند الإنشاء / `200 OK` عند التحديث)**:
```json
{
  "success": true,
  "data": {
    "message": "Privacy policy created successfully",
    "privacy_policy": {
      "id": "uuid",
      "privacy": "نص الخصوصية...",
      "policy": "نص السياسة...",
      "createdAt": "2026-12-03T12:00:00.000Z",
      "updatedAt": "2026-12-03T12:00:00.000Z"
    }
  }
}
```

---

## 2. Terms & Conditions (`/api/sub_admin/terms_conditions`)

### 2.1 Fetch Terms & Conditions
- **Method & Path**: `GET /api/sub_admin/terms_conditions`
- **Headers**: `x-subdomain`, `Authorization`
- **Params / Query / Body**: لا يوجد
- **الشرح**: جلب سجل الشروط والأحكام الوحيد (Singleton) الخاص بالمتجر. يرجع `null` إذا لم يتم إنشاؤه بعد.
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "terms_conditions": {
      "id": "uuid",
      "terms": "نص الشروط الطويل...",
      "conditions": "نص الأحكام الطويل...",
      "createdAt": "2026-12-03T12:00:00.000Z",
      "updatedAt": "2026-12-03T12:00:00.000Z"
    }
  }
}
```

### 2.2 Create or Update Terms & Conditions
- **Method & Path**: `POST /api/sub_admin/terms_conditions` أو `PUT /api/sub_admin/terms_conditions`
- **Headers**: `x-subdomain`, `Authorization`, `Content-Type: application/json`
- **Body**:
```json
{
  "terms": "نص الشروط (اختياري / nullable)",
  "conditions": "نص الأحكام (اختياري / nullable)"
}
```
- **الشرح**:
  - إذا كان الجدول فارغاً: يتم إنشاء سجل جديد وإرجاع كود `201`.
  - إذا كان السجل موجوداً بالفعل: يتم تحديث الحقول المرسلة فقط وإرجاع كود `200`.
- **Response (`201 Created` / `200 OK`)**:
```json
{
  "success": true,
  "data": {
    "message": "Terms and conditions updated successfully",
    "terms_conditions": {
      "id": "uuid",
      "terms": "نص الشروط...",
      "conditions": "نص الأحكام...",
      "createdAt": "2026-12-03T12:00:00.000Z",
      "updatedAt": "2026-12-03T12:00:00.000Z"
    }
  }
}
```

---

## 3. Categories (`/api/sub_admin/categories`) — بعد إزالة `icon`

### 3.1 Get All Categories (Paginated)
- **Method & Path**: `GET /api/sub_admin/categories`
- **Headers**: `x-subdomain`, `Authorization`
- **Query Params**:
  - `page` (optional, default: `1`)
  - `limit` (optional, default: `10`)
  - `lang` (optional, e.g. `ar`, `en`)
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "categories": [
      {
        "id": "uuid",
        "name": "إلكترونيات",
        "names": { "ar": "إلكترونيات", "en": "Electronics" },
        "category_id": null,
        "order_number": 1,
        "featured": true,
        "banner": "https://.../uploads/banner.png",
        "cover_image": "https://.../uploads/cover.png",
        "createdAt": "2026-12-03T12:00:00.000Z",
        "updatedAt": "2026-12-03T12:00:00.000Z"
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

### 3.2 Get Categories Selection
- **Method & Path**: `GET /api/sub_admin/categories/select`
- **Query Params**: `lang` (optional)
- **Response (`200 OK`)**: `{ "success": true, "data": { "categories": [{ "id": "uuid", "name": "..." }] } }`

### 3.3 Get Category By ID
- **Method & Path**: `GET /api/sub_admin/categories/:id`
- **Path Params**: `id` (UUID)
- **Query Params**: `lang` (optional)
- **Response (`200 OK`)**: يرجع كائن `category` بدون حقل `icon`.

### 3.4 Create Category
- **Method & Path**: `POST /api/sub_admin/categories`
- **Headers**: `x-subdomain`, `Authorization`, `Content-Type: multipart/form-data` (أو `application/json` مع روابط الصور)
- **Body (`form-data` أو `json`)**:
  - `name` (required): JSON object مثل `{"ar": "إلكترونيات", "en": "Electronics"}`
  - `category_id` (optional, UUID | null)
  - `order_number` (optional, integer)
  - `featured` (boolean)
  - `banner` (optional, file أو URL string)
  - `cover_image` (optional, file أو URL string)
- **Response (`201 Created`)**: `{ "success": true, "data": { "message": "Category created successfully" } }`

### 3.5 Update Category
- **Method & Path**: `PUT /api/sub_admin/categories/:id`
- **Path Params**: `id` (UUID)
- **Body**: نفس حقول الإنشاء (جميعها اختيارية).
- **Response (`200 OK`)**: `{ "success": true, "data": { "message": "Category updated successfully" } }`

### 3.6 Delete & Bulk Delete Categories
- `DELETE /api/sub_admin/categories/:id` — يحذف `banner` و `cover_image` من التخزين ثم يحذف السجل.
- `POST /api/sub_admin/categories/bulk-delete` أو `DELETE /api/sub_admin/categories/bulk` — Body: `{ "ids": ["uuid1", "uuid2"] }`.

---

## شرح التعديلات الأخيرة
1. **إضافة موديول `privacy_policy`**:
   - إنشاء موديل `privacy` (`privacy` LONGTEXT, `policy` LONGTEXT) في `src/models/tenant/privacy.ts` وتصديره في `index.ts`.
   - إنشاء validator و controller و router بنمط Singleton (جلب السجل، أو تحديثه إذا وجد وإنشاؤه إذا كان فارغاً) وربطه على `/api/sub_admin/privacy_policy`.
2. **إضافة موديول `terms_conditions`**:
   - إنشاء موديل `terms` (`terms` LONGTEXT, `conditions` LONGTEXT) في `src/models/tenant/terms.ts` وتصديره في `index.ts`.
   - إنشاء validator و controller و router بنفس النمط وربطه على `/api/sub_admin/terms_conditions`.
   - تحديث `TENANT_TABLE_DEFINITIONS` في `tenantSchemaService.ts` في مشروعي `SubAdminECommerce` و `ECommerce` لضمان إنشاء الجدولين لأي Tenant جديد وعند تشغيل الـ migration.
3. **إزالة حقل `icon` من `categories`**:
   - حذف `icon` من موديل `categories.ts` ومن تعريف جدول `category` في `tenantSchemaService.ts` في كلا المشروعين.
   - حذف التعامل مع `icon` (رفع/تحديث/حذف) من `controllers/sub_admin/categories.ts` و `routes/sub_admin/categories.ts` و `validators/sub_admin/categories.ts`.
