# توثيق Meta Ads Integration API (SubAdminECommerce)

توثيق كامل لتكامل **Meta Ads (Facebook & Instagram Ads)** داخل نظام `SubAdminECommerce` متعدد المستأجرين (Multi-Tenancy)، شامل هيكل قاعدة البيانات، الـ Headers، الـ Query Params، الـ Request Body، الـ Responses، وشرح طريقة حساب `conversion_rate` وباقي المقاييس.

---

## 1. نظرة عامة والملفات المنشأة / المعدلة

| الملف | الدور |
|---|---|
| `src/models/tenant/metaAds.ts` | تعريف جدول `meta_ads` في قاعدة بيانات كل Tenant |
| `src/models/tenant/index.ts` | تصدير موديل `metaAds` ضمن `schema.ts` |
| `src/services/tenantSchemaService.ts` (في `SubAdminECommerce` و `ECommerce`) | إضافة تعريف جدول `meta_ads` إلى `TENANT_TABLE_DEFINITIONS` لضمان إنشائه للـ Tenants الجدد والحاليين عند الـ Migration |
| `src/services/metaAdsService.ts` | الاتصال بـ Meta Graph / Marketing API وحساب `conversion_rate` وباقي مؤشرات الأداء |
| `src/validators/sub_admin/metaAds.ts` | التحقق من المدخلات باستخدام `Zod` (وتوليد توثيق Swagger تلقائياً) |
| `src/controllers/sub_admin/metaAds.ts` | دوال التحكم (`getMetaAds`, `upsertMetaAds`, `getMetaAdsInsights`) |
| `src/routes/sub_admin/metaAds.ts` | تعريف الـ Routes وربط الصلاحيات والـ Validation |
| `src/routes/sub_admin/index.ts` | ربط الراوتر على المسار `/meta_ads` |

**Base URL للـ Sub-Admin:**
```text
/api/sub_admin/meta_ads
```

---

## 2. هيكل جدول قاعدة البيانات (`meta_ads`)

| العمود | النوع | إلزامي | الافتراضي | الشرح |
|---|---|---|---|---|
| `id` | `CHAR(36)` | نعم | `UUID()` | المعرّف الفريد للسجل |
| `ad_account_id` | `VARCHAR(255)` | نعم | - | رقم حساب الإعلانات في Meta (يُضاف له `act_` تلقائياً إذا لم يُرسل، مثل `act_123456789`) |
| `access_token` | `TEXT` | نعم | - | Meta System User / Marketing API Access Token (يجب أن يمتلك صلاحية `ads_read`) |
| `app_id` | `VARCHAR(255)` | لا | `NULL` | معرّف التطبيق في Meta Developers |
| `app_secret` | `TEXT` | لا | `NULL` | السر الخاص بالتطبيق؛ عند وجوده يتم توليد `appsecret_proof` (HMAC-SHA256) تلقائياً في كل طلب إلى Meta |
| `pixel_id` | `VARCHAR(255)` | لا | `NULL` | رقم Meta Pixel المرتبط بالمتجر |
| `api_version` | `VARCHAR(20)` | نعم | `'v21.0'` | إصدار Meta Graph API المستخدم |
| `status` | `BOOLEAN` | نعم | `true` | تفعيل (`true`) أو إيقاف (`false`) التكامل |
| `created_at` | `TIMESTAMP` | نعم | `CURRENT_TIMESTAMP` | تاريخ الإنشاء |
| `updated_at` | `TIMESTAMP` | نعم | `CURRENT_TIMESTAMP` | تاريخ آخر تعديل |

---

## 3. الـ Headers المطلوبة والصلاحيات

جميع الـ Endpoints الخاصة بـ Meta Ads تمر عبر `tenantMiddleware` و `checkPermission`:

| Header | إلزامي | القيمة / المثال | الشرح |
|---|---|---|---|
| `Authorization` | نعم | `Bearer <ADMIN_JWT_TOKEN>` | توكن الأدمن أو الموظف (أو يُقرأ من cookie باسم `token`) |
| `x-subdomain` | نعم (أو من الدومين الفرعي في الـ Host) | `ahmed` | اسم الـ Subdomain الخاص بالـ Tenant لتحديد قاعدة البيانات |
| `Content-Type` | نعم في `PUT` | `application/json` | نوع جسم الطلب |

**الصلاحيات المطلوبة (`checkPermission`):**
- `GET /` و `GET /insights`: صلاحية `"settings"` مع action `"view"` (أو `"all"`، أو أدمن بدون `role_id`).
- `PUT /`: صلاحية `"settings"` مع action `"edit"` (أو `"all"`، أو أدمن بدون `role_id`).

---

## 4. تفاصيل الـ APIs

---

### A) جلب إعدادات Meta Ads المخزنة (Fetch Settings)

يُرجع إعدادات ومفاتيح Meta Ads المخزنة حالياً في قاعدة بيانات الـ Tenant، أو `null` إذا لم يتم إعدادها بعد.

- **Method:** `GET`
- **Endpoint:** `/api/sub_admin/meta_ads`
- **Query Params:** لا يوجد
- **Body:** لا يوجد

#### Success Response (`200 OK`)

في حالة وجود إعدادات:
```json
{
  "success": true,
  "data": {
    "meta_ads": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "ad_account_id": "act_123456789012345",
      "access_token": "EAABsbCS1iHgBA...",
      "app_id": "987654321098765",
      "app_secret": "a1b2c3d4e5f6...",
      "pixel_id": "112233445566778",
      "api_version": "v21.0",
      "status": true,
      "createdAt": "2026-12-14T10:00:00.000Z",
      "updatedAt": "2026-12-14T10:00:00.000Z"
    }
  }
}
```

في حالة عدم الإعداد مسبقاً:
```json
{
  "success": true,
  "data": {
    "meta_ads": null
  }
}
```

---

### B) حفظ أو تحديث إعدادات Meta Ads (Upsert Settings)

يقوم بإنشاء سجل جديد إذا لم يكن موجوداً (`201 Created`)، أو تحديث السجل الموجود (`200 OK`).

- **Method:** `PUT`
- **Endpoint:** `/api/sub_admin/meta_ads`
- **Query Params:** لا يوجد

#### Request Body (`application/json`)

| الحقل | النوع | إلزامي | الافتراضي | ملاحظات / Validation |
|---|---|---|---|---|
| `ad_account_id` | `string` | نعم | - | غير فارغ؛ يقبل `123456789` أو `act_123456789` ويتم توحيده ليبدأ بـ `act_` |
| `access_token` | `string` | نعم | - | غير فارغ؛ System User / Long-lived Access Token |
| `app_id` | `string \| null` | لا | `null` | Meta App ID |
| `app_secret` | `string \| null` | لا | `null` | Meta App Secret (اختياري؛ يزيد الأمان عبر `appsecret_proof`) |
| `pixel_id` | `string \| null` | لا | `null` | Meta Pixel ID |
| `api_version` | `string` | لا | `"v21.0"` | يجب أن يطابق الصيغة `^v?\d+\.\d+$` مثل `v21.0` أو `21.0` |
| `status` | `boolean` | لا | `true` | يقبل `true`/`false` أو `"true"`/`"1"` |

**مثال Request Body:**
```json
{
  "ad_account_id": "123456789012345",
  "access_token": "EAABsbCS1iHgBA...",
  "app_id": "987654321098765",
  "app_secret": "a1b2c3d4e5f6...",
  "pixel_id": "112233445566778",
  "api_version": "v21.0",
  "status": true
}
```

#### Success Response (`201 Created` عند الإنشاء / `200 OK` عند التحديث)

```json
{
  "success": true,
  "data": {
    "message": "Meta Ads settings created successfully",
    "meta_ads": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "ad_account_id": "act_123456789012345",
      "access_token": "EAABsbCS1iHgBA...",
      "app_id": "987654321098765",
      "app_secret": "a1b2c3d4e5f6...",
      "pixel_id": "112233445566778",
      "api_version": "v21.0",
      "status": true,
      "createdAt": "2026-12-14T10:00:00.000Z",
      "updatedAt": "2026-12-14T10:00:00.000Z"
    }
  }
}
```
*(في حالة التحديث تكون `message`: `"Meta Ads settings updated successfully"` وحالة HTTP `200`)*

---

### C) جلب بيانات وتحليلات Meta Ads ومعدل التحويل (Fetch Insights & Conversion Rate)

يجلب المفاتيح المخزنة في جدول `meta_ads` تلقائياً، يتصل بـ Meta Marketing API، ويرجع بيانات الحساب مع `summary` مجمّع و `items` مفصلة على رأسها `conversion_rate`.

- **Method:** `GET`
- **Endpoint:** `/api/sub_admin/meta_ads/insights`
- **Body:** لا يوجد

#### Query Params (جميعها اختيارية)

| المعامل | النوع | الافتراضي | القيم المسموحة / الصيغة | الشرح |
|---|---|---|---|---|
| `date_preset` | `string` | `last_30d` | `today`, `yesterday`, `last_3d`, `last_7d`, `last_14d`, `last_28d`, `last_30d`, `last_90d`, `this_month`, `last_month`, `this_quarter`, `last_quarter`, `this_year`, `last_year`, `maximum` | الفترة الزمنية الجاهزة (يتم تجاهلها إذا تم إرسال `since` و `until`) |
| `since` | `string` | - | `YYYY-MM-DD` | تاريخ البداية (يجب إرساله مع `until` وأن يكون `since <= until`) |
| `until` | `string` | - | `YYYY-MM-DD` | تاريخ النهاية (يجب إرساله مع `since`) |
| `level` | `string` | `account` | `account`, `campaign`, `adset`, `ad` | مستوى التفصيل المطلوب (على مستوى الحساب كله أو الحملات أو المجموعات الإعلانية أو الإعلانات) |
| `time_increment` | `string` | - | مثلاً `1` (يومي), `7` (أسبوعي), `monthly`, `all_days` | تقسيم البيانات زمنياً داخل الفترة |
| `conversion_action` | `string` | `purchase` | أي `action_type` من Meta مثل `purchase`, `omni_purchase`, `lead`, `add_to_cart` | الحدث الذي يُحسب على أساسه التحويل و`conversion_rate` |

**أمثلة على الاستدعاء:**
- ملخص آخر 30 يوم على مستوى الحساب:
  `GET /api/sub_admin/meta_ads/insights`
- تفاصيل الحملات لآخر 7 أيام:
  `GET /api/sub_admin/meta_ads/insights?date_preset=last_7d&level=campaign`
- فترة مخصصة مقسمة يومياً:
  `GET /api/sub_admin/meta_ads/insights?since=2026-12-01&until=2026-12-14&time_increment=1`

#### Success Response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "account": {
      "id": "act_123456789012345",
      "name": "My Store Ad Account",
      "currency": "EGP",
      "timezone_name": "Africa/Cairo",
      "account_status": 1
    },
    "query": {
      "level": "campaign",
      "conversion_action": "purchase",
      "date_preset": "last_30d",
      "since": null,
      "until": null,
      "time_increment": null
    },
    "summary": {
      "date_start": "2026-11-14",
      "date_stop": "2026-12-13",
      "conversion_rate": 3.45,
      "landing_page_conversion_rate": 4.12,
      "conversions": 120,
      "conversion_value": 48000,
      "cost_per_conversion": 83.33,
      "roas": 4.8,
      "aov": 400,
      "spend": 10000,
      "impressions": 250000,
      "reach": 180000,
      "frequency": 1.39,
      "clicks": 4200,
      "link_clicks": 3480,
      "ctr": 1.68,
      "cpc": 2.38,
      "cpm": 40,
      "funnel": {
        "landing_page_views": 2912,
        "add_to_cart": 540,
        "initiate_checkout": 230,
        "leads": 15
      }
    },
    "items": [
      {
        "date_start": "2026-11-14",
        "date_stop": "2026-12-13",
        "campaign_id": "120210000000001",
        "campaign_name": "Winter Sale - Conversions",
        "conversion_rate": 3.45,
        "landing_page_conversion_rate": 4.12,
        "conversions": 120,
        "conversion_value": 48000,
        "cost_per_conversion": 83.33,
        "roas": 4.8,
        "aov": 400,
        "spend": 10000,
        "impressions": 250000,
        "reach": 180000,
        "frequency": 1.39,
        "clicks": 4200,
        "link_clicks": 3480,
        "ctr": 1.68,
        "cpc": 2.38,
        "cpm": 40,
        "funnel": {
          "landing_page_views": 2912,
          "add_to_cart": 540,
          "initiate_checkout": 230,
          "leads": 15
        }
      }
    ]
  }
}
```

---

## 5. شرح المقاييس وطريقة الحساب

| الحقل | المعادلة / المصدر | الشرح |
|---|---|---|
| `conversion_rate` | `(conversions / link_clicks) * 100` (وإذا كان `link_clicks = 0` يستخدم `clicks`) | نسبة التحويل المئوية (`%`) من نقرات الرابط إلى عمليات الشراء/التحويل |
| `landing_page_conversion_rate` | `(conversions / landing_page_views) * 100` | نسبة التحويل من زيارات صفحة الهبوط الفعلية |
| `conversions` | من `actions` في Meta (`purchase`, `omni_purchase`, `offsite_conversion.fb_pixel_purchase` أو `conversion_action`) | إجمالي عدد التحويلات |
| `conversion_value` | من `action_values` لنفس الحدث | إجمالي قيمة المبيعات العائدة من الإعلانات |
| `cost_per_conversion` | `spend / conversions` | تكلفة التحويل الواحد (CPA) |
| `roas` | `conversion_value / spend` (مع fallback لـ `purchase_roas` من Meta) | العائد على الإنفاق الإعلاني |
| `aov` | `conversion_value / conversions` | متوسط قيمة الطلب |
| `spend` | من Meta API | إجمالي الإنفاق بعملة الحساب |
| `impressions` | من Meta API | عدد مرات الظهور |
| `reach` | من Meta API | عدد الأشخاص الفريدين الذين شاهدوا الإعلان |
| `frequency` | `impressions / reach` | متوسط مرات ظهور الإعلان للشخص الواحد |
| `clicks` / `link_clicks` | `clicks` / `inline_link_clicks` | إجمالي النقرات ونقرات الرابط |
| `ctr` | `(clicks / impressions) * 100` | نسبة النقر إلى الظهور (`%`) |
| `cpc` | `spend / clicks` | متوسط تكلفة النقرة |
| `cpm` | `(spend / impressions) * 1000` | تكلفة الألف ظهور |
| `funnel` | من `actions` | مراحل القمع التسويقي: `landing_page_views`, `add_to_cart`, `initiate_checkout`, `leads` |

---

## 6. حالات الأخطاء المتوقعة (Error Responses)

تُرجع جميع الأخطاء بصيغة:
```json
{
  "success": false,
  "error": {
    "code": 400,
    "message": "Error description here"
  }
}
```

| الحالة | كود HTTP | السبب |
|---|---|---|
| لم يتم إعداد `meta_ads` بعد | `404` | `"Meta Ads integration is not configured yet"` |
| التكامل معطل (`status = false`) | `400` | `"Meta Ads integration is currently disabled"` |
| بيانات الاعتماد ناقصة | `400` | `"Meta Ads credentials (ad_account_id and access_token) are required"` |
| خطأ من Meta API (توكن منتهي / صلاحيات ناقصة / ID خطأ) | `400` | `"Meta Ads API error: <رسالة Meta>"` |
| خطأ في الـ Query أو Body (Zod) | `400` | تفاصيل الحقول المخالفة |
| توكن الأدمن مفقود أو غير صالح | `401` | `"Authentication token is required"` |
| عدم امتلاك صلاحية `settings` | `403` | `"Access denied: You do not have permission..."` |

---

## 7. ملاحظة التشغيل (Database Migration)

لتطبيق جدول `meta_ads` على جميع الـ Tenants الحاليين بعد تشغيل MySQL، نفّذ الأمر التالي داخل `SubAdminECommerce`:
```powershell
npm run db:migrate:tenants
```
أما أي Tenant جديد يتم إنشاؤه مستقبلاً فسيتم إنشاء جدول `meta_ads` له تلقائياً عبر `createTenantSchema`.
