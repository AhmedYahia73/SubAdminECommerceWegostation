# توثيق APIs التاجر (`Sub Admin`) — الأقسام (`Sections`)

> **Base Path:** `/api/sub_admin/sections`
> **ملاحظات عامة:**
> - يتطلب تحديد المتجر عبر `tenantMiddleware` (يفضل Header `x-subdomain: <subdomain>`).
> - يتطلب مصادقة التاجر وصلاحيات `sections` (`view` للعرض، `edit` للتعديل/الإنشاء).

---

## 1. جلب الأقسام المتاحة لثيم المتجر (`Get All Sections`)
- **API:** `GET /api/sub_admin/sections`
- **Headers:**
  - `x-subdomain: <subdomain>` (مطلوب)
  - `Authorization: Bearer <token>` (مطلوب — صلاحية `sections:view`)
- **Path Params:** لا يوجد
- **Query Params:**
  - `page` (`number`، اختياري، افتراضي `1`): رقم الصفحة.
  - `limit` (`number`، اختياري، افتراضي `10`): عدد العناصر في الصفحة.
  - `name` (`string`، اختياري): فلترة باسم القسم.
- **Body:** لا يوجد
- **الشرح:** يجلب الأقسام النشطة من القاعدة المركزية (`centralDb`) المرتبطة بقالب المتجر الحالي (`theme`) عبر جدول `theme_sections`، ويعيدها مع ترقيم الصفحات (`pagination`). إذا لم يكن للمتجر ثيم يعيد مصفوفة فارغة.

---

## 2. جلب تفاصيل قسم محدد (`Get Section By Identifier`)
- **API:** `GET /api/sub_admin/sections/:identifier`
- **Headers:**
  - `x-subdomain: <subdomain>` (مطلوب)
  - `Authorization: Bearer <token>` (مطلوب — صلاحية `sections:view`)
- **Path Params:**
  - `identifier` (`string`، مطلوب): معرف القسم (`id`) أو اسمه (`name`) داخل قاعدة بيانات المتجر.
- **Query Params:** لا يوجد
- **Body:** لا يوجد
- **الشرح:** يجلب بيانات قسم محدد من جدول `sections` الخاص بالمتجر مع `settings` و`data` و`type` و`order` وحالة التفعيل.

---

## 3. إنشاء أو تحديث قسم (`Upsert Section`)
- **API:** `POST /api/sub_admin/sections` أو `PUT /api/sub_admin/sections`
- **Headers:**
  - `x-subdomain: <subdomain>` (مطلوب)
  - `Authorization: Bearer <token>` (مطلوب — صلاحية `sections:edit`)
  - `Content-Type: multipart/form-data` (عند رفع صور `image_<index>`) أو `application/json`
- **Path Params:** لا يوجد
- **Query Params:** لا يوجد
- **Body:**
  - `name` (`string`، اختياري — أو يُستنتج من `type` / `_section_type`): اسم القسم الفريد داخل المتجر.
  - `theme_name` (`string`، اختياري): اسم الثيم (يستخدم أول ثيم في المتجر إذا لم يُرسل).
  - `type` (`string`، اختياري): نوع القسم.
  - `order` (`number`، اختياري، افتراضي `1`): ترتيب ظهور القسم.
  - `settings` (`object | JSON string`، اختياري): إعدادات القسم (مثل `full_width`, `theme_variant`).
  - `data` (`array | JSON string`، اختياري): مصفوفة عناصر/محتوى القسم؛ يدعم استبدال `__file_<index>__` بروابط الصور المرفوعة في `image_<index>`.
  - `status` (`boolean | "true" | "false"`، اختياري، افتراضي `true`): حالة التفعيل.
- **الشرح:** ينشئ قسماً جديداً في قاعدة بيانات المتجر أو يحدّثه إذا كان موجوداً بنفس `name` (Upsert)، مع معالجة الصور المرفوعة عبر `multipart/form-data`.
