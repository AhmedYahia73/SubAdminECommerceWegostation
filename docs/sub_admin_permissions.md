# توثيق نظام الصلاحيات والأدوار (`sub_admin` Permissions & RBAC)

هذا الملف يوثّق التعديلات الخاصة بنظام الصلاحيات في لوحة تحكم الـ `sub_admin`، وطريقة استرجاع الصلاحيات المتاحة، وإرجاع صلاحيات المستخدم عند تسجيل الدخول، وفرض الحماية (`403 Forbidden`) على المسارات.

---

## 1. ملخص التعديلات والملفات

| الملف | الوصف |
| --- | --- |
| `src/utils/permissions.ts` | ملف جديد يحتوي على `SUB_ADMIN_PERMISSIONS` (جميع الـ modules والـ actions المتاحة مع إضافة `"all"` لكل module) ودالة `parseActions` الموحدة. |
| `src/controllers/sub_admin/roles.ts` | إضافة دالة `getPermissionsSelection` لإرجاع مصفوفة الصلاحيات المتاحة، واستخدام `parseActions` من `src/utils/permissions.ts`. |
| `src/routes/sub_admin/roles.ts` | إضافة مسار `GET /permissions` (قبل `/:id`) وربطه بصلاحيات `roles`. |
| `src/controllers/auth/login.ts` | جلب صلاحيات الـ `role_id` الخاص بالـ admin عند تسجيل الدخول وإرجاعها في الاستجابة (`permissions` و `admin.permissions`). |
| `src/middlewares/checkpermission.ts` | تحديث `checkPermission(moduleName, requiredAction)` للتحقق من الـ module والـ action مع السماح الكامل إذا كانت `role_id` فارغة، وإرجاع `403 Forbidden` عند عدم وجود الصلاحية. |
| `src/routes/sub_admin/*.ts` | تطبيق `checkPermission(moduleName, action)` على جميع مسارات الـ `sub_admin` (باستثناء `profile.ts` الذي يستخدم `checkOnlyAdmin()` و `POST /admins/login` العام). |

---

## 2. شرح آلية العمل (How It Works)

1. **تسجيل الدخول (`login`)**:
   - يتم التحقق من بيانات الـ `admin` (`email` أو `phone` أو `identifier` مع `password`).
   - إذا كان للـ `admin` قيمة في `role_id`، يتم جلب الصلاحيات المرتبطة بها من جدول `perimission` وإرجاعها بالشكل:
     ```json
     { "id": "...", "permission": "products", "actions": ["view", "add"] }
     ```
   - إذا كانت `role_id` فارغة (`null` أو `""`)، ترجع `permissions: []` ومعناها أن هذا الحساب يملك **جميع الصلاحيات**.

2. **التحقق من الصلاحيات في الـ Middleware (`checkPermission`)**:
   - أولاً: يتم التحقق من صحة الـ JWT token وأن المستخدم موجود في جدول `admin` وحالته `status = true` (وإلا يرجع `401 Unauthorized`).
   - ثانياً: **إذا كانت `admin.role_id` فارغة (`null` أو `""`)**: يتم السماح بالمرور مباشرة (`next()`) إلى جميع الـ modules والـ actions بدون قيود.
   - ثالثاً: **إذا كانت `admin.role_id` موجودة**:
     - يتم جلب صلاحيات الـ role من جدول `perimission`.
     - البحث عن السجل المطابق لاسم الـ `moduleName`.
     - إذا لم يوجد السجل -> يرجع **`403 Forbidden`**.
     - إذا كانت مصفوفة `actions` تحتوي على `"all"` -> يتم السماح بالمرور لجميع العمليات داخل هذا الـ module.
     - إذا لم تحتوي على `"all"`، يتم التحقق من وجود الـ `requiredAction` المطلوب للـ endpoint (مثلاً `"view"`, `"add"`, `"edit"`, `"delete"`, `"apply"`). إذا لم يوجد -> يرجع **`403 Forbidden`**.
   - **استثناء الملف الشخصي (`/sub_admin/profile`)**: يظل محمياً بـ `checkOnlyAdmin()` حتى يتمكن أي admin مسجل دخوله من عرض وتعديل بياناته الشخصية.

---

## 3. توثيق الـ APIs

### 3.1 جلب قائمة الصلاحيات المتاحة (Permissions Selection)
يُستخدم هذا الـ endpoint في شاشة إنشاء/تعديل الـ Roles لعرض جميع الـ modules والـ actions المتاحة للاختيار.

- **Method & URL**: `GET /api/sub_admin/roles/permissions`
- **Headers**:
  - `Authorization: Bearer <token>`
  - `x-subdomain: <tenant_subdomain>` (أو عبر الدومين الفرعي)
- **Params / Query / Body**: لا يوجد.
- **Required Permission**: `roles` (`view` أو `add` أو `edit` أو `all`) — أو `role_id` فارغة.

**Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "permissions": [
      { "permission": "dashboard", "actions": ["view", "all"] },
      { "permission": "orders", "actions": ["view", "edit", "all"] },
      { "permission": "products", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "bundles", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "categories", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "brands", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "attributes", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "discounts", "actions": ["view", "add", "edit", "delete", "apply", "all"] },
      { "permission": "flash_discounts", "actions": ["view", "add", "edit", "delete", "apply", "all"] },
      { "permission": "taxes", "actions": ["view", "add", "edit", "delete", "apply", "all"] },
      { "permission": "warranties", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "customers", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "addresses", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "cities", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "zones", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "staff", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "admins", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "roles", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "languages", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "payment_methods", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "gedia", "actions": ["view", "edit", "all"] },
      { "permission": "paymob", "actions": ["view", "edit", "all"] },
      { "permission": "kashier", "actions": ["view", "edit", "all"] },
      { "permission": "fawry", "actions": ["view", "edit", "all"] },
      { "permission": "boosta", "actions": ["view", "edit", "all"] },
      { "permission": "popups", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "themes", "actions": ["view", "edit", "all"] },
      { "permission": "sections", "actions": ["view", "edit", "all"] },
      { "permission": "settings", "actions": ["view", "edit", "all"] },
      { "permission": "privacy_policy", "actions": ["view", "edit", "all"] },
      { "permission": "terms_conditions", "actions": ["view", "edit", "all"] },
      { "permission": "custom_domains", "actions": ["view", "add", "edit", "delete", "all"] },
      { "permission": "notifications", "actions": ["view", "edit", "delete", "all"] },
      { "permission": "contacts", "actions": ["view", "delete", "all"] },
      { "permission": "packages", "actions": ["view", "add", "all"] },
      { "permission": "reports", "actions": ["view", "all"] }
    ]
  }
}
```

---

### 3.2 تسجيل دخول الـ Admin (Admin Login)
- **Method & URL**: `POST /api/sub_admin/admins/login`
- **Headers**:
  - `x-subdomain: <tenant_subdomain>` (أو عبر الدومين الفرعي)
- **Body (`application/json`)**:
  *(يجب إرسال `email` أو `phone` أو `identifier` مع `password`)*
```json
{
  "email": "admin@example.com",
  "password": "password123"
}
```
أو باستخدام `phone` أو `identifier`:
```json
{
  "identifier": "01000000000",
  "password": "password123"
}
```

**Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "message": "Admin login successful",
    "token": "<jwt_token>",
    "upgrade": false,
    "blocked_to_upgrade": false,
    "permissions": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "permission": "products",
        "actions": ["view", "add", "edit"]
      },
      {
        "id": "550e8400-e29b-41d4-a716-446655440001",
        "permission": "orders",
        "actions": ["all"]
      }
    ],
    "admin": {
      "id": "admin-uuid",
      "name": "Ahmed",
      "email": "admin@example.com",
      "phone": "01000000000",
      "role_id": "role-uuid",
      "role_name": "Store Manager",
      "status": true,
      "permissions": [
        {
          "id": "550e8400-e29b-41d4-a716-446655440000",
          "permission": "products",
          "actions": ["view", "add", "edit"]
        },
        {
          "id": "550e8400-e29b-41d4-a716-446655440001",
          "permission": "orders",
          "actions": ["all"]
        }
      ]
    }
  }
}
```

---

### 3.3 إنشاء وتعديل Role مع الصلاحيات
يُرجى الالتزام بأسماء الـ `permission` والـ `actions` الواردة في `GET /api/sub_admin/roles/permissions`.

#### إنشاء Role جديد
- **Method & URL**: `POST /api/sub_admin/roles`
- **Required Permission**: `roles` (`add` أو `all`)
- **Body (`application/json`)**:
```json
{
  "name": "Order & Product Manager",
  "permissions": [
    {
      "permission": "products",
      "actions": ["view", "add", "edit"]
    },
    {
      "permission": "orders",
      "actions": ["all"]
    }
  ]
}
```
- **Response (`201 Created`)**: يرجع كائن `role` مع مصفوفة `permissions`.

#### تعديل Role ومزامنة صلاحياته
- **Method & URL**: `PUT /api/sub_admin/roles/:id`
- **Params**: `id` (UUID الخاص بالـ Role)
- **Required Permission**: `roles` (`edit` أو `all`)
- **Body (`application/json`)**:
```json
{
  "name": "Updated Role Name",
  "permissions": [
    {
      "id": "optional-existing-permission-uuid",
      "permission": "products",
      "actions": ["view", "edit", "delete"]
    }
  ]
}
```
- **Response (`200 OK`)**: يرجع كائن `role` المحدّث مع `permissions`.

---

## 4. استجابات الأخطاء (Error Responses)

### 403 Forbidden (عند عدم توفر الصلاحية للـ Module أو الـ Action)
```json
{
  "success": false,
  "message": "Access denied: You do not have permission to access products"
}
```
أو عند نقص الـ action المطلوب:
```json
{
  "success": false,
  "message": "Access denied: You do not have permission to perform 'delete' on products"
}
```

---

## 5. خريطة ربط المسارات بالصلاحيات (Route-to-Action Mapping)

- **`GET /` و `GET /:id` و `GET /counts` و `GET /pending` ...**: يتطلب action `"view"`.
- **`GET /select` و `GET /lists` و `GET /generate-sku`**: يتطلب أحد الـ actions `["view", "add", "edit"]` (لتسهيل تحميل قوائم الفورم عند الإضافة أو التعديل).
- **`POST /`**: يتطلب action `"add"` (ما عدا وحدات الإعدادات ذات السجل الواحد مثل `settings`, `themes`, `sections`, `privacy_policy`, `terms_conditions`, `gedia`, `paymob`, `kashier`, `fawry`, `boosta` حيث `POST /` و `PUT /` يتطلبان `"edit"`).
- **`POST /apply-products` و `POST /apply-categories`** (في `discounts`, `flash_discounts`, `taxes`): يتطلب action `"apply"`.
- **`PUT /:id` و `PATCH /:id` و `PATCH /read-all` و `POST /:id/verify-dns` و `POST /:id/ssl`**: يتطلب action `"edit"`.
- **`DELETE /:id` و `DELETE /` و `DELETE /bulk` و `POST /bulk-delete`**: يتطلب action `"delete"`.
