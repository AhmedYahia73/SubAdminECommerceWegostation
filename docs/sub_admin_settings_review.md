# Sub-Admin Settings & Product Reviews Documentation

## 1. نظرة عامة وشرح التعديلات (Overview & Changes)

تمت إضافة خاصية تفعيل/تعطيل تقييمات العملاء للمنتجات (`review_active`) على مستوى إعدادات المتجر (Tenant Settings):

- **تحديث جدول الإعدادات (`settings`)**:
  - إضافة عمود `review_active` من نوع `boolean` بقيمة افتراضية `false` (`NOT NULL DEFAULT FALSE`).
  - تحديث تعريفات الجداول الموحدة `TENANT_TABLE_DEFINITIONS` في كلٍ من `SubAdminECommerce` و `ECommerce` لضمان إنشاء العمود تلقائياً للمتاجر الجديدة والحالية عند تشغيل المايجريشن (`npm run db:migrate:tenants`).
- **تحديث Validator (`src/validators/sub_admin/settings.ts`)**:
  - إضافة `review_active: z.boolean().optional()` في `upsertSettingsSchema`.
- **تحديث Controller (`src/controllers/sub_admin/settings.ts`)**:
  - دعم استقبال وحفظ وتحديث قيمة `review_active` في `createOrUpdateSettings` (سواء عبر `POST` أو `PUT`).
  - إرجاع `review_active` تلقائياً ضمن بيانات `settings` في `getSettings` و `createOrUpdateSettings`.

---

## 2. API Endpoints

### A. جلب إعدادات المتجر (Get Settings)

- **Endpoint:** `GET /api/sub_admin/settings`
- **Authentication:** مطلوب (Sub-Admin JWT Token + `checkOnlyAdmin()`)

#### Headers
| Header | Required | Value | Description |
| --- | --- | --- | --- |
| `Authorization` | Yes | `Bearer <token>` | توكن الأدمن (Sub-Admin) |
| `x-subdomain` | Conditional | `<tenant_subdomain>` | اسم الـ subdomain الخاص بالمتجر (أو يُؤخذ من الـ host) |

#### Query Params
| Param | Type | Required | Description |
| --- | --- | --- | --- |
| `lang` | string | No | كود اللغة المطلوبة لترجمة `brand_name` في `localized_brand_name` |

#### Response (`200 OK`)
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
        "ar": "متجر تجريبي",
        "en": "Demo Store"
      },
      "localized_brand_name": "متجر تجريبي",
      "logo": "http://localhost:3000/uploads/logo.png",
      "lat": "30.04440000",
      "lng": "31.23570000",
      "address": "Cairo, Egypt",
      "map_url": "https://www.google.com/maps/search/?api=1&query=30.04440000,31.23570000",
      "review_active": true,
      "createdAt": "2026-12-03T12:00:00.000Z",
      "updatedAt": "2026-12-03T12:30:00.000Z"
    }
  }
}
```

---

### B. إنشاء أو تحديث إعدادات المتجر (Create or Update Settings)

- **Endpoint:** `POST /api/sub_admin/settings` أو `PUT /api/sub_admin/settings`
- **Authentication:** مطلوب (Sub-Admin JWT Token + `checkOnlyAdmin()`)
- **Content-Type:** `multipart/form-data` (يدعم رفع `logo`) أو `application/json`

#### Headers
| Header | Required | Value | Description |
| --- | --- | --- | --- |
| `Authorization` | Yes | `Bearer <token>` | توكن الأدمن (Sub-Admin) |
| `x-subdomain` | Conditional | `<tenant_subdomain>` | اسم الـ subdomain الخاص بالمتجر |
| `Content-Type` | Yes | `multipart/form-data` أو `application/json` | نوع البيانات المرسلة |

#### Request Body
| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `whatsapp` | string \| null | No | - | رقم الواتساب |
| `instagram` | string \| null | No | - | رابط إنستجرام |
| `tiktok` | string \| null | No | - | رابط تيك توك |
| `facebook` | string \| null | No | - | رابط فيسبوك |
| `brand_name` | object \| null | No | - | اسم البراند متعدد اللغات مثل `{"ar": "...", "en": "..."}` |
| `logo` | file \| string \| null | No | - | ملف الصورة أو رابطها |
| `lat` | number \| string \| null | No | - | خط العرض |
| `lng` | number \| string \| null | No | - | خط الطول |
| `address` | string \| null | No | - | العنوان |
| `review_active` | boolean | No | `false` | تفعيل أو تعطيل تقييمات العملاء للمنتجات |

#### Example Request Body (`application/json`)
```json
{
  "review_active": true
}
```

> **ملاحظة:** في حالة إرسال `multipart/form-data`، يقوم `parseFormDataJson` بتحويل `"true"` و `"false"` تلقائياً إلى `boolean`.

#### Response (`200 OK` عند التحديث / `201 Created` عند الإنشاء لأول مرة)
```json
{
  "success": true,
  "data": {
    "message": "Settings updated successfully",
    "settings": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "whatsapp": "+201000000000",
      "instagram": "https://instagram.com/store",
      "tiktok": "https://tiktok.com/@store",
      "facebook": "https://facebook.com/store",
      "brand_name": {
        "ar": "متجر تجريبي",
        "en": "Demo Store"
      },
      "localized_brand_name": "متجر تجريبي",
      "logo": "http://localhost:3000/uploads/logo.png",
      "lat": "30.04440000",
      "lng": "31.23570000",
      "address": "Cairo, Egypt",
      "map_url": "https://www.google.com/maps/search/?api=1&query=30.04440000,31.23570000",
      "review_active": true,
      "createdAt": "2026-12-03T12:00:00.000Z",
      "updatedAt": "2026-12-03T12:35:00.000Z"
    }
  }
}
```
