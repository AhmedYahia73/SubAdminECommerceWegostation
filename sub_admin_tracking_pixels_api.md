# Sub-Admin Tracking & Analytics Pixels API Documentation

> توثيق التعديلات والـ APIs الخاصة بإدارة أكواد التتبع والتحليلات (**Facebook Pixel**, **TikTok Pixel**, **Google Analytics**) للـ **Sub-Admin** (Fetch & Upsert).

---

## 1. شرح التعديلات (Summary of Changes)

1. **إضافة 3 جداول في قاعدة بيانات الـ Tenant**:
   - **`facebook_pixels`** ([facebookPixels.ts](file:///c:/My%20Projects/Wego/TenantECommerce/src/models/tenant/facebookPixels.ts)):
     - `id`: `CHAR(36)` (UUID تلقائي - Primary Key)
     - `pixel_id`: `VARCHAR(255)` (مطلوب - Facebook Pixel ID)
     - `status`: `BOOLEAN` (افتراضي `true`)
     - `created_at` / `updated_at`: `TIMESTAMP`
   - **`tiktok_pixels`** ([tiktokPixels.ts](file:///c:/My%20Projects/Wego/TenantECommerce/src/models/tenant/tiktokPixels.ts)):
     - `id`: `CHAR(36)` (UUID تلقائي - Primary Key)
     - `pixel_id`: `VARCHAR(255)` (مطلوب - TikTok Pixel ID)
     - `access_token`: `VARCHAR(500)` (اختياري / Nullable - للـ Events API مستقبلاً إن احتجت)
     - `status`: `BOOLEAN` (افتراضي `true`)
     - `created_at` / `updated_at`: `TIMESTAMP`
   - **`google_analytics`** ([googleAnalytics.ts](file:///c:/My%20Projects/Wego/TenantECommerce/src/models/tenant/googleAnalytics.ts)):
     - `id`: `CHAR(36)` (UUID تلقائي - Primary Key)
     - `tracking_id`: `VARCHAR(255)` (مطلوب - Tracking ID مثل `G-XXXXXXXXXX`)
     - `analytics_property_id`: `VARCHAR(255)` (مطلوب - Analytics Property ID)
     - `status`: `BOOLEAN` (افتراضي `false`)
     - `created_at` / `updated_at`: `TIMESTAMP`
   - تم تصدير الموديلز في `src/models/tenant/index.ts` وتحديث `TENANT_TABLE_DEFINITIONS` (الجداول 48، 49، 50) في:
     - `TenantECommerce/src/services/tenantSchemaService.ts`
     - `SuperECommerce/src/services/tenantSchemaService.ts`
   - > **ملاحظة:** يجب تشغيل `npm run db:migrate:tenants` بعد تشغيل MySQL لإنشاء الجداول على الـ Tenants الحاليين.

2. **الـ Routes والـ Controllers والـ Validators**:
   - Controllers: `src/controllers/sub_admin/trackingPixels.ts`
   - Validators (Zod): `src/validators/sub_admin/trackingPixels.ts`
   - Routes (مربوطة في `src/routes/sub_admin/index.ts`):
     - `src/routes/sub_admin/facebookPixels.ts` -> `/api/sub_admin/facebook_pixels`
     - `src/routes/sub_admin/tiktokPixels.ts` -> `/api/sub_admin/tiktok_pixels`
     - `src/routes/sub_admin/googleAnalytics.ts` -> `/api/sub_admin/google_analytics`
   - محمية بصلاحيات: `checkPermission("settings", "view")` للـ Fetch و `checkPermission("settings", "edit")` للـ Upsert.
   - تدعم كلا من `POST` و `PUT` للـ Upsert (إنشاء سجل جديد إذا لم يوجد، أو تحديث السجل الموجود).

---

## 2. Headers المشتركة (Common Headers)

| Header | Required | Value / Description |
| :--- | :---: | :--- |
| `x-subdomain` | **نعم** (أو عبر الـ Host) | اسم الـ Subdomain الخاص بالمتجر (مثال: `ahmed`) |
| `Authorization` | **نعم** | `Bearer <sub_admin_jwt_token>` |
| `Content-Type` | في `POST` / `PUT` | `application/json` |

---

## 3. Facebook Pixel APIs (`/api/sub_admin/facebook_pixels`)

### 3.1 Fetch Facebook Pixel
- **Method & URL**: `GET /api/sub_admin/facebook_pixels`
- **Auth / Permission**: Sub-Admin Token (`settings:view`)
- **Query Params / Body**: لا يوجد

#### Response `200 OK` (عند وجود بيانات)
```json
{
  "success": true,
  "data": {
    "facebook_pixel": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "pixel_id": "123456789012345",
      "status": true,
      "createdAt": "2026-12-10T11:50:00.000Z",
      "updatedAt": "2026-12-10T11:50:00.000Z"
    }
  }
}
```

#### Response `200 OK` (عند عدم وجود بيانات)
```json
{
  "success": true,
  "data": {
    "facebook_pixel": null
  }
}
```

### 3.2 Upsert Facebook Pixel (Create or Update)
- **Method & URL**: `POST /api/sub_admin/facebook_pixels` أو `PUT /api/sub_admin/facebook_pixels`
- **Auth / Permission**: Sub-Admin Token (`settings:edit`)

#### Request Body (`application/json`)
| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `pixel_id` | `string` | **نعم** | Facebook Pixel ID (نص غير فارغ) |
| `status` | `boolean` | لا | لتفعيل أو تعطيل البكسل (افتراضي `true` عند الإنشاء) |

```json
{
  "pixel_id": "123456789012345",
  "status": true
}
```

#### Response `201 Created` (عند الإنشاء لأول مرة) / `200 OK` (عند التحديث)
```json
{
  "success": true,
  "data": {
    "message": "Facebook pixel created successfully",
    "facebook_pixel": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "pixel_id": "123456789012345",
      "status": true,
      "createdAt": "2026-12-10T11:50:00.000Z",
      "updatedAt": "2026-12-10T11:50:00.000Z"
    }
  }
}
```

---

## 4. TikTok Pixel APIs (`/api/sub_admin/tiktok_pixels`)

### 4.1 Fetch TikTok Pixel
- **Method & URL**: `GET /api/sub_admin/tiktok_pixels`
- **Auth / Permission**: Sub-Admin Token (`settings:view`)
- **Query Params / Body**: لا يوجد

#### Response `200 OK`
```json
{
  "success": true,
  "data": {
    "tiktok_pixel": {
      "id": "550e8400-e29b-41d4-a716-446655440001",
      "pixel_id": "CXXXXXXXXXXXXXXXXX",
      "access_token": null,
      "status": true,
      "createdAt": "2026-12-10T11:50:00.000Z",
      "updatedAt": "2026-12-10T11:50:00.000Z"
    }
  }
}
```
> في حالة عدم وجود سجل، يعود `"tiktok_pixel": null`.

### 4.2 Upsert TikTok Pixel (Create or Update)
- **Method & URL**: `POST /api/sub_admin/tiktok_pixels` أو `PUT /api/sub_admin/tiktok_pixels`
- **Auth / Permission**: Sub-Admin Token (`settings:edit`)

#### Request Body (`application/json`)
| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `pixel_id` | `string` | **نعم** | TikTok Pixel ID (نص غير فارغ) |
| `access_token` | `string \| null` | لا | TikTok Events API Access Token (اختياري) |
| `status` | `boolean` | لا | لتفعيل أو تعطيل البكسل (افتراضي `true` عند الإنشاء) |

```json
{
  "pixel_id": "CXXXXXXXXXXXXXXXXX",
  "status": true
}
```

#### Response `201 Created` / `200 OK`
```json
{
  "success": true,
  "data": {
    "message": "TikTok pixel updated successfully",
    "tiktok_pixel": {
      "id": "550e8400-e29b-41d4-a716-446655440001",
      "pixel_id": "CXXXXXXXXXXXXXXXXX",
      "access_token": null,
      "status": true,
      "createdAt": "2026-12-10T11:50:00.000Z",
      "updatedAt": "2026-12-10T11:51:00.000Z"
    }
  }
}
```

---

## 5. Google Analytics APIs (`/api/sub_admin/google_analytics`)

### 5.1 Fetch Google Analytics
- **Method & URL**: `GET /api/sub_admin/google_analytics`
- **Auth / Permission**: Sub-Admin Token (`settings:view`)
- **Query Params / Body**: لا يوجد

#### Response `200 OK`
```json
{
  "success": true,
  "data": {
    "google_analytics": {
      "id": "550e8400-e29b-41d4-a716-446655440002",
      "tracking_id": "G-XXXXXXXXXX",
      "analytics_property_id": "123456789",
      "status": true,
      "createdAt": "2026-12-10T11:50:00.000Z",
      "updatedAt": "2026-12-10T11:50:00.000Z"
    }
  }
}
```
> في حالة عدم وجود سجل، يعود `"google_analytics": null`.

### 5.2 Upsert Google Analytics (Create or Update)
- **Method & URL**: `POST /api/sub_admin/google_analytics` أو `PUT /api/sub_admin/google_analytics`
- **Auth / Permission**: Sub-Admin Token (`settings:edit`)

#### Request Body (`application/json`)
| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `tracking_id` | `string` | **نعم** | Google Tracking / Measurement ID (مثال: `G-XXXXXXXXXX`) |
| `analytics_property_id` | `string` | **نعم** | Google Analytics Property ID |
| `status` | `boolean` | لا | لتفعيل أو تعطيل Google Analytics (افتراضي `false` عند الإنشاء) |

```json
{
  "tracking_id": "G-XXXXXXXXXX",
  "analytics_property_id": "123456789",
  "status": true
}
```

#### Response `201 Created` / `200 OK`
```json
{
  "success": true,
  "data": {
    "message": "Google Analytics settings created successfully",
    "google_analytics": {
      "id": "550e8400-e29b-41d4-a716-446655440002",
      "tracking_id": "G-XXXXXXXXXX",
      "analytics_property_id": "123456789",
      "status": true,
      "createdAt": "2026-12-10T11:50:00.000Z",
      "updatedAt": "2026-12-10T11:50:00.000Z"
    }
  }
}
```

---

## 6. أخطاء محتملة (Error Responses)

- **`400 Bad Request`**: عند نقص حقل مطلوب مثل `pixel_id` أو `tracking_id` أو `analytics_property_id`، أو عند إرسال `status` بقيمة غير `boolean`.
- **`401 Unauthorized`**: عدم إرسال توكن الـ `sub_admin` أو انتهاء صلاحيته.
- **`403 Forbidden`**: عدم امتلاك صلاحية `settings:view` أو `settings:edit`.
- **`404 Not Found`**: الـ `subdomain` غير موجود في قاعدة البيانات المركزية.
