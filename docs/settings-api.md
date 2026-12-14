# Settings API Documentation

توثيق كامل لـ **Tenant Settings APIs** بعد إضافة حقلي الألوان:
- `primaryColor` (**Required**)
- `secondaryColor` (**Optional / Nullable**)

---

## Base URL & Tenant Resolution

```text
https://api-{subdomain}.wegostores.com
```
مثال:
```text
https://api-ahmed.wegostores.com
```

> يتم تحديد الـ Tenant تلقائياً من الـ `subdomain` في الـ Host أو من الهيدر `x-subdomain`.

---

## Common Headers

| Header | Required | Value / Description |
| --- | --- | --- |
| `Authorization` | Yes (لـ `sub_admin` فقط) | `Bearer <ACCESS_TOKEN>` |
| `x-subdomain` | Optional | اسم الـ subdomain في حال لم يكن موجوداً في الـ Host (مثل `ahmed`) |
| `Content-Type` | Yes (في `POST` / `PUT`) | `application/json` أو `multipart/form-data` (عند رفع صورة `logo`) |

---

## 1. Get Sub-Admin Settings

جلب إعدادات المتجر للوحة تحكم الـ Sub-Admin (يدعم اللغة المحددة عبر `?lang=`).

- **Method & Endpoint**: `GET /api/sub_admin/settings`
- **Permission**: `settings` -> `view`

### Query Params
| Param | Type | Required | Description |
| --- | --- | --- | --- |
| `lang` | `string` | No | كود اللغة المطلوبة لترجمة `localized_brand_name` (مثال: `en`, `ar`). في حال عدم وجوده أو عدم توفر الترجمة يتم الرجوع لأول لغة متاحة. |

### Headers
- `Authorization: Bearer <token>`
- `x-subdomain: <subdomain>` *(اختياري إذا كان الـ Host يحتوي على الـ subdomain)*

### Request Body
لا يوجد.

### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "settings": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "whatsapp": "+201000000000",
      "instagram": "https://instagram.com/store",
      "tiktok": "https://tiktok.com/@store",
      "facebook": "https://facebook.com/store",
      "brand_name": {
        "ar": "متجر أحمد",
        "en": "Ahmed Store"
      },
      "localized_brand_name": "Ahmed Store",
      "logo": "https://api-ahmed.wegostores.com/uploads/logo.png",
      "lat": "30.04440000",
      "lng": "31.23570000",
      "address": "Cairo, Egypt",
      "map_url": "https://www.google.com/maps/search/?api=1&query=30.04440000,31.23570000",
      "review_active": true,
      "api_key": "ws_...",
      "currency": "EGP",
      "primaryColor": "#1E40AF",
      "secondaryColor": "#F59E0B",
      "createdAt": "2026-12-13T12:00:00.000Z",
      "updatedAt": "2026-12-13T12:00:00.000Z"
    }
  }
}
```
> إذا لم يتم إنشاء إعدادات بعد، يرجع `{ "settings": null }`.
> إذا كان صف الإعدادات موجوداً بدون `api_key`، يقوم السيرفر بتوليد `api_key` وحفظه تلقائياً عند الجلب.

---

## 2. Create or Update Sub-Admin Settings (Add & Upsert)

إنشاء إعدادات المتجر لأول مرة (إذا كان الجدول فارغاً) أو تحديثها (إذا كانت موجودة بالفعل). يدعم نفس الـ Controller كلاً من `POST` و`PUT`.

- **Method & Endpoint**:
  - `POST /api/sub_admin/settings`
  - `PUT /api/sub_admin/settings`
- **Permission**: `settings` -> `edit`

### Query Params
| Param | Type | Required | Description |
| --- | --- | --- | --- |
| `lang` | `string` | No | كود اللغة المطلوبة لترجمة `localized_brand_name` في الـ Response (مثال: `en`, `ar`). |

### Headers
- `Authorization: Bearer <token>`
- `x-subdomain: <subdomain>` *(اختياري إذا كان الـ Host يحتوي على الـ subdomain)*
- `Content-Type: application/json` أو `multipart/form-data`

### Request Body
| Field | Type | Required | Max / Rules | Description |
| --- | --- | --- | --- | --- |
| `primaryColor` | `string` | **Yes** | `min(1)`, `max(50)`, `trim` | اللون الأساسي للمتجر (مثال: `#1E40AF`). |
| `secondaryColor` | `string \| null` | No | `max(50)`, `trim` | اللون الثانوي للمتجر (مثال: `#F59E0B`). |
| `whatsapp` | `string \| null` | No | `trim` | رقم أو رابط واتساب. |
| `instagram` | `string \| null` | No | `trim` | رابط إنستجرام. |
| `tiktok` | `string \| null` | No | `trim` | رابط تيك توك. |
| `facebook` | `string \| null` | No | `trim` | رابط فيسبوك. |
| `brand_name` | `object \| null` | No | `Record<string, string>` | اسم البراند متعدد اللغات مثل `{"ar": "...", "en": "..."}`. |
| `logo` | `file \| string \| null` | No | Multipart file أو URL | صورة الشعار (تُرفع عبر `multipart/form-data` باسم الحقل `logo` أو كـ URL مباشر، وممنوع Base64). |
| `lat` | `number \| string \| null` | No | - | خط العرض للموقع. |
| `lng` | `number \| string \| null` | No | - | خط الطول للموقع. |
| `address` | `string \| null` | No | `trim` | العنوان النصي. |
| `review_active` | `boolean` | No | Default: `false` | تفعيل أو إيقاف تقييمات العملاء. |
| `currency` | `string \| null` | No | `max(20)`, Default: `"EGP"` | عملة المتجر. |

#### Example Request Body (`application/json`)
```json
{
  "primaryColor": "#1E40AF",
  "secondaryColor": "#F59E0B",
  "brand_name": {
    "ar": "متجر أحمد",
    "en": "Ahmed Store"
  },
  "whatsapp": "+201000000000",
  "currency": "EGP",
  "review_active": true,
  "lat": 30.0444,
  "lng": 31.2357,
  "address": "Cairo, Egypt"
}
```

### Response (`201 Created` عند الإنشاء لأول مرة / `200 OK` عند التحديث)
```json
{
  "success": true,
  "data": {
    "message": "Settings updated successfully",
    "settings": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "whatsapp": "+201000000000",
      "instagram": null,
      "tiktok": null,
      "facebook": null,
      "brand_name": {
        "ar": "متجر أحمد",
        "en": "Ahmed Store"
      },
      "localized_brand_name": "Ahmed Store",
      "logo": "https://api-ahmed.wegostores.com/uploads/logo.png",
      "lat": "30.04440000",
      "lng": "31.23570000",
      "address": "Cairo, Egypt",
      "map_url": "https://www.google.com/maps/search/?api=1&query=30.04440000,31.23570000",
      "review_active": true,
      "currency": "EGP",
      "primaryColor": "#1E40AF",
      "secondaryColor": "#F59E0B",
      "createdAt": "2026-12-13T12:00:00.000Z",
      "updatedAt": "2026-12-13T12:05:00.000Z"
    }
  }
}
```
> **ملاحظة**: في استجابة `POST` / `PUT` لا يتم إرجاع `api_key`، بينما يظهر في `GET /api/sub_admin/settings`.

### Error Responses
- `400 Bad Request`: في حال عدم إرسال `primaryColor` أو إرسالها فارغة (`"primaryColor is required"`).
- `400 / 404`: في حال عدم وجود الـ `subdomain` في قاعدة البيانات المركزية (`Subdomain not found`).

---

## 3. Get Storefront User Settings

جلب إعدادات المتجر للواجهة الأمامية (المستخدم النهائي) بدون `api_key`.

- **Method & Endpoint**: `GET /api/user/settings`

### Query Params
| Param | Type | Required | Description |
| --- | --- | --- | --- |
| `lang` | `string` | No | كود اللغة المطلوبة لترجمة `brand_name` (مثال: `en`, `ar`). |

### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "settings": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "whatsapp": "+201000000000",
      "instagram": null,
      "tiktok": null,
      "facebook": null,
      "brand_name": "Ahmed Store",
      "logo": "https://api-ahmed.wegostores.com/uploads/logo.png",
      "lat": "30.04440000",
      "lng": "31.23570000",
      "address": "Cairo, Egypt",
      "map_url": "https://www.google.com/maps/search/?api=1&query=30.04440000,31.23570000",
      "review_active": true,
      "currency": "EGP",
      "primaryColor": "#1E40AF",
      "secondaryColor": "#F59E0B"
    }
  }
}
```

---

## ملخص التعديلات البرمجية والـ Migration

1. **Tenant Model** (`src/models/tenant/settings.ts`): إضافة `primaryColor` (`primary_color`, `NOT NULL`) و`secondaryColor` (`secondary_color`, nullable).
2. **Validator** (`src/validators/sub_admin/settings.ts`): جعل `primaryColor` إجبارياً و`secondaryColor` اختيارياً في `upsertSettingsSchema`.
3. **Controllers** (`src/controllers/sub_admin/settings.ts` و`src/controllers/user/settings.ts`): دعم الحقلين في الإضافة والتحديث (Upsert) والجلب.
4. **Schema Sync** (`src/services/tenantSchemaService.ts` في `SubAdminECommerce` و`ECommerce`): إضافة `primary_color` و`secondary_color` لتعريف جدول `settings`.
5. **Database Migration**: تشغيل `npm run db:migrate:tenants` عند توفر اتصال MySQL لتحديث قواعد بيانات الـ tenants الحالية.
