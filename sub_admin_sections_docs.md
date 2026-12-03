# توثيق تعديلات Sub Admin (`SubAdminECommerce`)

---

## 1. شرح التعديلات

1. **إضافة تعريف `centralSections`**:
   - الملف: `src/models/central/sections.ts`
   - تم تصديره في `src/models/central/index.ts` لكي يتمكن مشروع الـ Tenant من قراءة جدول `sections` من قاعدة البيانات المركزية (`centralDb`).

2. **تحديث `getAllSections` (`GET /api/sub_admin/sections`)**:
   - الملف: `src/controllers/sub_admin/sections.ts`
   - آلية العمل الجديدة:
     1. جلب أول صف من جدول `theme` في قاعدة بيانات الـ Tenant (`SELECT * FROM theme LIMIT 1`).
     2. إذا لم يكن هناك ثيم مسجل للـ Tenant، يتم إرجاع `sections: []` مع الـ `pagination`.
     3. البحث في الـ Central Schema (`centralDb`) وجلب الـ `sections` التي تحقق الشروط التالية:
        - `centralThemes.name = tenantTheme.name` (تطابق اسم الثيم المركزي مع اسم أول ثيم للـ Tenant).
        - `centralThemes.status = true` (الثيم نشط).
        - `centralSections.status = true` (القسم نشط).
     4. إرجاع النتائج مقسمة بصفحات (`pagination`) مع دعم الفلترة الاختيارية بالاسم (`?name=`).

---

## 2. تفاصيل الـ API (`Sub Admin`)

### جلب الـ Sections الخاصة بثيم الـ Tenant من الـ Central Schema
- **Method & Endpoint**: `GET /api/sub_admin/sections`
  - مثال كامل: `https://api-ahmed.wegostores.com/api/sub_admin/sections?page=1&limit=10&lang=en`
- **Headers**:
  - `Authorization: Bearer <SUB_ADMIN_TOKEN>`
  - `x-subdomain: ahmed` *(اختياري في حالة الإرسال على دومين الـ Tenant مباشرة مثل `api-ahmed.wegostores.com` لأن الـ subdomain يُستخرج من الـ Hostname)*
- **Query Params**:
  - `page` (اختياري، افتراضي `1`)
  - `limit` (اختياري، افتراضي `10`)
  - `lang` (اختياري، مثال `en` أو `ar`)
  - `name` (اختياري، للفلترة باسم الـ section)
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
        "theme_name": "modern",
        "status": true,
        "createdAt": "2026-12-03T09:00:00.000Z",
        "updatedAt": "2026-12-03T09:00:00.000Z"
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
> **ملاحظة**: إذا لم يكن للـ Tenant ثيم محدد في جدول `theme`، يرجع `sections: []` مع `total: 0`.
