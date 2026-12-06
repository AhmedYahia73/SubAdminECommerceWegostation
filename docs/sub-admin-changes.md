# توثيق تعديلات الـ Sub-Admin APIs

هذا الملف يوثق جميع التعديلات التي تمت على لوحة تحكم الـ `sub_admin` (مع ما يقابلها في الموديلات والـ Multi-Tenancy)، ويشمل شرح التعديلات، الـ APIs، الـ Headers، الـ Params، الـ Body، والـ Responses.

---

## 1. ملخص وشرح التعديلات

### أ) الحذف المتسلسل مع التحقق من الـ `restrict` وحذف الملفات (`delete_children` / `delete_childreen`)
- **المشكلة السابقة**: عند حذف سجل أب مرتبط به أبناء بعلاقة `onDelete: "restrict"`، كان الحذف يفشل بخطأ قاعدة بيانات `500`، وفي بعض الوحدات (مثل `categories` و`roles`) كانت تُحذف الصور أو الصلاحيات قبل فشل الحذف!
- **الحل الجديد**:
  1. تم إضافة معامل اختياري **`delete_children`** (ويقبل أيضاً **`delete_childreen`**) في الـ `query` أو الـ `body`.
  2. **إذا لم يُرسل أو كان `false` (الوضع الافتراضي)**:
     - يتم فحص وجود أبناء مرتبطين بعلاقة `restrict` **قبل** حذف أي ملفات أو سجلات.
     - إذا وُجد أبناء، يتم إرجاع خطأ **`409 Conflict`** برسالة واضحة.
  3. **إذا كان `true`**:
     - يتم تجميع جميع الأبناء والأحفاد المرتبطين.
     - يتم **حذف جميع ملفات وصور الأبناء والأحفاد والأب من السيرفر أولاً** عبر `deleteImage`.
     - ثم يتم حذف سجلات الأبناء والأحفاد من قاعدة البيانات بالترتيب الصحيح، وأخيراً حذف السجل الأب.

#### خريطة العلاقات والملفات التي تُحذف في كل موديول:
| الموديول | الـ Children المحمية بـ `restrict` / المتسلسلة | الملفات التي تُحذف من السيرفر |
| :--- | :--- | :--- |
| **Categories** | الأقسام الفرعية (recursive) + `products` (`category_id`) | `categories.banner`، `categories.cover_image`، `products.image`، `products.gallery`، `product_values.image` |
| **Products** | `product_values` (`cascade`) | `products.image`، `products.gallery`، `product_values.image` |
| **Cities** | `zones` -> `addresses` -> `orders` | `orders.receipt` |
| **Zones** | `addresses` -> `orders` | `orders.receipt` |
| **Addresses** | `orders` (`address_id`) | `orders.receipt` |
| **Roles** | `admins` (`role_id`) + `staff` (`role_id`) + `permissions` | لا يوجد ملفات |

> **ملاحظة**: تم أيضاً تحديث `SuperECommerce` بنفس المنطق لـ `packages` (`userOrders` + حذف `userOrders.receipt`) و`users` (حذف `userOrders.receipt` و`walletOrders.receipt`).

---

### ب) تحويل علاقات إلى `ON DELETE CASCADE`
تم تحويل العلاقات التالية إلى `cascade` في الموديلات وفي `TENANT_TABLE_DEFINITIONS` (مع كود migration تلقائي للـ schemas الحالية عند تشغيل `npm run db:migrate:tenants`):
- `address.customer_id` -> `ON DELETE CASCADE` (بدلاً من `SET NULL`)
- `order_cart.customer_id` -> `ON DELETE CASCADE` (بدلاً من `SET NULL`)
- `order_items.product_id` -> `ON DELETE CASCADE` (بدلاً من `RESTRICT`)

---

### ج) إضافة حقول جديدة في `popups`
تمت إضافة الحقول التالية إلى جدول `popup` في الموديل والـ Validator والـ Controller والـ `tenantSchemaService.ts` في المشروعين:
- `start_date`: `DATE NULL` (صيغة `YYYY-MM-DD`)
- `end_date`: `DATE NULL` (صيغة `YYYY-MM-DD`)
- `status`: `BOOLEAN NOT NULL DEFAULT TRUE`

---

## 2. تفاصيل الـ APIs المحدثة

### المشترك في Headers لجميع طلبات `sub_admin`
| Header | Required | Description | Example |
| :--- | :---: | :--- | :--- |
| `Authorization` | نعم | توكن الأدمن أو الموظف | `Bearer <token>` |
| `x-subdomain` | نعم (أو عبر الدومين) | اسم الـ tenant | `ahmed` |
| `Content-Type` | عند وجود Body | نوع البيانات | `application/json` |

---

### أولاً: APIs الحذف الفردي والجماعي (`categories`, `products`, `cities`, `zones`, `addresses`, `roles`)

#### 1) الحذف الفردي (`DELETE /api/sub_admin/{resource}/:id`)
المسارات المشمولة:
- `DELETE /api/sub_admin/categories/:id`
- `DELETE /api/sub_admin/products/:id`
- `DELETE /api/sub_admin/cities/:id`
- `DELETE /api/sub_admin/zones/:id`
- `DELETE /api/sub_admin/addresses/:id`
- `DELETE /api/sub_admin/roles/:id`

- **Path Params**:
  | Param | Type | Required | Description |
  | :--- | :--- | :---: | :--- |
  | `id` | `string (UUID)` | نعم | معرّف العنصر المراد حذفه |

- **Query Params (أو في Body)**:
  | Key | Type | Required | Default | Description |
  | :--- | :--- | :---: | :---: | :--- |
  | `delete_children` (أو `delete_childreen`) | `boolean` | لا | `false` | عند `true` يحذف الأبناء وملفاتهم من السيرفر قبل حذف الأب |

- **Request Body (اختياري كبديل للـ Query)**:
  ```json
  {
    "delete_children": true
  }
  ```

- **Success Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "data": {
      "message": "Category deleted successfully"
    }
  }
  ```

- **Conflict Response (`409 Conflict` - عندما `delete_children = false` ويوجد أبناء)**:
  ```json
  {
    "success": false,
    "error": {
      "code": 409,
      "message": "Cannot delete category(ies) because they have child categories or products. Pass delete_children=true to delete them.",
      "details": null
    }
  }
  ```

---

#### 2) الحذف الجماعي (`POST /api/sub_admin/{resource}/bulk-delete` أو `DELETE /api/sub_admin/{resource}/bulk`)
- **Request Body**:
  ```json
  {
    "ids": [
      "550e8400-e29b-41d4-a716-446655440000",
      "550e8400-e29b-41d4-a716-446655440001"
    ],
    "delete_children": true
  }
  ```
  *(يمكن أيضاً تمرير `delete_children=true` أو `delete_childreen=true` في Query Params)*

- **Success Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "data": {
      "message": "2 category(ies) deleted successfully",
      "deletedCount": 2
    }
  }
  ```

- **Conflict Response (`409 Conflict`)**:
  نفس صيغة الخطأ `409` في حال وجود أبناء لـ أي سجل في `ids` مع عدم تفعيل `delete_children`.

---

### ثانياً: APIs الـ Popups بعد التحديث

#### 1) إنشاء Popup (`POST /api/sub_admin/popups`)
- **Request Body**:
  ```json
  {
    "name": { "ar": "عرض الشتاء", "en": "Winter Sale" },
    "image": ["data:image/png;base64,..."],
    "link": "https://example.com/sale",
    "description": { "ar": "خصومات تصل إلى 50%", "en": "Up to 50% off" },
    "start_date": "2026-12-01",
    "end_date": "2026-12-31",
    "status": true
  }
  ```
  - `start_date`: اختياري، `YYYY-MM-DD` أو `null`.
  - `end_date`: اختياري، `YYYY-MM-DD` أو `null` (يجب أن يكون `>= start_date` عند وجودهما معاً).
  - `status`: اختياري، `boolean` (الافتراضي `true`).

- **Success Response (`201 Created`)**:
  ```json
  {
    "success": true,
    "data": {
      "message": "Popup created successfully",
      "popup": {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "name": { "ar": "عرض الشتاء", "en": "Winter Sale" },
        "image": ["https://ahmed.wego.com/uploads/img1.png"],
        "link": "https://example.com/sale",
        "description": { "ar": "خصومات تصل إلى 50%", "en": "Up to 50% off" },
        "start_date": "2026-12-01",
        "end_date": "2026-12-31",
        "status": true,
        "createdAt": "2026-12-06T11:10:00.000Z",
        "updatedAt": "2026-12-06T11:10:00.000Z"
      }
    }
  }
  ```

#### 2) تعديل Popup (`PUT /api/sub_admin/popups/:id`)
- **Path Params**: `id` (مطلوب).
- **Request Body**: جميع الحقول اختيارية بما فيها `start_date`, `end_date`, `status`.
- **Success Response (`200 OK`)**: يرجع `message: "Popup updated successfully"` مع كائن `popup` متضمناً `start_date`, `end_date`, `status`.

#### 3) جلب الـ Popups (`GET /api/sub_admin/popups` و `GET /api/sub_admin/popups/:id`)
- **Query Params**:
  - `lang`: اختياري لتحديد لغة `name` و`description`.
  - `page`, `limit`: للـ pagination في `GET /api/sub_admin/popups`.
- **Success Response (`200 OK`)**: تم إضافة `start_date`, `end_date`, `status` لكل عنصر popup في الاستجابة.
