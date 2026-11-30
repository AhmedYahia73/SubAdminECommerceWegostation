# توثيق APIs الثيم والأقسام — User / Storefront (`SubAdminECommerce`)

> يوثّق هذا الملف مسارات واجهة المتجر العامة لقراءة **الثيم (`theme`)** و**الأقسام (`sections`)** تحت البادئة **`/api/user`**.

---

## فهرس المحتويات

1. [نظرة عامة والـ Headers المشتركة](#1-نظرة-عامة-والـ-headers-المشتركة)
2. [جلب ثيم المتجر (`Get User Theme`)](#2-جلب-ثيم-المتجر-get-user-theme)
3. [جلب أقسام المتجر النشطة (`Get User Sections`)](#3-جلب-أقسام-المتجر-النشطة-get-user-sections)

---

## 1. نظرة عامة والـ Headers المشتركة

- **Base Prefix**: `/api/user`
- جميع المسارات تمر عبر `tenantMiddleware` لتحديد قاعدة بيانات المتجر من الـ `subdomain`.
- **لا تتطلب Token** (`Authorization` غير مطلوب).
- في حال انتهاء اشتراك المتجر (`start_date`/`end_date`) تُرجع `403 Forbidden`، وفي حال انتهاء مهلة حد الطلبات (`blocked_to_upgrade = true`) تُرجع `402 Payment Required`.

### الـ Headers

| Header | إلزامي؟ | الوصف | مثال |
|---|---|---|---|
| `x-subdomain` | **نعم** | النطاق الفرعي للمتجر (أو `?subdomain=` أو Hostname) | `x-subdomain: ahmed` |
| `lang` | اختياري | اللغة المطلوبة (أو عبر Query `?lang=`) | `lang: ar` |

### تنسيق الاستجابة القياسي
- **النجاح**: `{ "success": true, "data": { ... } }`
- **الخطأ**: `{ "success": false, "error": { "code": 400, "message": "...", "details": [...] } }`

---

## 2. جلب ثيم المتجر (`Get User Theme`)

`GET /api/user/theme`

> **ملاحظة**: اسم المسار بالمفرد **`/theme`** كما هو مربوط في `src/routes/user/index.ts`.

- **الشرح**: يجلب الثيم المختار للمتجر من جدول `theme` في قاعدة بيانات الـ tenant (`id` و`name` فقط)، أو `null` إذا لم يقم الأدمن باختيار ثيم بعد.
- **Headers**:
  - `x-subdomain`: مطلوب
- **Params / Query / Body**: لا يوجد.
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "theme": {
      "id": "660e8400-e29b-41d4-a716-446655440001",
      "name": "Modern Store"
    }
  }
}
```
*(في حال عدم وجود ثيم مختار: `{ "success": true, "data": { "theme": null } }`)*

- **Errors**:
  - `402`: المتجر محظور لحين ترقية الباقة (`blocked_to_upgrade = true`)
  - `403`: اشتراك المتجر منتهٍ أو غير نشط
  - `404`: `Subdomain not found`

---

## 3. جلب أقسام المتجر النشطة (`Get User Sections`)

`GET /api/user/sections`

- **الشرح**: يجلب الأقسام المفعّلة فقط (`status = true`) من جدول `sections` في قاعدة بيانات الـ tenant، مع دعم Pagination، وتحويل حقل `data` إلى Array جاهزة للاستخدام في الواجهة.
- **Headers**:
  - `x-subdomain`: مطلوب
- **Path Params**: لا يوجد.
- **Query Params** (تُفحص عبر `userPaginationQuerySchema`):

| Param | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `page` | string (أرقام `/^\d+$/`) | لا | رقم الصفحة (الافتراضي `1`) |
| `limit` | string (أرقام `/^\d+$/`) | لا | عدد العناصر في الصفحة (الافتراضي `10`) |
| `lang` | string | لا | معامل لغة اختياري (طوله `>= 1`) |

- **Body**: لا يوجد.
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
        "status": true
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
- **Errors**:
  - `400`: فشل التحقق إذا تم إرسال `page` أو `limit` بقيمة غير رقمية أو `lang` فارغاً
  - `402`: المتجر محظور لحين ترقية الباقة (`blocked_to_upgrade = true`)
  - `403`: اشتراك المتجر منتهٍ أو غير نشط
  - `404`: `Subdomain not found`
