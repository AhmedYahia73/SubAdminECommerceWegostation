# توثيق تعديلات Super Admin (`ECommerce` — Central Schema)

---

## 1. شرح التعديلات

1. **إضافة Model `sections` في الـ Central Schema**:
   - الملف: `src/models/central/sections.ts`
   - الحقول:
     - `id`: `CHAR(36)` (Primary Key - UUID تلقائي)
     - `name`: `VARCHAR(255)` (مطلوب `NOT NULL`)
     - `theme_id`: `CHAR(36)` (Foreign Key مرتبط بـ `themes.id` مع `ON DELETE CASCADE`)
     - `status`: `BOOLEAN` (القيمة الافتراضية `true`)
     - `created_at`, `updated_at`: `TIMESTAMP`
   - تم تصديره في `src/models/central/index.ts` و `src/models/schema.ts`.
   - تم إضافته إلى `src/models/setup.ts` لإنشاء الجدول تلقائياً عند تشغيل `npm run db:migrate`.

2. **إنشاء Validators & Controller & Routes**:
   - Validators: `src/validators/super_admin/sections.ts`
   - Controller: `src/controllers/super_admin/sections.ts`
   - Routes: `src/routes/super_admin/sections.ts`
   - تم ربطه في `src/routes/super_admin/index.ts` تحت المسار `/api/super_admin/sections`.
   - يحتوي على CRUD كامل مع Pagination، بالإضافة إلى API لجلب الـ Themes النشطة (`status = true`) للاختيار (`GET /api/super_admin/sections/lists` وكذلك `GET /api/super_admin/themes/select`).

---

## 2. تفاصيل الـ APIs (`Super Admin`)

> **Base URL**: `/api/super_admin/sections`  
> **Headers المشتركة لجميع الطلبات**:
> ```http
> Authorization: Bearer <SUPER_ADMIN_TOKEN>
> Content-Type: application/json
> ```

---

### 1. جلب الـ Themes النشطة للاختيار (`id`, `name` where `status = true`)
- **Method & Endpoint**: `GET /api/super_admin/sections/lists` *(أو `GET /api/super_admin/themes/select`)*
- **Headers**:
  - `Authorization: Bearer <SUPER_ADMIN_TOKEN>`
- **Query Params**: لا يوجد
- **Body**: لا يوجد
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "themes": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "name": "modern"
      }
    ]
  }
}
```

---

### 2. جلب كل الـ Sections (Paginated)
- **Method & Endpoint**: `GET /api/super_admin/sections`
- **Headers**:
  - `Authorization: Bearer <SUPER_ADMIN_TOKEN>`
- **Query Params**:
  - `page` (اختياري، افتراضي `1`)
  - `limit` (اختياري، افتراضي `10`)
  - `theme_id` (اختياري، UUID للفلترة حسب الثيم)
  - `status` (اختياري، `true` أو `false`)
- **Body**: لا يوجد
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "sections": [
      {
        "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
        "name": "hero_banner",
        "theme_id": "550e8400-e29b-41d4-a716-446655440000",
        "status": true,
        "createdAt": "2026-12-03T09:00:00.000Z",
        "updatedAt": "2026-12-03T09:00:00.000Z",
        "theme": {
          "id": "550e8400-e29b-41d4-a716-446655440000",
          "name": "modern"
        }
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

### 3. جلب Section واحد بالـ ID
- **Method & Endpoint**: `GET /api/super_admin/sections/:id`
- **Headers**:
  - `Authorization: Bearer <SUPER_ADMIN_TOKEN>`
- **Path Params**:
  - `id` (مطلوب، UUID)
- **Body**: لا يوجد
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "section": {
      "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "name": "hero_banner",
      "theme_id": "550e8400-e29b-41d4-a716-446655440000",
      "status": true,
      "createdAt": "2026-12-03T09:00:00.000Z",
      "updatedAt": "2026-12-03T09:00:00.000Z",
      "theme": {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "name": "modern"
      }
    }
  }
}
```

---

### 4. إنشاء Section جديد
- **Method & Endpoint**: `POST /api/super_admin/sections`
- **Headers**:
  - `Authorization: Bearer <SUPER_ADMIN_TOKEN>`
  - `Content-Type: application/json`
- **Body**:
```json
{
  "name": "hero_banner",
  "theme_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": true
}
```
  - `name`: نص مطلوب (غير فارغ)
  - `theme_id`: UUID مطلوب (يجب أن يكون موجوداً في جدول `themes`)
  - `status`: Boolean اختياري (الافتراضي `true`)
- **Response (`201 Created`)**:
```json
{
  "success": true,
  "data": {
    "message": "Section created successfully"
  }
}
```

---

### 5. تعديل Section
- **Method & Endpoint**: `PUT /api/super_admin/sections/:id`
- **Headers**:
  - `Authorization: Bearer <SUPER_ADMIN_TOKEN>`
  - `Content-Type: application/json`
- **Path Params**:
  - `id` (مطلوب، UUID)
- **Body** (كل الحقول اختيارية):
```json
{
  "name": "featured_products",
  "theme_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": false
}
```
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "message": "Section updated successfully"
  }
}
```

---

### 6. حذف Section واحد
- **Method & Endpoint**: `DELETE /api/super_admin/sections/:id`
- **Headers**:
  - `Authorization: Bearer <SUPER_ADMIN_TOKEN>`
- **Path Params**:
  - `id` (مطلوب، UUID)
- **Body**: لا يوجد
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "message": "Section deleted successfully"
  }
}
```

---

### 7. حذف مجموعة Sections دفعة واحدة (Bulk Delete)
- **Method & Endpoint**: `DELETE /api/super_admin/sections/bulk`
- **Headers**:
  - `Authorization: Bearer <SUPER_ADMIN_TOKEN>`
  - `Content-Type: application/json`
- **Body**:
```json
{
  "ids": [
    "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "b2c3d4e5-f6a7-8901-bcde-f12345678901"
  ]
}
```
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "message": "2 section(s) deleted successfully",
    "deletedCount": 2
  }
}
```

---

## 3. خطوة ما بعد التعديل (Database Migration)
لتطبيق جدول `sections` الجديد على قاعدة البيانات المركزية:
```bash
cd "E:\backend\ECommerce WegoStation\ECommerce"
npm run db:migrate
```
