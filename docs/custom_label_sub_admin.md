# Custom Labels & Products Integration — Sub Admin API Docs

Base URL: `https://<subdomain>.wegostores.com/api/sub_admin` (مثال: `https://api-ahmed.wegostores.com/api/sub_admin`)

**Headers المشتركة:**
- `Authorization: Bearer <ADMIN_TOKEN>` (مطلوب)
- `Content-Type: application/json` (عند إرسال JSON Body)

---

## 1. Custom Labels CRUD (`/custom_labels`)

### 1.1 Get All Custom Labels (Paginated)
جلب كل الـ Custom Labels مع دعم الـ Pagination والترجمة حسب اللغة.

- **Endpoint:** `GET /api/sub_admin/custom_labels`
- **Permission:** `custom_labels:view`
- **Query Params:**
  - `page` (optional, default: `1`) — رقم الصفحة
  - `limit` (optional, default: `10`) — عدد العناصر في الصفحة
  - `lang` (optional, default: `"ar"`) — كود اللغة المطلوبة (مثال: `ar`, `en`)

- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "custom_labels": [
      {
        "id": "79cb0361-f49c-11f1-87dc-c3c8a2d02c6c",
        "name": "Special Offer",
        "names": {
          "ar": "تخفيض خاص",
          "en": "Special Offer"
        },
        "status": true,
        "createdAt": "2026-12-10T14:20:38.000Z",
        "updatedAt": "2026-12-10T14:20:38.000Z"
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
- **الشرح:** يرجع قائمة الـ Custom Labels مقسمة لصفحات (`pagination`)، ويحتوي كل عنصر على `name` مترجم حسب `lang` (مع fallback للغة الأولى) بالإضافة إلى `names` بكل اللغات وحالة التفعيل `status`.

---

### 1.2 Get Custom Labels Selection / Lists (Active Only)
جلب قائمة الـ Custom Labels المفعّلة فقط (`status = true`) بدون Pagination للاستخدام في الـ Dropdowns.

- **Endpoint:** `GET /api/sub_admin/custom_labels/select` (أو `GET /api/sub_admin/custom_labels/lists`)
- **Permission:** `custom_labels:view | add | edit`
- **Query Params:**
  - `lang` (optional, default: `"ar"`) — كود اللغة المطلوبة

- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "custom_labels": [
      {
        "id": "79cb0361-f49c-11f1-87dc-c3c8a2d02c6c",
        "name": "Special Offer"
      }
    ]
  }
}
```
- **الشرح:** يرجع فقط العناصر التي حالتها `status = true` بصيغة `{ id, name }` حسب اللغة المطلوبة.

---

### 1.3 Get Custom Label By ID
جلب تفاصيل Custom Label معين بواسطة الـ `id`.

- **Endpoint:** `GET /api/sub_admin/custom_labels/:id`
- **Permission:** `custom_labels:view`
- **Path Params:**
  - `id` (required, UUID) — معرف الـ Custom Label
- **Query Params:**
  - `lang` (optional, default: `"ar"`) — كود اللغة المطلوبة

- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "custom_label": {
      "id": "79cb0361-f49c-11f1-87dc-c3c8a2d02c6c",
      "name": {
        "ar": "تخفيض خاص",
        "en": "Special Offer"
      },
      "status": true,
      "createdAt": "2026-12-10T14:20:38.000Z",
      "updatedAt": "2026-12-10T14:20:38.000Z",
      "localized_name": "تخفيض خاص"
    }
  }
}
```
- **الشرح:** يرجع بيانات العنصر كاملة مع `name` كـ JSON object بكل اللغات و`localized_name` مترجم حسب `lang`.

---

### 1.4 Create Custom Label
إنشاء Custom Label جديد.

- **Endpoint:** `POST /api/sub_admin/custom_labels`
- **Permission:** `custom_labels:add`
- **Body (`application/json`):**
```json
{
  "name": {
    "ar": "تخفيض خاص",
    "en": "Special Offer"
  },
  "status": true
}
```
  - `name` (required, object) — كائن يحتوي على ترجمات الاسم (اللغة الأولى مطلوبة ولا يمكن أن تكون فارغة، وباقي اللغات اختيارية).
  - `status` (optional, boolean, default: `true`) — حالة التفعيل.

- **Response (`201 Created`):**
```json
{
  "success": true,
  "data": {
    "message": "Custom label created successfully"
  }
}
```
- **الشرح:** يضيف Custom Label جديد في قاعدة بيانات الـ tenant.

---

### 1.5 Update Custom Label
تعديل Custom Label موجود.

- **Endpoint:** `PUT /api/sub_admin/custom_labels/:id`
- **Permission:** `custom_labels:edit`
- **Path Params:**
  - `id` (required, UUID) — معرف الـ Custom Label
- **Body (`application/json`):**
```json
{
  "name": {
    "ar": "تخفيض محدث",
    "en": "Updated Offer"
  },
  "status": false
}
```
  - `name` (optional, object) — كائن ترجمات الاسم.
  - `status` (optional, boolean) — حالة التفعيل.

- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "message": "Custom label updated successfully"
  }
}
```
- **الشرح:** يحدث الاسم و/أو الحالة للعنصر المحدد.

---

### 1.6 Delete Custom Label
حذف Custom Label واحد.

- **Endpoint:** `DELETE /api/sub_admin/custom_labels/:id`
- **Permission:** `custom_labels:delete`
- **Path Params:**
  - `id` (required, UUID) — معرف الـ Custom Label

- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "message": "Custom label deleted successfully"
  }
}
```
- **الشرح:** يحذف العنصر، وأي منتج كان مرتبطاً به يصبح `custom_label_id = null` تلقائياً (`ON DELETE SET NULL`).

---

### 1.7 Bulk Delete Custom Labels
حذف مجموعة من الـ Custom Labels دفعة واحدة.

- **Endpoint:** `POST /api/sub_admin/custom_labels/bulk-delete` (أو `DELETE /api/sub_admin/custom_labels/bulk`)
- **Permission:** `custom_labels:delete`
- **Body (`application/json`):**
```json
{
  "ids": [
    "79cb0361-f49c-11f1-87dc-c3c8a2d02c6c"
  ]
}
```

- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "message": "Custom labels deleted successfully",
    "deletedCount": 1
  }
}
```

---

## 2. تعديلات Products في Sub Admin (`/products`)

### 2.1 Get Product Lists
جلب القوائم المرتبطة بالمنتج عند الإضافة والتعديل (شاملة `custom_labels` حيث `status = true`).

- **Endpoint:** `GET /api/sub_admin/products/lists`
- **Query Params:**
  - `lang` (optional, default: `"ar"`) — كود اللغة المطلوبة

- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "categories": [{ "id": "...", "name": "..." }],
    "brands": [{ "id": "...", "name": "..." }],
    "discounts": [{ "id": "...", "name": "..." }],
    "flash_discounts": [{ "id": "...", "name": "..." }],
    "taxes": [{ "id": "...", "name": "..." }],
    "warranties": [{ "id": "...", "name": "..." }],
    "custom_labels": [
      {
        "id": "80cf70e2-f49c-11f1-87dc-c3c8a2d02c6c",
        "name": "New Arrival"
      }
    ]
  }
}
```
- **الشرح:** تمت إضافة `custom_labels` التي تحتوي فقط على العناصر ذات `status = true` بصيغة `{ id, name }` مترجمة حسب `lang`.

---

### 2.2 Get Product By ID
جلب تفاصيل المنتج مع بيانات الـ Custom Label المرتبط به.

- **Endpoint:** `GET /api/sub_admin/products/:id`
- **Path Params:**
  - `id` (required, UUID) — معرف المنتج
- **Query Params:**
  - `lang` (optional, default: `"ar"`) — كود اللغة المطلوبة

- **Response (`200 OK` - جزء `custom_label`):**
```json
{
  "success": true,
  "data": {
    "product": {
      "id": "0d31c725-40a4-4e8b-837e-422857664f85",
      "name": "...",
      "custom_label": {
        "id": "80cf70e2-f49c-11f1-87dc-c3c8a2d02c6c",
        "name": "New Arrival"
      }
    }
  }
}
```
- **الشرح:** يرجع `custom_label` بصيغة `{ id, name }` حسب `lang`، أو `null` في حال عدم ارتباط المنتج بأي Custom Label.

---

### 2.3 Create / Update Product (`custom_label_id`)
- **Endpoints:**
  - `POST /api/sub_admin/products`
  - `PUT /api/sub_admin/products/:id`
- **Body Field:**
  - `custom_label_id` (`string (UUID) | null`, **اختياري / not required**)
- **الشرح:** يمكن إرسال `custom_label_id` عند إنشاء أو تعديل المنتج، أو تجاهله، أو إرساله بقيمة `null` لإزالته من المنتج.
