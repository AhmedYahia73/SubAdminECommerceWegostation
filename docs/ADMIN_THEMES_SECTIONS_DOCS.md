# توثيق APIs الثيمات والأقسام — Admin / Sub-Admin (`SubAdminECommerce`)

> يوثّق هذا الملف جميع مسارات إدارة **الثيمات (`themes`)** و**الأقسام (`sections`)** الخاصة بلوحة تحكم المتجر تحت البادئة **`/api/sub_admin`**.

---

## فهرس المحتويات

1. [ملخص الجداول والسلوك العام](#1-ملخص-الجداول-والسلوك-العام)
2. [الـ Headers المشتركة وتنسيق الاستجابات](#2-الـ-headers-المشتركة-وتنسيق-الاستجابات)
3. [إدارة الثيمات (`Sub Admin - Themes`)](#3-إدارة-الثيمات-sub-admin---themes)
4. [إدارة الأقسام (`Sub Admin - Sections`)](#4-إدارة-الأقسام-sub-admin---sections)

---

## 1. ملخص الجداول والسلوك العام

- **جدول `theme` في قاعدة الـ Tenant (`src/models/tenant/theme.ts`)**:
  - الحقول: `id` (`CHAR(36)` UUID)، `name` (`VARCHAR(255) NOT NULL`)، `created_at`، `updated_at`.
  - يحتفظ المتجر بسجل ثيم واحد (`upsertTheme` ينشئه إذا لم يوجد أو يحدّثه إذا وُجد)، ويشترط أن يكون `name` موجوداً ونشطاً (`status = true`) في جدول `themes` المركزي.
- **جدول `sections` في قاعدة الـ Tenant (`src/models/tenant/sections.ts`)**:
  - الحقول: `id` (`CHAR(36)` UUID)، `name` (`VARCHAR(255) NOT NULL UNIQUE`)، `data` (`LONGTEXT` يُخزن كمصفوفة JSON)، `status` (`BOOLEAN DEFAULT true`)، `created_at`، `updated_at`.
- **الحماية والوصول**:
  - جميع المسارات تمر عبر `tenantMiddleware` و`checkOnlyAdmin()`.
  - في حال انتهاء الاشتراك (`start_date`/`end_date`) تُرجع `403 Forbidden`.
  - في حال انتهاء مهلة حد الطلبات (`blocked_to_upgrade = true`) تُرجع `402 Payment Required`.

---

## 2. الـ Headers المشتركة وتنسيق الاستجابات

| Header | إلزامي؟ | الوصف | مثال |
|---|---|---|---|
| `x-subdomain` | **نعم** | النطاق الفرعي للمتجر (أو `?subdomain=` أو Hostname) | `x-subdomain: ahmed` |
| `Authorization` | **نعم** | توكن JWT الخاص بأدمن المتجر (أو Cookie باسم `token`) | `Authorization: Bearer eyJhbGci...` |
| `Content-Type` | عند إرسال Body | نوع البيانات المرسلة | `application/json` |

### تنسيق الاستجابة القياسي
- **النجاح**: `{ "success": true, "data": { ... } }`
- **الخطأ**: `{ "success": false, "error": { "code": 400, "message": "...", "details": [...] } }`

---

## 3. إدارة الثيمات (`Sub Admin - Themes`)

> **Prefix**: `/api/sub_admin/themes`

### 3.1 جلب الثيمات النشطة من القاعدة المركزية
`GET /api/sub_admin/themes/central`

- **الشرح**: يجلب جميع الثيمات التي حالتها `status = true` من جدول `themes` في قاعدة البيانات المركزية لعرضها كخيارات متاحة للتاجر.
- **Headers**:
  - `x-subdomain`: مطلوب
  - `Authorization: Bearer <admin_token>`: مطلوب
- **Params / Query / Body**: لا يوجد.
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "themes": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "name": "Modern Store",
        "status": true,
        "createdAt": "2026-11-30T11:30:00.000Z",
        "updatedAt": "2026-11-30T11:30:00.000Z"
      }
    ]
  }
}
```
- **Errors**: `401` (غير مصرح)، `402` (محظور لحين الترقية)، `403` (اشتراك منتهٍ)، `404` (`Subdomain not found`).

---

### 3.2 جلب الثيم المختار حالياً للمتجر
`GET /api/sub_admin/themes`

- **الشرح**: يجلب الثيم المفعّل حالياً داخل قاعدة بيانات الـ tenant من جدول `theme` (أو `null` إذا لم يُختر ثيم بعد).
- **Headers**:
  - `x-subdomain`: مطلوب
  - `Authorization: Bearer <admin_token>`: مطلوب
- **Params / Query / Body**: لا يوجد.
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "theme": {
      "id": "660e8400-e29b-41d4-a716-446655440001",
      "name": "Modern Store",
      "createdAt": "2026-11-30T12:00:00.000Z",
      "updatedAt": "2026-11-30T12:00:00.000Z"
    }
  }
}
```
*(إذا لم يتم اختيار ثيم بعد: `{ "success": true, "data": { "theme": null } }`)*

---

### 3.3 تعيين أو تحديث ثيم المتجر (`Upsert`)
`POST /api/sub_admin/themes`  
`PUT /api/sub_admin/themes`

- **الشرح**: ينشئ سجل الثيم للمتجر إذا لم يكن موجوداً (`201 Created`)، أو يحدّثه إذا كان موجوداً (`200 OK`). يتحقق أولاً من أن `name` موجود ومفعّل (`status = true`) في جدول `themes` المركزي.
- **Headers**:
  - `x-subdomain`: مطلوب
  - `Authorization: Bearer <admin_token>`: مطلوب
  - `Content-Type: application/json`
- **Body**:

| الحقل | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `name` | string | **نعم** | اسم الثيم كما هو في الثيمات المركزية (غير فارغ) |

```json
{
  "name": "Modern Store"
}
```

- **Response (`201 Created` عند الإنشاء لأول مرة)**:
```json
{
  "success": true,
  "data": {
    "message": "Theme created successfully",
    "theme": {
      "id": "660e8400-e29b-41d4-a716-446655440001",
      "name": "Modern Store",
      "createdAt": "2026-11-30T12:00:00.000Z",
      "updatedAt": "2026-11-30T12:00:00.000Z"
    }
  }
}
```
- **Response (`200 OK` عند التحديث)**:
```json
{
  "success": true,
  "data": {
    "message": "Theme updated successfully",
    "theme": {
      "id": "660e8400-e29b-41d4-a716-446655440001",
      "name": "Modern Store",
      "createdAt": "2026-11-30T12:00:00.000Z",
      "updatedAt": "2026-11-30T12:05:00.000Z"
    }
  }
}
```
- **Errors**:
  - `400`: `Theme name is required` (تحقق Zod)
  - `401`: غير مصرح
  - `402`: محظور لحين الترقية
  - `403`: اشتراك منتهٍ
  - `404`: `Theme not found in central themes` (الثيم غير موجود أو غير نشط مركزياً)

---

## 4. إدارة الأقسام (`Sub Admin - Sections`)

> **Prefix**: `/api/sub_admin/sections`

### 4.1 جلب جميع الأقسام (مع Pagination وفلترة)
`GET /api/sub_admin/sections`

- **الشرح**: يجلب أقسام المتجر من جدول `sections` مع دعم الترقيم (`page`, `limit`) والفلترة بالاسم أو الحالة. يتم تحويل حقل `data` تلقائياً من JSON string إلى Array.
- **Headers**:
  - `x-subdomain`: مطلوب
  - `Authorization: Bearer <admin_token>`: مطلوب
- **Query Params**:

| Param | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `page` | integer | لا | رقم الصفحة (الافتراضي `1`) |
| `limit` | integer | لا | عدد العناصر في الصفحة (الافتراضي `10`) |
| `name` | string | لا | تصفية مطابقة تماماً لاسم القسم (`sections.name`) |
| `status` | `"true" \| "false" \| "1" \| "0"` | لا | تصفية حسب حالة التفعيل |

- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "sections": [
      {
        "id": "770e8400-e29b-41d4-a716-446655440001",
        "name": "hero_banner",
        "data": [
          {
            "title": "عروض الصيف",
            "image": "https://api-ahmed.wegostores.com/uploads/banner.png"
          }
        ],
        "status": true,
        "createdAt": "2026-11-30T12:10:00.000Z",
        "updatedAt": "2026-11-30T12:10:00.000Z"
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

### 4.2 جلب قسم واحد بالمعرّف أو الاسم
`GET /api/sub_admin/sections/:identifier`

- **الشرح**: يبحث عن القسم في `sections` بمطابقة `sections.id = identifier` **أو** `sections.name = identifier`.
- **Headers**:
  - `x-subdomain`: مطلوب
  - `Authorization: Bearer <admin_token>`: مطلوب
- **Path Params**:

| Param | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `identifier` | string (UUID أو اسم القسم) | **نعم** | معرف القسم `id` أو اسمه `name` |

- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "section": {
      "id": "770e8400-e29b-41d4-a716-446655440001",
      "name": "hero_banner",
      "data": [
        {
          "title": "عروض الصيف",
          "image": "https://api-ahmed.wegostores.com/uploads/banner.png"
        }
      ],
      "status": true,
      "createdAt": "2026-11-30T12:10:00.000Z",
      "updatedAt": "2026-11-30T12:10:00.000Z"
    }
  }
}
```
- **Errors**: `400` (`Section identifier is required`)، `401`، `402`، `403`، `404` (`Section not found`).

---

### 4.3 إنشاء أو تحديث قسم بالاسم (`Upsert`)
`POST /api/sub_admin/sections`  
`PUT /api/sub_admin/sections`

- **الشرح**: يبحث عن القسم عبر `name`:
  - إذا كان موجوداً: يحدّث `data` و/أو `status` فقط حسب الحقول المرسلة، ويرجع `200 OK`.
  - إذا لم يكن موجوداً: ينشئ قسماً جديداً (بقيمة افتراضية `data = []` و`status = true` إذا لم تُرسل)، ويرجع `201 Created`.
- **Headers**:
  - `x-subdomain`: مطلوب
  - `Authorization: Bearer <admin_token>`: مطلوب
  - `Content-Type: application/json`
- **Body**:

| الحقل | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `name` | string | **نعم** | الاسم الفريد للقسم |
| `data` | array (أو JSON string لمصفوفة) | لا | مصفوفة عناصر القسم (الافتراضي `[]` عند الإنشاء) |
| `status` | boolean (أو `"true"/"false"/"1"/"0"`) | لا | حالة التفعيل (الافتراضي `true` عند الإنشاء) |

```json
{
  "name": "hero_banner",
  "data": [
    {
      "title": "عروض الصيف",
      "image": "https://api-ahmed.wegostores.com/uploads/banner.png"
    }
  ],
  "status": true
}
```

- **Response (`201 Created` عند الإنشاء)**:
```json
{
  "success": true,
  "data": {
    "message": "Section created successfully",
    "section": {
      "id": "770e8400-e29b-41d4-a716-446655440001",
      "name": "hero_banner",
      "data": [
        {
          "title": "عروض الصيف",
          "image": "https://api-ahmed.wegostores.com/uploads/banner.png"
        }
      ],
      "status": true,
      "createdAt": "2026-11-30T12:10:00.000Z",
      "updatedAt": "2026-11-30T12:10:00.000Z"
    }
  }
}
```
- **Response (`200 OK` عند التحديث)**: نفس الهيكل مع `"message": "Section updated successfully"`.
- **Errors**: `400` (تحقق Zod عند غياب `name` أو إرسال `data`/`status` بنوع غير صالح)، `401`، `402`، `403`.
