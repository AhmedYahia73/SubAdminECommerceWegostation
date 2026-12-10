# توثيق APIs المستخدم / المتجر (`User Storefront`) — الأقسام (`Sections`)

> **Base Path:** `/api/user/sections`
> **ملاحظات عامة:**
> - يتطلب تحديد المتجر عبر `tenantMiddleware` (يفضل Header `x-subdomain: <subdomain>`).
> - المسار عام للواجهة الأمامية للمتجر ولا يتطلب Token.

---

## 1. جلب أقسام الصفحة الرئيسية النشطة (`Get User Sections`)
- **API:** `GET /api/user/sections`
- **Headers:**
  - `x-subdomain: <subdomain>` (مطلوب)
- **Path Params:** لا يوجد
- **Query Params:**
  - `page` (`number`، اختياري، افتراضي `1`): رقم الصفحة.
  - `limit` (`number`، اختياري، افتراضي `10`): عدد العناصر في الصفحة.
  - `lang` (`string`، اختياري): كود اللغة.
- **Body:** لا يوجد
- **الشرح:** يجلب الأقسام المفعّلة (`status = true`) من قاعدة بيانات المتجر مرتبة تصاعدياً حسب `order` ثم `createdAt`، ويعيد لكل قسم `id`, `name`, `theme_name`, `type`, `order`, `settings`, `data`, `status` مع ترقيم الصفحات (`pagination`).
