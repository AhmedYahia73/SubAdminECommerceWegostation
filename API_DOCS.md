# توثيق جميع APIs — SubAdminECommerce (WegoStores Multi-Tenancy)

> توثيق شامل لجميع نقاط النهاية (Endpoints) في مشروع `SubAdminECommerce`، يشمل الشرح، الـ Headers، الـ Params، الـ Query، الـ Body، وشكل الـ Response والأخطاء.

---

## فهرس المحتويات

1. [نظرة عامة وبيئة التشغيل (Base URLs & Swagger)](#1-نظرة-عامة-وبيئة-التشغيل)
2. [الـ Headers المشتركة وتعدد المستأجرين (Multi-Tenancy & Auth)](#2-الـ-headers-المشتركة-وتعدد-المستأجرين)
3. [تنسيق الاستجابات والأخطاء والترقيم (Responses, Errors & Pagination)](#3-تنسيق-الاستجابات-والأخطاء-والترقيم)
4. [الحقول متعددة اللغات ورفع الصور (Multilingual & Image Upload)](#4-الحقول-متعددة-اللغات-ورفع-الصور)
5. [نقاط النهاية العامة والرفع (Health & Upload)](#5-نقاط-النهاية-العامة-والرفع)
6. [تسجيل الدخول وإدارة المشرفين (Admins & Auth)](#6-تسجيل-الدخول-وإدارة-المشرفين-admins)
7. [اللغات (Languages)](#7-اللغات-languages)
8. [الأدوار والصلاحيات (Roles & Permissions)](#8-الأدوار-والصلاحيات-roles--permissions)
9. [الموظفون (Staff)](#9-الموظفون-staff)
10. [العملاء (Customers)](#10-العملاء-customers)
11. [العناوين (Addresses)](#11-العناوين-addresses)
12. [المدن (Cities)](#12-المدن-cities)
13. [المناطق (Zones)](#13-المناطق-zones)
14. [التصنيفات (Categories)](#14-التصنيفات-categories)
15. [العلامات التجارية (Brands)](#15-العلامات-التجارية-brands)
16. [المنتجات والمتغيرات (Products & Variants)](#16-المنتجات-والمتغيرات-products)
17. [الخصائص والقيم (Attributes & Values)](#17-الخصائص-والقيم-attributes--values)
18. [الضرائب (Taxes)](#18-الضرائب-taxes)
19. [الخصومات (Discounts)](#19-الخصومات-discounts)
20. [الخصومات السريعة (Flash Discounts)](#20-الخصومات-السريعة-flash-discounts)
21. [الضمانات (Warranties)](#21-الضمانات-warranties)
22. [النوافذ المنبثقة (Popups)](#22-النوافذ-المنبثقة-popups)
23. [طرق الدفع (Payment Methods)](#23-طرق-الدفع-payment-methods)
24. [إعدادات بوابات الدفع (Geidea, Paymob, Kashier, Fawry)](#24-إعدادات-بوابات-الدفع)
25. [روابط الـ Callbacks لبوابات الدفع (Payment Callbacks)](#25-روابط-الـ-callbacks-لبوابات-الدفع)

---

## 1. نظرة عامة وبيئة التشغيل

- **Base Prefix**: `/api`
- **SubAdmin Prefix**: `/api/sub_admin`
- **Local Development URL**: `http://localhost:3001` (أو قيمة `PORT` في `.env`)
- **Production URLs** (من إعدادات `swagger.ts`):
  - `https://wegostores.com`
  - `https://salesbcknd.systego.net`
- **Static Uploaded Files**: `/uploads/<filename>`
- **Swagger UI**:
  - `/docs-api` | `/api-docs` | `/docs` | `/swagger` | `/api/docs-api` | `/api/api-docs` | `/api/docs`
- **OpenAPI JSON**:
  - `/docs-api/json` | `/api-docs/json` | `/docs/json` | `/swagger.json` | `/api/docs-api/json` | `/api/api-docs/json`

---

## 2. الـ Headers المشتركة وتعدد المستأجرين

جميع مسارات `/api/sub_admin/*` و `/api/*_callback` تمر عبر `tenantMiddleware` لتحديد قاعدة بيانات المتجر (Tenant Schema).

### الـ Headers المدعومة في CORS:
`Content-Type`, `Authorization`, `X-Requested-With`, `Accept`, `x-subdomain`, `lang`

### تفاصيل الـ Headers المطلوبة:

| Header | إلزامي؟ | الوصف | مثال |
|---|---|---|---|
| `x-subdomain` | نعم (على جميع مسارات `sub_admin` و `callbacks`) | اسم النطاق الفرعي للمتجر (يقبل `zara` أو `api-zara` ويفضّل `api-<name>` عند البحث في جدول `users` المركزي). يمكن تمريره أيضاً كـ Query `?subdomain=...` أو عبر الـ Hostname مثل `api-zara.wegostores.com`. | `x-subdomain: ahmed` |
| `Authorization` | نعم (على جميع مسارات `sub_admin` عدا `admins/login` و `upload`) | توكن JWT الخاص بالمشرف (يُتحقق من وجوده في جدول `admins` وأن `status = true`). يمكن أيضاً إرساله في Cookie باسم `token`. | `Authorization: Bearer eyJhbGci...` |
| `Content-Type` | حسب الطلب | `application/json` للطلبات العادية، أو `multipart/form-data` للطلبات التي ترفع صوراً. | `application/json` |
| `lang` | اختياري | لغة العرض عند الحاجة (معظم وحدات العرض تقرأ `?lang=ar` أو `?lang=en` من الـ Query). | `lang: ar` |

> **ملاحظة انتهاء الاشتراك**: يتحقق `tenantMiddleware` من أن `users.start_date <= today <= users.end_date` (باستثناء مسارات `*_callback`). في حال انتهاء الاشتراك يُرجع `403 Forbidden`:
```json
{
  "status": false,
  "success": false,
  "message": "Tenant subscription has expired or is inactive",
  "packages": [
    {
      "id": "uuid",
      "name": "الباقة الاحترافية",
      "price": "500.00",
      "orders_from": 0,
      "orders_to": 1000,
      "sort": 1
    }
  ]
}
```

---

## 3. تنسيق الاستجابات والأخطاء والترقيم

### استجابة النجاح القياسية (`SuccessResponse`):
```json
{
  "success": true,
  "data": { ... }
}
```

### استجابة الخطأ القياسية (`errorHandler`):
```json
{
  "success": false,
  "error": {
    "code": 400,
    "message": "Validation failed",
    "details": [
      {
        "field": "body.name",
        "message": "At least the primary language name is required"
      }
    ]
  }
}
```

### أكواد الأخطاء الشائعة:
- `400`: خطأ في البيانات المرسلة (Zod Validation / BadRequest).
- `401`: التوكن مفقود، غير صالح، منتهي الصلاحية، أو حساب الأدمن غير نشط (`status = false`).
- `403`: اشتراك المتجر منتهي أو غير نشط.
- `404`: `Subdomain not found` أو العنصر المطلوب غير موجود أو `Route not found`.
- `409`: تعارض بيانات مكررة (مثل `Email already exists` أو `Phone already exists`).
- `413`: حجم الطلب أو الصورة يتجاوز الحد المسموح.
- `500`: خطأ داخلي في الخادم.

### الترقيم القياسي (Pagination) في جميع نقاط `GET /`:
- **Query Params**:
  - `page` (integer, اختياري، الافتراضي `1`)
  - `limit` (integer, اختياري، الافتراضي `10`)
- **Pagination Object داخل `data`**:
```json
"pagination": {
  "total": 100,
  "page": 1,
  "limit": 10,
  "totalPages": 10
}
```
> نقاط `/select` و `/lists` لا تخضع للترقيم وتُرجع جميع العناصر اللازمة للقوائم المنسدلة.

### الحذف الجماعي القياسي (Bulk Delete):
جميع الوحدات التي تدعم الحذف الجماعي توفر مسارين متطابقين:
- `POST .../bulk-delete`
- `DELETE .../bulk`

**Body**:
```json
{
  "ids": ["uuid-1", "uuid-2"]
}
```
**Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "message": "2 <item>(s) deleted successfully",
    "deletedCount": 2
  }
}
```
*(إذا لم يتم العثور على عناصر مطابقة: `deletedCount: 0`)*

---

## 4. الحقول متعددة اللغات ورفع الصور

### الحقول متعددة اللغات:
- عند الإضافة والتعديل تُرسل كـ JSON Object: `{"ar": "اسم بالعربي", "en": "English Name"}` (اللغة الأولى مطلوبة).
- عند الجلب (`GET`) يُمرّر `?lang=ar` أو `?lang=en`. إذا لم توجد ترجمة للغة المطلوبة يعود النظام تلقائياً إلى `"ar"` ثم إلى أول لغة متاحة.
- بعض الوحدات (`cities`, `zones`, `payment_methods`) تستخدم مصفوفة نصوص `string[]` مثل `["Cairo", "القاهرة"]` بدلاً من Object.

### رفع الصور (يُمنع Base64):
- يمكنك إرسال الطلب بصيغة `multipart/form-data` ورفع ملف الصورة في الحقل المخصص (بحد أقصى `15MB` لكل ملف، `image/*` فقط).
- عند استخدام `multipart/form-data` مع حقول JSON مثل `name` أو `gallery`، أرسلها كـ Stringified JSON وسيتم تحليلها تلقائياً عبر `parseFormDataJson` (مثل `name='{"ar":"هاتف","en":"Phone"}'`).
- أو يمكنك رفع الصورة أولاً عبر `/api/upload` ثم تمرير رابط الصورة كـ URL string داخل `application/json`.

---

## 5. نقاط النهاية العامة والرفع

### 5.1 فحص عمل السيرفر (Health Check)
- **Endpoint**: `GET /api/test`
- **الوصف**: التحقق من أن الـ API يعمل.
- **Headers / Auth**: غير مطلوب.
- **Response (`200`)**:
```json
{
  "message": "API is working! notify token"
}
```

### 5.2 رفع صورة واحدة
- **Endpoint**: `POST /api/upload` (أو `POST /api/sub_admin/upload` مع `x-subdomain`)
- **الوصف**: رفع صورة واحدة وحفظها في مجلد `uploads/` باسم UUID وإرجاع رابطها الكامل.
- **Auth**: غير مطلوب على `/api/upload` (على `/api/sub_admin/upload` يتطلب `x-subdomain` فقط).
- **Headers**: `Content-Type: multipart/form-data`
- **Body (`form-data`)**:
  - `image` (File, **مطلوب**): ملف صورة (`image/*`, حد أقصى 15MB).
- **Response (`201`)**:
```json
{
  "success": true,
  "data": {
    "message": "Image uploaded successfully",
    "url": "https://wegostores.com/uploads/550e8400-e29b-41d4-a716-446655440000.png",
    "filename": "550e8400-e29b-41d4-a716-446655440000.png"
  }
}
```

### 5.3 رفع عدة صور
- **Endpoint**: `POST /api/upload/multiple` (أو `POST /api/sub_admin/upload/multiple`)
- **الوصف**: رفع حتى 10 صور دفعة واحدة.
- **Headers**: `Content-Type: multipart/form-data`
- **Body (`form-data`)**:
  - `images` (File[], **مطلوب**): حتى 10 ملفات صور (`image/*`).
- **Response (`201`)**:
```json
{
  "success": true,
  "data": {
    "message": "Images uploaded successfully",
    "urls": [
      "https://wegostores.com/uploads/uuid1.png",
      "https://wegostores.com/uploads/uuid2.jpg"
    ],
    "count": 2
  }
}
```

---

## 6. تسجيل الدخول وإدارة المشرفين (Admins)

**Base Path**: `/api/sub_admin/admins`  
**Headers**: `x-subdomain` (جميع المسارات)، `Authorization: Bearer <token>` (جميع المسارات عدا `/login`).

### 6.1 تسجيل دخول مشرف المتجر (Admin Login)
- **Endpoint**: `POST /api/sub_admin/admins/login`
- **الوصف**: تسجيل دخول المشرف في متجره باستخدام البريد الإلكتروني أو الهاتف وكلمة المرور، وإرجاع JWT Token صالح لمدة 7 أيام. (لا يتطلب `Authorization`).
- **Body (`application/json`)**:
  - `email` (string, email, اختياري)
  - `phone` (string, اختياري)
  - `identifier` (string, اختياري - يقبل بريد أو هاتف؛ أيضاً يدعم الـ Controller `emailOrPhone` و `username`)
  - `password` (string, **مطلوب**)
  > يجب إرسال واحد على الأقل من: `email` أو `phone` أو `identifier`.
```json
{
  "email": "admin@store.com",
  "password": "secret123"
}
```
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "message": "Admin login successful",
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "admin": {
      "id": "uuid",
      "name": "Ahmed Admin",
      "email": "admin@store.com",
      "phone": "+201012345678",
      "role_id": "uuid",
      "role_name": "admin",
      "status": true
    }
  }
}
```

### 6.2 جلب جميع المشرفين (Paginated)
- **Endpoint**: `GET /api/sub_admin/admins`
- **Query Params**: `page`, `limit`
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "admins": [
      {
        "id": "uuid",
        "name": "Ahmed",
        "email": "admin@store.com",
        "phone": "+201012345678",
        "role_id": "uuid",
        "role_name": "admin",
        "status": true,
        "createdAt": "2026-10-12T10:00:00.000Z",
        "updatedAt": "2026-10-12T10:00:00.000Z"
      }
    ],
    "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

### 6.3 قوائم العلاقات للمشرفين (Lists)
- **Endpoint**: `GET /api/sub_admin/admins/lists`
- **الوصف**: إرجاع قائمة الأدوار (`roles`) اللازمة عند إنشاء أو تعديل مشرف.
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "roles": [{ "id": "uuid", "name": "admin" }]
  }
}
```

### 6.4 قائمة اختيار المشرفين (Select)
- **Endpoint**: `GET /api/sub_admin/admins/select`
- **الوصف**: إرجاع المشرفين النشطين فقط (`status = true`) بصيغة `{ id, name }`.
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "admins": [{ "id": "uuid", "name": "Ahmed" }]
  }
}
```

### 6.5 جلب مشرف محدد
- **Endpoint**: `GET /api/sub_admin/admins/:id`
- **Path Params**: `id` (UUID, **مطلوب**)
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "admin": {
      "id": "uuid",
      "name": "Ahmed",
      "email": "admin@store.com",
      "phone": "+201012345678",
      "role_id": "uuid",
      "role_name": "admin",
      "status": true,
      "createdAt": "...",
      "updatedAt": "..."
    }
  }
}
```

### 6.6 إنشاء مشرف جديد
- **Endpoint**: `POST /api/sub_admin/admins`
- **Body (`application/json`)**:
  - `name` (string, **مطلوب**)
  - `email` (string, email, **مطلوب** - فريد)
  - `phone` (string, **مطلوب** - فريد)
  - `password` (string, min 6, **مطلوب**)
  - `role_id` (UUID, **مطلوب**)
  - `status` (boolean, اختياري، الافتراضي `true`)
- **Response (`201`)**: `{ "success": true, "data": { "message": "Admin created successfully" } }`

### 6.7 تعديل مشرف
- **Endpoint**: `PUT /api/sub_admin/admins/:id`
- **Path Params**: `id` (UUID, **مطلوب**)
- **Body**: نفس حقول الإنشاء وجميعها اختيارية (`name`, `email`, `phone`, `password`, `role_id`, `status`).
- **Response (`200`)**: `{ "success": true, "data": { "message": "Admin updated successfully" } }`

### 6.8 حذف مشرف & الحذف الجماعي
- **Endpoint**: `DELETE /api/sub_admin/admins/:id` (`id`: UUID) -> `{ "message": "Admin deleted successfully" }`
- **Bulk**: `POST /api/sub_admin/admins/bulk-delete` أو `DELETE /api/sub_admin/admins/bulk` (`body: { ids: string[] }`)

---

## 7. اللغات (Languages)

**Base Path**: `/api/sub_admin/languages`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

### 7.1 جلب جميع اللغات (Paginated)
- **Endpoint**: `GET /api/sub_admin/languages`
- **Query Params**: `page`, `limit`
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "languages": [
      { "id": "uuid", "name": "ar", "status": true, "createdAt": "...", "updatedAt": "..." }
    ],
    "pagination": { "total": 2, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

### 7.2 قائمة اختيار اللغات (Select)
- **Endpoint**: `GET /api/sub_admin/languages/select`
- **الوصف**: إرجاع اللغات النشطة فقط (`status = true`).
- **Response (`200`)**: `{ "success": true, "data": { "languages": [{ "id": "uuid", "name": "ar" }] } }`

### 7.3 جلب لغة محددة
- **Endpoint**: `GET /api/sub_admin/languages/:id`
- **Path Params**: `id` (UUID)
- **Response (`200`)**: `{ "success": true, "data": { "language": { "id": "uuid", "name": "ar", "status": true, ... } } }`

### 7.4 إنشاء لغة
- **Endpoint**: `POST /api/sub_admin/languages`
- **Body**: `name` (string, **مطلوب**), `status` (boolean, اختياري، الافتراضي `true`)
- **Response (`201`)**: `{ "success": true, "data": { "message": "Language created successfully" } }`

### 7.5 تعديل لغة
- **Endpoint**: `PUT /api/sub_admin/languages/:id`
- **Path Params**: `id` (UUID)
- **Body**: `name` (string, اختياري), `status` (boolean, اختياري)
- **Response (`200`)**: `{ "success": true, "data": { "message": "Language updated successfully" } }`

### 7.6 حذف لغة & الحذف الجماعي
- **Endpoint**: `DELETE /api/sub_admin/languages/:id` (`id`: UUID)
- **Bulk**: `POST /api/sub_admin/languages/bulk-delete` أو `DELETE /api/sub_admin/languages/bulk`

---

## 8. الأدوار والصلاحيات (Roles & Permissions)

**Base Path**: `/api/sub_admin/roles`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

### 8.1 جلب جميع الأدوار مع صلاحياتها (Paginated)
- **Endpoint**: `GET /api/sub_admin/roles`
- **Query Params**: `page`, `limit`
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "roles": [
      {
        "id": "uuid",
        "name": "Manager",
        "createdAt": "...",
        "updatedAt": "...",
        "permissions": [
          {
            "id": "uuid",
            "permission": "products",
            "actions": ["view", "create", "edit", "delete"],
            "createdAt": "...",
            "updatedAt": "..."
          }
        ]
      }
    ],
    "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

### 8.2 قائمة اختيار الأدوار
- **Endpoint**: `GET /api/sub_admin/roles/select`
- **Response (`200`)**: `{ "success": true, "data": { "roles": [{ "id": "uuid", "name": "Manager" }] } }`

### 8.3 جلب دور محدد بصلاحياته
- **Endpoint**: `GET /api/sub_admin/roles/:id`
- **Path Params**: `id` (string)
- **Response (`200`)**: `{ "success": true, "data": { "role": { "id": "uuid", "name": "...", "permissions": [...] } } }`

### 8.4 إنشاء دور مع صلاحيات متعددة
- **Endpoint**: `POST /api/sub_admin/roles`
- **Body**:
  - `name` (string, **مطلوب**)
  - `permissions` (array, اختياري): كل عنصر `{ id?: string, permission: string, actions: string[] }` (يجب وجود `action` واحد على الأقل).
```json
{
  "name": "Editor",
  "permissions": [
    { "permission": "products", "actions": ["view", "create", "edit"] }
  ]
}
```
- **Response (`201`)**:
```json
{
  "success": true,
  "data": {
    "message": "Role and permissions created successfully",
    "role": { "id": "uuid", "name": "Editor", "permissions": [...] }
  }
}
```

### 8.5 تعديل دور ومزامنة صلاحياته
- **Endpoint**: `PUT /api/sub_admin/roles/:id`
- **Path Params**: `id` (string)
- **Body**: `name` (string, اختياري), `permissions` (array, اختياري — يتم تحديث الموجود بالـ `id` أو اسم `permission` وإضافة الجديد وحذف ما لم يُرسل).
- **Response (`200`)**: `{ "success": true, "data": { "message": "Role updated successfully", "role": { ... } } }`

### 8.6 حذف دور (وحذف صلاحياته) & الحذف الجماعي
- **Endpoint**: `DELETE /api/sub_admin/roles/:id`
- **Bulk**: `POST /api/sub_admin/roles/bulk-delete` أو `DELETE /api/sub_admin/roles/bulk`

### 8.7 إضافة صلاحية لدور محدد
- **Endpoint**: `POST /api/sub_admin/roles/:id/permissions`
- **Path Params**: `id` (Role ID)
- **Body**: `permission` (string, **مطلوب**), `actions` (string[], min 1, **مطلوب**)
- **Response (`201`)**:
```json
{
  "success": true,
  "data": {
    "message": "Permission added to role successfully",
    "permission": { "id": "uuid", "role_id": "uuid", "permission": "orders", "actions": ["view"] }
  }
}
```

### 8.8 تعديل صلاحية منفردة
- **Endpoint**: `PUT /api/sub_admin/roles/permissions/:permissionId`
- **Path Params**: `permissionId` (string)
- **Body**: `permission` (string, اختياري), `actions` (string[], اختياري)
- **Response (`200`)**: `{ "success": true, "data": { "message": "Permission updated successfully" } }`

### 8.9 حذف صلاحية منفردة
- **Endpoint**: `DELETE /api/sub_admin/roles/permissions/:permissionId`
- **Path Params**: `permissionId` (string)
- **Response (`200`)**: `{ "success": true, "data": { "message": "Permission deleted successfully" } }`

---

## 9. الموظفون (Staff)

**Base Path**: `/api/sub_admin/staff`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

### 9.1 جلب جميع الموظفين (Paginated)
- **Endpoint**: `GET /api/sub_admin/staff`
- **Query Params**: `page`, `limit`
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "staff": [
      {
        "id": "uuid",
        "name": "Ali",
        "email": "ali@store.com",
        "phone": "+201012345678",
        "role_id": "uuid",
        "role_name": "Sales",
        "createdAt": "...",
        "updatedAt": "..."
      }
    ],
    "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

### 9.2 قوائم العلاقات للموظفين (Lists)
- **Endpoint**: `GET /api/sub_admin/staff/lists`
- **Response (`200`)**: `{ "success": true, "data": { "roles": [{ "id": "uuid", "name": "Sales" }] } }`

### 9.3 قائمة اختيار الموظفين (Select)
- **Endpoint**: `GET /api/sub_admin/staff/select`
- **Response (`200`)**: `{ "success": true, "data": { "staff": [{ "id": "uuid", "name": "Ali" }] } }`

### 9.4 جلب موظف محدد
- **Endpoint**: `GET /api/sub_admin/staff/:id` (`id`: UUID)
- **Response (`200`)**: `{ "success": true, "data": { "staff": { "id": "uuid", "name": "...", "role_id": "...", "role_name": "...", ... } } }`

### 9.5 إنشاء موظف
- **Endpoint**: `POST /api/sub_admin/staff`
- **Body**: `name` (string, **مطلوب**), `email` (email, **مطلوب** - فريد), `phone` (string, **مطلوب** - فريد), `password` (string, min 6, **مطلوب**), `role_id` (UUID, **مطلوب**)
- **Response (`201`)**: `{ "success": true, "data": { "message": "Staff member created successfully" } }`

### 9.6 تعديل موظف
- **Endpoint**: `PUT /api/sub_admin/staff/:id` (`id`: UUID)
- **Body**: `name`, `email`, `phone`, `password`, `role_id` (جميعها اختيارية)
- **Response (`200`)**: `{ "success": true, "data": { "message": "Staff member updated successfully" } }`

### 9.7 حذف موظف & الحذف الجماعي
- **Endpoint**: `DELETE /api/sub_admin/staff/:id`
- **Bulk**: `POST /api/sub_admin/staff/bulk-delete` أو `DELETE /api/sub_admin/staff/bulk`

---

## 10. العملاء (Customers)

**Base Path**: `/api/sub_admin/customers`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

### 10.1 جلب جميع العملاء (Paginated)
- **Endpoint**: `GET /api/sub_admin/customers`
- **Query Params**: `page`, `limit`
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "customers": [
      {
        "id": "uuid",
        "name": "Mona",
        "phone": "+201099999999",
        "email": "mona@example.com",
        "order_num": 0,
        "order_sum": 0,
        "image": "https://wegostores.com/uploads/...",
        "createdAt": "...",
        "updatedAt": "..."
      }
    ],
    "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

### 10.2 قائمة اختيار العملاء
- **Endpoint**: `GET /api/sub_admin/customers/select`
- **Response (`200`)**: `{ "success": true, "data": { "customers": [{ "id": "uuid", "name": "Mona" }] } }`

### 10.3 جلب عميل محدد
- **Endpoint**: `GET /api/sub_admin/customers/:id` (`id`: UUID)
- **Response (`200`)**: `{ "success": true, "data": { "customer": { ... } } }` (بدون `password`).

### 10.4 إنشاء عميل
- **Endpoint**: `POST /api/sub_admin/customers`
- **Content-Type**: `multipart/form-data` (حقل الصورة `image`) أو `application/json` (حقل `image` كـ URL).
- **Body**:
  - `name` (string, **مطلوب**)
  - `phone` (string, **مطلوب** - فريد)
  - `email` (string, email, **مطلوب** - فريد)
  - `password` (string, min 6, **مطلوب**)
  - `order_num` (integer, اختياري، الافتراضي `0`)
  - `order_sum` (integer, اختياري، الافتراضي `0`)
  - `image` (File أو URL string أو null, اختياري)
- **Response (`201`)**: `{ "success": true, "data": { "message": "Customer created successfully" } }`

### 10.5 تعديل عميل
- **Endpoint**: `PUT /api/sub_admin/customers/:id` (`id`: UUID)
- **Content-Type**: `multipart/form-data` أو `application/json`
- **Body**: نفس الحقول وجميعها اختيارية (إرسال `image: null` أو `""` يحذف الصورة القديمة).
- **Response (`200`)**: `{ "success": true, "data": { "message": "Customer updated successfully" } }`

### 10.6 حذف عميل & الحذف الجماعي
- **Endpoint**: `DELETE /api/sub_admin/customers/:id` (يحذف صورة العميل من `uploads/` قبل حذف السجل)
- **Bulk**: `POST /api/sub_admin/customers/bulk-delete` أو `DELETE /api/sub_admin/customers/bulk`

---

## 11. العناوين (Addresses)

**Base Path**: `/api/sub_admin/addresses`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

### 11.1 جلب عناوين عميل محدد (Paginated)
- **Endpoint**: `GET /api/sub_admin/addresses`
- **Query Params**:
  - `customer_id` (UUID, **إلزامي**)
  - `page`, `limit` (اختياري)
- **Response (`200`)** *(يُضاف حقل `map_url` تلقائياً عند وجود `lat` و `lng`)*:
```json
{
  "success": true,
  "data": {
    "addresses": [
      {
        "id": "uuid",
        "customer_id": "uuid",
        "customer_name": "Mona",
        "city_id": "uuid",
        "zone_id": "uuid",
        "building_num": "12",
        "floor": "3",
        "address": "12 El Tahrir St",
        "street": "Tahrir",
        "additional_data": "Near Metro",
        "lat": "30.0444",
        "lng": "31.2357",
        "map_url": "https://www.google.com/maps/search/?api=1&query=30.0444,31.2357",
        "createdAt": "...",
        "updatedAt": "..."
      }
    ],
    "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

### 11.2 قوائم العلاقات للعناوين (Lists)
- **Endpoint**: `GET /api/sub_admin/addresses/lists`
- **الوصف**: إرجاع العملاء والمدن النشطة والمناطق النشطة لملء نموذج إضافة/تعديل العنوان.
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "customers": [{ "id": "uuid", "name": "Mona" }],
    "cities": [{ "id": "uuid", "name": "Cairo" }],
    "zones": [{ "id": "uuid", "name": "Nasr City", "city_id": "uuid" }]
  }
}
```

### 11.3 جلب عنوان محدد
- **Endpoint**: `GET /api/sub_admin/addresses/:id` (`id`: UUID)
- **Response (`200`)**: `{ "success": true, "data": { "address": { ..., "map_url": "..." } } }`

### 11.4 إنشاء عنوان
- **Endpoint**: `POST /api/sub_admin/addresses`
- **Body**:
  - `customer_id` (UUID, **مطلوب**)
  - `city_id` (UUID, **مطلوب**)
  - `zone_id` (UUID, **مطلوب**)
  - `address` (string, **مطلوب**)
  - `building_num`, `floor`, `street`, `additional_data` (string | null, اختياري)
  - `lat`, `lng` (number | string | null, اختياري)
- **Response (`201`)**: `{ "success": true, "data": { "message": "Address created successfully" } }`

### 11.5 تعديل عنوان
- **Endpoint**: `PUT /api/sub_admin/addresses/:id` (`id`: UUID)
- **Body**: نفس حقول الإنشاء وجميعها اختيارية.
- **Response (`200`)**: `{ "success": true, "data": { "message": "Address updated successfully" } }`

### 11.6 حذف عنوان & الحذف الجماعي
- **Endpoint**: `DELETE /api/sub_admin/addresses/:id`
- **Bulk**: `POST /api/sub_admin/addresses/bulk-delete` أو `DELETE /api/sub_admin/addresses/bulk`

---

## 12. المدن (Cities)

**Base Path**: `/api/sub_admin/cities`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

### 12.1 جلب جميع المدن (Paginated)
- **Endpoint**: `GET /api/sub_admin/cities`
- **Query Params**: `page`, `limit`
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "cities": [
      { "id": "uuid", "name": ["Cairo", "القاهرة"], "status": true, "createdAt": "...", "updatedAt": "..." }
    ],
    "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

### 12.2 قائمة اختيار المدن
- **Endpoint**: `GET /api/sub_admin/cities/select` *(النشطة فقط، `name` يرجع أول عنصر في المصفوفة)*
- **Response (`200`)**: `{ "success": true, "data": { "cities": [{ "id": "uuid", "name": "Cairo" }] } }`

### 12.3 جلب مدينة محددة
- **Endpoint**: `GET /api/sub_admin/cities/:id` (`id`: UUID)
- **Response (`200`)**: `{ "success": true, "data": { "city": { ... } } }`

### 12.4 إنشاء مدينة
- **Endpoint**: `POST /api/sub_admin/cities`
- **Body**: `name` (`string[]`, min 1, **مطلوب**), `status` (boolean, اختياري، الافتراضي `true`)
- **Response (`201`)**: `{ "success": true, "data": { "message": "City created successfully" } }`

### 12.5 تعديل مدينة
- **Endpoint**: `PUT /api/sub_admin/cities/:id` (`id`: UUID)
- **Body**: `name` (`string[]`, اختياري), `status` (boolean, اختياري)
- **Response (`200`)**: `{ "success": true, "data": { "message": "City updated successfully" } }`

### 12.6 حذف مدينة & الحذف الجماعي
- **Endpoint**: `DELETE /api/sub_admin/cities/:id`
- **Bulk**: `POST /api/sub_admin/cities/bulk-delete` أو `DELETE /api/sub_admin/cities/bulk`

---

## 13. المناطق (Zones)

**Base Path**: `/api/sub_admin/zones`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

### 13.1 جلب جميع المناطق (Paginated)
- **Endpoint**: `GET /api/sub_admin/zones`
- **Query Params**: `page`, `limit`
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "zones": [
      { "id": "uuid", "name": ["Nasr City", "مدينة نصر"], "city_id": "uuid", "status": true, "createdAt": "...", "updatedAt": "..." }
    ],
    "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

### 13.2 قوائم العلاقات للمناطق (Lists)
- **Endpoint**: `GET /api/sub_admin/zones/lists`
- **Response (`200`)**: `{ "success": true, "data": { "cities": [{ "id": "uuid", "name": "Cairo" }] } }`

### 13.3 قائمة اختيار المناطق (Select)
- **Endpoint**: `GET /api/sub_admin/zones/select` *(النشطة فقط)*
- **Response (`200`)**: `{ "success": true, "data": { "zones": [{ "id": "uuid", "name": "Nasr City", "city_id": "uuid" }] } }`

### 13.4 جلب منطقة محددة
- **Endpoint**: `GET /api/sub_admin/zones/:id` (`id`: UUID)
- **Response (`200`)**: `{ "success": true, "data": { "zone": { ... } } }`

### 13.5 إنشاء منطقة
- **Endpoint**: `POST /api/sub_admin/zones`
- **Body**: `name` (`string[]`, min 1, **مطلوب**), `city_id` (UUID, **مطلوب**), `status` (boolean, اختياري، الافتراضي `true`)
- **Response (`201`)**: `{ "success": true, "data": { "message": "Zone created successfully" } }`

### 13.6 تعديل منطقة
- **Endpoint**: `PUT /api/sub_admin/zones/:id` (`id`: UUID)
- **Body**: `name` (`string[]`, اختياري), `city_id` (UUID, اختياري), `status` (boolean, اختياري)
- **Response (`200`)**: `{ "success": true, "data": { "message": "Zone updated successfully" } }`

### 13.7 حذف منطقة & الحذف الجماعي
- **Endpoint**: `DELETE /api/sub_admin/zones/:id`
- **Bulk**: `POST /api/sub_admin/zones/bulk-delete` أو `DELETE /api/sub_admin/zones/bulk`

---

## 14. التصنيفات (Categories)

**Base Path**: `/api/sub_admin/categories`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

### 14.1 جلب جميع التصنيفات (Paginated)
- **Endpoint**: `GET /api/sub_admin/categories`
- **Query Params**: `page`, `limit`, `lang`
- **Response (`200`)**:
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
        "banner": "https://wegostores.com/uploads/...",
        "icon": "https://wegostores.com/uploads/...",
        "cover_image": "https://wegostores.com/uploads/...",
        "createdAt": "...",
        "updatedAt": "..."
      }
    ],
    "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

### 14.2 قائمة اختيار التصنيفات (Select)
- **Endpoint**: `GET /api/sub_admin/categories/select`
- **Query Params**: `lang`
- **Response (`200`)**: `{ "success": true, "data": { "categories": [{ "id": "uuid", "name": "إلكترونيات" }] } }`

### 14.3 جلب تصنيف محدد
- **Endpoint**: `GET /api/sub_admin/categories/:id` (`id`: UUID)
- **Query Params**: `lang`
- **Response (`200`)**: `{ "success": true, "data": { "category": { ..., "name": { "ar": "...", "en": "..." }, "localized_name": "..." } } }`

### 14.4 إنشاء تصنيف
- **Endpoint**: `POST /api/sub_admin/categories`
- **Content-Type**: `multipart/form-data` (الحقول: `banner`, `icon`, `cover_image` كل منها بحد أقصى ملف واحد) أو `application/json` (روابط).
- **Body**:
  - `name` (`Record<string, string>`, **مطلوب** - اللغة الأولى مطلوبة)
  - `category_id` (UUID | null, اختياري - للتصنيف الأب)
  - `order_number` (integer, اختياري، الافتراضي `0`)
  - `banner` (File | string | null, اختياري)
  - `icon` (File | string | null, اختياري)
  - `cover_image` (File | string | null, اختياري)
- **Response (`201`)**: `{ "success": true, "data": { "message": "Category created successfully" } }`

### 14.5 تعديل تصنيف
- **Endpoint**: `PUT /api/sub_admin/categories/:id` (`id`: UUID)
- **Content-Type**: `multipart/form-data` أو `application/json`
- **Body**: نفس حقول الإنشاء وجميعها اختيارية (إرسال `null` أو `""` لأي صورة يحذفها).
- **Response (`200`)**: `{ "success": true, "data": { "message": "Category updated successfully" } }`

### 14.6 حذف تصنيف & الحذف الجماعي
- **Endpoint**: `DELETE /api/sub_admin/categories/:id` (يحذف `banner`, `icon`, `cover_image` من القرص قبل حذف السجل)
- **Bulk**: `POST /api/sub_admin/categories/bulk-delete` أو `DELETE /api/sub_admin/categories/bulk`

---

## 15. العلامات التجارية (Brands)

**Base Path**: `/api/sub_admin/brands`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

### 15.1 جلب جميع العلامات التجارية (Paginated)
- **Endpoint**: `GET /api/sub_admin/brands`
- **Query Params**: `page`, `limit`
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "brands": [
      { "id": "uuid", "name": "Nike", "logo": "https://wegostores.com/uploads/...", "createdAt": "...", "updatedAt": "..." }
    ],
    "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

### 15.2 قائمة اختيار العلامات التجارية
- **Endpoint**: `GET /api/sub_admin/brands/select`
- **Response (`200`)**: `{ "success": true, "data": { "brands": [{ "id": "uuid", "name": "Nike" }] } }`

### 15.3 جلب علامة تجارية محددة
- **Endpoint**: `GET /api/sub_admin/brands/:id` (`id`: UUID)
- **Response (`200`)**: `{ "success": true, "data": { "brand": { ... } } }`

### 15.4 إنشاء علامة تجارية
- **Endpoint**: `POST /api/sub_admin/brands`
- **Content-Type**: `multipart/form-data` (حقل `logo`) أو `application/json` (رابط `logo`).
- **Body**: `name` (string, **مطلوب**), `logo` (File | string, **مطلوب**)
- **Response (`201`)**: `{ "success": true, "data": { "message": "Brand created successfully" } }`

### 15.5 تعديل علامة تجارية
- **Endpoint**: `PUT /api/sub_admin/brands/:id` (`id`: UUID)
- **Body**: `name` (string, اختياري), `logo` (File | string, اختياري)
- **Response (`200`)**: `{ "success": true, "data": { "message": "Brand updated successfully" } }`

### 15.6 حذف علامة تجارية & الحذف الجماعي
- **Endpoint**: `DELETE /api/sub_admin/brands/:id` (يحذف `logo` من القرص)
- **Bulk**: `POST /api/sub_admin/brands/bulk-delete` أو `DELETE /api/sub_admin/brands/bulk`

---

## 16. المنتجات والمتغيرات (Products)

**Base Path**: `/api/sub_admin/products`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

### 16.1 جلب جميع المنتجات (Paginated)
- **Endpoint**: `GET /api/sub_admin/products`
- **Query Params**: `page`, `limit`, `lang`
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "products": [
      {
        "id": "uuid",
        "name": "آيفون 15",
        "names": { "ar": "آيفون 15", "en": "iPhone 15" },
        "description": "وصف المنتج",
        "descriptions": { "ar": "وصف المنتج", "en": "Product desc" },
        "category": { "id": "uuid", "name": "موبايلات" },
        "sub_category": { "id": "uuid" },
        "brand": { "id": "uuid", "name": "Apple" },
        "discount": { "id": "uuid", "name": "خصم الصيف" },
        "flash_discount": null,
        "tax": { "id": "uuid", "name": "ضريبة القيمة المضافة" },
        "warranty": { "id": "uuid", "name": "ضمان سنة" },
        "warrantly_note": "يشمل العيوب المصنعية",
        "today_deal": false,
        "free_shipping": true,
        "shipping_days": 3,
        "image": "https://wegostores.com/uploads/main.png",
        "gallery": ["https://wegostores.com/uploads/g1.png"],
        "published": true,
        "variants": [
          {
            "id": "uuid",
            "product_id": "uuid",
            "value_ids": ["val-uuid-1", "val-uuid-2"],
            "sku": "IP15-BLK-128",
            "quantity": 10,
            "price": "45000.00",
            "image": "https://wegostores.com/uploads/v1.png",
            "createdAt": "...",
            "updatedAt": "..."
          }
        ],
        "createdAt": "...",
        "updatedAt": "..."
      }
    ],
    "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

### 16.2 قوائم العلاقات للمنتجات (Lists)
- **Endpoint**: `GET /api/sub_admin/products/lists`
- **Query Params**: `lang`
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "categories": [{ "id": "uuid", "name": "..." }],
    "brands": [{ "id": "uuid", "name": "..." }],
    "discounts": [{ "id": "uuid", "name": "..." }],
    "flash_discounts": [{ "id": "uuid", "name": "..." }],
    "taxes": [{ "id": "uuid", "name": "..." }],
    "warranties": [{ "id": "uuid", "name": "..." }]
  }
}
```
*(ملاحظة: `discounts`, `flash_discounts`, `taxes` تجلب العناصر النشطة فقط `status = true`)*.

### 16.3 قائمة اختيار المنتجات (Select)
- **Endpoint**: `GET /api/sub_admin/products/select`
- **Query Params**: `lang`
- **الوصف**: المنتجات المنشورة فقط (`published = true`).
- **Response (`200`)**: `{ "success": true, "data": { "products": [{ "id": "uuid", "name": "..." }] } }`

### 16.4 جلب منتج محدد
- **Endpoint**: `GET /api/sub_admin/products/:id` (`id`: UUID)
- **Query Params**: `lang`
- **Response (`200`)**: `{ "success": true, "data": { "product": { ... } } }` (نفس بنية العنصر في `getAllProducts`).

### 16.5 إنشاء منتج
- **Endpoint**: `POST /api/sub_admin/products`
- **Content-Type**: `multipart/form-data` (`image`: ملف واحد بحد أقصى، `gallery`: حتى 10 ملفات) أو `application/json`.
- **Body**:
  - `name` (`Record<string, string>`, **مطلوب**)
  - `description` (`Record<string, string> | null`, اختياري)
  - `category_id` (UUID, **مطلوب**)
  - `sub_category_id` (UUID | null, اختياري)
  - `brand_id` (UUID | null, اختياري)
  - `discount_id` (UUID | null, اختياري)
  - `flash_discount_id` (UUID | null, اختياري)
  - `tax_id` (UUID | null, اختياري)
  - `warrantly_id` (UUID | null, اختياري — لاحظ التهجئة `warrantly_id`)
  - `warrantly_note` (string | null, اختياري)
  - `today_deal` (boolean, اختياري، الافتراضي `false`)
  - `free_shipping` (boolean, اختياري، الافتراضي `false`)
  - `shipping_days` (integer, اختياري، الافتراضي `0`)
  - `published` (boolean, اختياري، الافتراضي `true`)
  - `image` (File | string, **مطلوب** - الصورة الرئيسية)
  - `gallery` (File[] | string[] | null, اختياري)
  - `product_values` (array, اختياري - المتغيرات):
    - `value_ids` (`string[]`, min 1, **مطلوب**)
    - `sku` (string | null, اختياري)
    - `quantity` (integer, الافتراضي `1`)
    - `price` (number | string `^\d+(\.\d{1,2})?$`, الافتراضي `0`)
    - `image` (string | null, اختياري)
- **Response (`201`)**:
```json
{
  "success": true,
  "data": {
    "message": "Product created successfully",
    "id": "uuid"
  }
}
```

### 16.6 تعديل منتج
- **Endpoint**: `PUT /api/sub_admin/products/:id` (`id`: UUID)
- **Content-Type**: `multipart/form-data` أو `application/json`
- **Body**: نفس حقول الإنشاء وجميعها اختيارية. عند إرسال `gallery` يتم حذف الصور المحذوفة من القرص؛ وعند إرسال `product_values` يتم استبدال المتغيرات القديمة بالجديدة وحذف صور المتغيرات غير المحتفظ بها.
- **Response (`200`)**: `{ "success": true, "data": { "message": "Product updated successfully" } }`

### 16.7 حذف منتج & الحذف الجماعي
- **Endpoint**: `DELETE /api/sub_admin/products/:id` (يحذف الصورة الرئيسية + الجاليري + صور المتغيرات + المتغيرات ثم المنتج)
- **Bulk**: `POST /api/sub_admin/products/bulk-delete` أو `DELETE /api/sub_admin/products/bulk`

---

## 17. الخصائص والقيم (Attributes & Values)

**Base Path**: `/api/sub_admin/attributes`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

### 17.1 جلب جميع الخصائص وقيمها (Paginated)
- **Endpoint**: `GET /api/sub_admin/attributes`
- **Query Params**: `page`, `limit`, `lang`
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "attributes": [
      {
        "id": "uuid",
        "name": "اللون",
        "names": { "ar": "اللون", "en": "Color" },
        "createdAt": "...",
        "updatedAt": "...",
        "values": [
          {
            "id": "uuid",
            "name": "أحمر",
            "names": { "ar": "أحمر", "en": "Red" },
            "createdAt": "...",
            "updatedAt": "..."
          }
        ]
      }
    ],
    "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

### 17.2 قائمة اختيار الخصائص مع قيمها (Select / Lists)
- **Endpoints**: `GET /api/sub_admin/attributes/select` و `GET /api/sub_admin/attributes/lists`
- **Query Params**: `lang`
- **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "attributes": [
      {
        "id": "uuid",
        "name": "اللون",
        "values": [{ "id": "uuid", "name": "أحمر" }]
      }
    ]
  }
}
```

### 17.3 جلب خاصية محددة
- **Endpoint**: `GET /api/sub_admin/attributes/:id` (`id`: string, Query: `lang`)
- **Response (`200`)**: `{ "success": true, "data": { "attribute": { ... } } }`

### 17.4 إنشاء خاصية مع قيم اختيارية
- **Endpoint**: `POST /api/sub_admin/attributes`
- **Body**:
  - `name` (`Record<string, string>`, **مطلوب**)
  - `values` (`Array<{ name: Record<string, string> }>`, اختياري)
- **Response (`201`)**: `{ "success": true, "data": { "message": "Attribute and its values created successfully", "id": "uuid" } }`

### 17.5 تعديل خاصية ومزامنة قيمها
- **Endpoint**: `PUT /api/sub_admin/attributes/:id`
- **Body**:
  - `name` (`Record<string, string>`, اختياري)
  - `values` (`Array<{ id?: string, name: Record<string, string> }>`, اختياري - يحدّث الموجودة، يضيف الجديدة، ويحذف المحذوفة)
- **Response (`200`)**: `{ "success": true, "data": { "message": "Attribute updated successfully" } }`

### 17.6 حذف خاصية & الحذف الجماعي
- **Endpoint**: `DELETE /api/sub_admin/attributes/:id`
- **Bulk**: `POST /api/sub_admin/attributes/bulk-delete` أو `DELETE /api/sub_admin/attributes/bulk`

### 17.7 إدارة القيم (Values) بشكل مستقل
- **إضافة قيمة لخاصية**: `POST /api/sub_admin/attributes/:id/values`
  - **Body**: `{ "name": { "ar": "أزرق", "en": "Blue" } }`
  - **Response (`201`)**: `{ "success": true, "data": { "message": "Value added to attribute successfully" } }`
- **تعديل قيمة**: `PUT /api/sub_admin/attributes/values/:valueId`
  - **Body**: `{ "name": { "ar": "أزرق غامق", "en": "Dark Blue" } }`
  - **Response (`200`)**: `{ "success": true, "data": { "message": "Value updated successfully" } }`
- **حذف قيمة**: `DELETE /api/sub_admin/attributes/values/:valueId`
  - **Response (`200`)**: `{ "success": true, "data": { "message": "Value deleted successfully" } }`
- **حذف جماعي للقيم**: `POST /api/sub_admin/attributes/values/bulk-delete` أو `DELETE /api/sub_admin/attributes/values/bulk`

---

## 18. الضرائب (Taxes)

**Base Path**: `/api/sub_admin/taxes`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

- `GET /` (Query: `page`, `limit`, `lang`) -> `{ taxes: [{ id, name, names, amount, type, status, createdAt, updatedAt }], pagination }`
- `GET /select` (Query: `lang`) -> `{ taxes: [{ id, name }] }` *(النشطة فقط `status = true`)*
- `GET /:id` (`id`: UUID, Query: `lang`) -> `{ tax: { ..., localized_name } }`
- `POST /` -> Body: `name` (`Record<string, string>`, **مطلوب**), `amount` (number | numeric string, **مطلوب**), `type` (`"percentage" | "value"`, **مطلوب**), `status` (boolean, اختياري، الافتراضي `true`) -> `201`
- `PUT /:id` (`id`: UUID) -> Body: نفس الحقول (اختيارية) -> `200`
- `DELETE /:id` (`id`: UUID) & `POST /bulk-delete` / `DELETE /bulk`

---

## 19. الخصومات (Discounts)

**Base Path**: `/api/sub_admin/discounts`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

- `GET /` (Query: `page`, `limit`, `lang`) -> `{ discounts: [{ id, name, names, type, amount, status, createdAt, updatedAt }], pagination }`
- `GET /select` (Query: `lang`) -> `{ discounts: [{ id, name }] }` *(النشطة فقط)*
- `GET /:id` (`id`: UUID, Query: `lang`) -> `{ discount: { ..., localized_name } }`
- `POST /` -> Body: `name` (`Record<string, string>`, **مطلوب**), `type` (`"percentage" | "value"`, **مطلوب**), `amount` (number | numeric string, **مطلوب**), `status` (boolean, اختياري، الافتراضي `true`) -> `201`
- `PUT /:id` (`id`: UUID) -> Body: نفس الحقول (اختيارية) -> `200`
- `DELETE /:id` (`id`: UUID) & `POST /bulk-delete` / `DELETE /bulk`

---

## 20. الخصومات السريعة (Flash Discounts)

**Base Path**: `/api/sub_admin/flash_discounts`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

- `GET /` (Query: `page`, `limit`, `lang`) -> `{ flash_discounts: [{ id, name, names, type, amount, status, start_date, end_date, createdAt, updatedAt }], pagination }`
- `GET /select` (Query: `lang`) -> `{ flashDiscounts: [{ id, name }] }` *(النشطة فقط)*
- `GET /:id` (`id`: UUID, Query: `lang`) -> `{ flashDiscount: { ..., localized_name } }`
- `POST /` -> Body:
  - `name` (`Record<string, string>`, **مطلوب**)
  - `type` (`"percentage" | "value"`, **مطلوب**)
  - `amount` (number | numeric string, **مطلوب**)
  - `start_date` (ISO 8601 datetime string, **مطلوب**, مثال: `"2026-12-01T00:00:00.000Z"`)
  - `end_date` (ISO 8601 datetime string, **مطلوب**)
  - `status` (boolean, اختياري، الافتراضي `true`)
- `PUT /:id` (`id`: UUID) -> Body: نفس الحقول (اختيارية)
- `DELETE /:id` (`id`: UUID) & `POST /bulk-delete` / `DELETE /bulk`

---

## 21. الضمانات (Warranties)

**Base Path**: `/api/sub_admin/warranties`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

- `GET /` (Query: `page`, `limit`, `lang`) -> `{ warranties: [{ id, text, texts, logo, period, createdAt, updatedAt }], pagination }`
- `GET /select` (Query: `lang`) -> `{ warranties: [{ id, name }] }` *(`name` مأخوذة من `text` المترجم)*
- `GET /:id` (`id`: UUID, Query: `lang`) -> `{ warranty: { ..., localized_text } }`
- `POST /` (`multipart/form-data` بحقل `logo` أو `application/json`):
  - `text` (`Record<string, string>`, **مطلوب**)
  - `logo` (File | string | null, اختياري)
  - `period` (string | null, اختياري)
- `PUT /:id` (`id`: UUID) -> نفس الحقول (اختيارية؛ إرسال `logo: null` يحذف الشعار القديم)
- `DELETE /:id` (`id`: UUID) & `POST /bulk-delete` / `DELETE /bulk` (يحذف `logo` من القرص)

---

## 22. النوافذ المنبثقة (Popups)

**Base Path**: `/api/sub_admin/popups`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

- `GET /` (Query: `page`, `limit`, `lang`) ->
```json
{
  "success": true,
  "data": {
    "popups": [
      {
        "id": "uuid",
        "name": "عرض الجمعة",
        "names": { "ar": "عرض الجمعة", "en": "Friday Offer" },
        "image": ["https://wegostores.com/uploads/p1.png"],
        "link": "https://wegostores.com/offers",
        "description": "خصم 50%",
        "descriptions": { "ar": "خصم 50%", "en": "50% Off" },
        "createdAt": "...",
        "updatedAt": "..."
      }
    ],
    "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```
- `GET /select` (Query: `lang`) -> `{ popups: [{ id, name }] }`
- `GET /:id` (`id`: string, Query: `lang`) -> `{ popup: { ... } }`
- `POST /` (`multipart/form-data` حقل `image` حتى 10 صور، أو `application/json`):
  - `name` (`Record<string, string>`, **مطلوب**)
  - `image` (`File[] | string[]`, min 1, **مطلوب**)
  - `link` (string, max 500 | null, اختياري)
  - `description` (`Record<string, string> | null`, اختياري)
  - **Response (`201`)**: `{ "message": "Popup created successfully", "popup": { ... } }`
- `PUT /:id` -> نفس الحقول (اختيارية؛ عند إرسال `image` يتم حذف الصور غير الموجودة في القائمة الجديدة) -> **Response (`200`)**: `{ "message": "Popup updated successfully", "popup": { ... } }`
- `DELETE /:id` & `POST /bulk-delete` / `DELETE /bulk` (يحذف جميع الصور من القرص)

---

## 23. طرق الدفع (Payment Methods)

**Base Path**: `/api/sub_admin/payment_methods`  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

- `GET /` (Query: `page`, `limit`) -> `{ payment_methods: [{ id, name: ["Cash", "كاش"], description, icon, status, createdAt, updatedAt }], pagination }`
- `GET /select` -> `{ paymentMethods: [{ id, name: "Cash" }] }` *(النشطة فقط)*
- `GET /:id` (`id`: UUID) -> `{ paymentMethod: { ... } }`
- `POST /` (`multipart/form-data` حقل `icon` أو `application/json`):
  - `name` (`string[]`, min 1, **مطلوب**)
  - `icon` (File | string, **مطلوب**)
  - `description` (string | null, اختياري)
  - `status` (boolean, اختياري، الافتراضي `true`)
- `PUT /:id` (`id`: UUID) -> نفس الحقول (اختيارية)
- `DELETE /:id` (`id`: UUID) & `POST /bulk-delete` / `DELETE /bulk` (يحذف `icon` من القرص)

---

## 24. إعدادات بوابات الدفع

تعمل كل بوابة بنظام **سجل واحد لكل متجر (Single Config / Upsert)**، وتقبل `POST` و `PUT` على المسار `/` مع `multipart/form-data` (حقل `logo` اختياري عند التحديث، و**مطلوب** عند الإنشاء لأول مرة) أو `application/json`.  
**Headers**: `x-subdomain`, `Authorization: Bearer <token>`

### 24.1 Geidea (`/api/sub_admin/gedia`)
- **عرض الإعدادات**: `GET /api/sub_admin/gedia` (Query: `lang`)
  - **Response (`200`)**:
```json
{
  "success": true,
  "data": {
    "gedia": {
      "id": "uuid",
      "name": "جيديا",
      "names": { "ar": "جيديا", "en": "Geidea" },
      "logo": "https://...",
      "public_key": "...",
      "api_password": "...",
      "environment": "egypt",
      "status": true,
      "callback_url": "ahmed/api/gedia_callback",
      "full_callback_url": "https://wegostores.com/api/gedia_callback"
    }
  }
}
```
*(في حال عدم التهيئة مسبقاً: `gedia: null` مع `callback_url` و `full_callback_url`)*.
- **إنشاء أو تحديث**: `POST /api/sub_admin/gedia` أو `PUT /api/sub_admin/gedia`
  - **Body**:
    - `name` (`string` أو `Record<string, string>`, **مطلوب**)
    - `logo` (File | string, **مطلوب عند الإنشاء لأول مرة**، اختياري عند التحديث)
    - `public_key` (string, **مطلوب**)
    - `api_password` (string, **مطلوب**)
    - `environment` (`"egypt" | "saudi_arabia" | "uae"`, الافتراضي `"egypt"`)
    - `status` (boolean | `"true"` | `"1"`, الافتراضي `true`)
  - **Response**: `201` عند الإنشاء أو `200` عند التحديث مع `{ message, gedia }`.

### 24.2 Paymob (`/api/sub_admin/paymob`)
- **عرض الإعدادات**: `GET /api/sub_admin/paymob` (Query: `lang`)
- **إنشاء أو تحديث**: `POST /api/sub_admin/paymob` أو `PUT /api/sub_admin/paymob`
  - **Body**:
    - `name` (`string` أو `Record<string, string>`, **مطلوب**)
    - `logo` (File | string, **مطلوب عند الإنشاء لأول مرة**)
    - `api_key` (string, **مطلوب**)
    - `iframe_id` أو `iframid` (string | number, **أحدهما مطلوب**)
    - `integration_id` (string | number, **مطلوب**)
    - `hmac` (string, **مطلوب**)
    - `type` (`"test" | "live"`, الافتراضي `"test"`)
    - `status` (boolean | `"true"` | `"1"`, الافتراضي `true`)
  - **Response**: `201` / `200` مع `{ message, paymob }` وروابط `callback_url` و `full_callback_url`.

### 24.3 Kashier (`/api/sub_admin/kashier`)
- **عرض الإعدادات**: `GET /api/sub_admin/kashier` (Query: `lang`)
- **إنشاء أو تحديث**: `POST /api/sub_admin/kashier` أو `PUT /api/sub_admin/kashier`
  - **Body**:
    - `name` (`string` أو `Record<string, string>`, **مطلوب**)
    - `logo` (File | string, **مطلوب عند الإنشاء لأول مرة**)
    - `api_key` (string, **مطلوب**)
    - `secret_key` (string, **مطلوب**)
    - `merchant_id` أو `merchent_id` (string, **أحدهما مطلوب**)
    - `status` (boolean | `"true"` | `"1"`, الافتراضي `true`)
  - **Response**: `201` / `200` مع `{ message, kashier }`.

### 24.4 Fawry (`/api/sub_admin/fawry`)
- **عرض الإعدادات**: `GET /api/sub_admin/fawry` (Query: `lang`)
- **إنشاء أو تحديث**: `POST /api/sub_admin/fawry` أو `PUT /api/sub_admin/fawry`
  - **Body**:
    - `name` (`string` أو `Record<string, string>`, **مطلوب**)
    - `logo` (File | string, **مطلوب عند الإنشاء لأول مرة**)
    - `merchant_code` (string | null, اختياري)
    - `merchant_secret_key` (string, **مطلوب**)
    - `fawry_base_url` أو `fawryBaseUrl` (`"Staging" | "Live" | "staging" | "live"`, اختياري، يتحول إلى `"Staging"` أو `"Live"`)
    - `status` (boolean | `"true"` | `"1"`, الافتراضي `true`)
  - **Response**: `201` / `200` مع `{ message, fawry }`.

---

## 25. روابط الـ Callbacks لبوابات الدفع

هذه المسارات مخصصة لاستقبال إشعارات/إعادة توجيه بوابات الدفع.  
- **Auth**: لا تتطلب `Authorization` ولا تتوقف إذا انتهى اشتراك المتجر، لكنها تتطلب تمرير `x-subdomain` أو `?subdomain=...` أو Hostname لتحديد المتجر والتحقق من توقيع البوابة.
- **Methods**: تدعم كل من `POST` (Webhook) و `GET` (Redirect).

| البوابة | المسارات | آلية التحقق | الـ Response (`200`) |
|---|---|---|---|
| **Geidea** | `POST /api/gedia_callback`<br>`GET /api/gedia_callback` | قراءة إعدادات `gedia` وإرجاع الحالة | `{ gateway: "gedia", subdomain, received: true, order_id, status, configured, data }` |
| **Paymob** | `POST /api/paymob_callback`<br>`GET /api/paymob_callback` | التحقق من `HMAC-SHA512` باستخدام `paymob.hmac` | `{ gateway: "paymob", subdomain, received: true, verified, transaction_id, success, order_id, data }` |
| **Kashier** | `POST /api/kashier_callback`<br>`GET /api/kashier_callback` | التحقق من `HMAC-SHA256` عبر `signature` أو Header `x-kashier-signature` باستخدام `kashier.secret_key` | `{ gateway: "kashier", subdomain, received: true, verified, order_id, payment_status, data }` |
| **Fawry** | `POST /api/fawry_callback`<br>`GET /api/fawry_callback` | التحقق من `SHA-256` لـ `messageSignature` باستخدام `fawry.merchant_secret_key` | `{ gateway: "fawry", subdomain, received: true, verified, order_status, fawry_ref_number, merchant_ref_number, data }` |
