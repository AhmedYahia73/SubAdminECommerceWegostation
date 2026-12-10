# User Tracking & Analytics Pixels API Documentation

> توثيق الـ API العام (بدون تسجيل دخول - **Without Auth**) لجلب مفاتيح التتبع والتحليلات (**Facebook Pixel**, **TikTok Pixel**, **Google Analytics**) الخاصة بالمتجر للفرونت إند.

---

## 1. شرح عام (Overview)

- هذا الـ Endpoint مخصص لواجهة المتجر (Storefront / Frontend) لقراءة إعدادات الـ Pixels و Google Analytics الخاصة بالـ Tenant بناءً على الـ `subdomain` فقط **بدون الحاجة لتوكن مصادقة (No Auth)**.
- يتم استدعاء الجداول الثلاثة (`facebook_pixels`, `tiktok_pixels`, `google_analytics`) بالتوازي وإرجاع المفاتيح العامة فقط:
  - لا يتم إرجاع أي بيانات حساسة مثل `access_token` الخاص بـ TikTok.
  - إذا لم يقم التاجر (Sub-Admin) بإضافة إعدادات لأي خدمة بعد، تعود قيمتها `null` مع `status: false` لكي يتمكن الفرونت إند من التعامل معها بأمان دون أخطاء.
- **الملفات المرتبطة**:
  - الراوتر: `src/routes/user/lookups.ts` (مربوط في `src/routes/user/index.ts` على `/api/user/lookups`)
  - الكنترولر: `getUserTrackingPixels` في `src/controllers/user/lookups.ts`

---

## 2. Get Tracking & Analytics Pixels

- **Method & URL**: `GET /api/user/lookups/tracking`
- **Auth Required**: **لا (Public - Without Auth)**

### Headers
| Header | Required | Value / Description |
| :--- | :---: | :--- |
| `x-subdomain` | **نعم** (أو عبر الـ Host) | اسم الـ Subdomain الخاص بالمتجر (مثال: `ahmed`) |

### Query Params / Path Params / Body
- لا يوجد.

---

### Response `200 OK` (عند وجود البيانات)
```json
{
  "success": true,
  "data": {
    "facebook_pixel": {
      "pixel_id": "123456789012345",
      "status": true
    },
    "tiktok_pixel": {
      "pixel_id": "CXXXXXXXXXXXXXXXXX",
      "status": true
    },
    "google_analytics": {
      "tracking_id": "G-XXXXXXXXXX",
      "analytics_property_id": "123456789",
      "status": true
    }
  }
}
```

### Response `200 OK` (عند عدم ضبط الإعدادات بعد)
```json
{
  "success": true,
  "data": {
    "facebook_pixel": {
      "pixel_id": null,
      "status": false
    },
    "tiktok_pixel": {
      "pixel_id": null,
      "status": false
    },
    "google_analytics": {
      "tracking_id": null,
      "analytics_property_id": null,
      "status": false
    }
  }
}
```

### شرح الحقول المرجعة (Response Fields)
| Key | Field | Type | Description |
| :--- | :--- | :--- | :--- |
| `facebook_pixel` | `pixel_id` | `string \| null` | Facebook Pixel ID |
| `facebook_pixel` | `status` | `boolean` | هل Facebook Pixel مفعّل أم لا |
| `tiktok_pixel` | `pixel_id` | `string \| null` | TikTok Pixel ID |
| `tiktok_pixel` | `status` | `boolean` | هل TikTok Pixel مفعّل أم لا |
| `google_analytics` | `tracking_id` | `string \| null` | Google Analytics Tracking / Measurement ID |
| `google_analytics` | `analytics_property_id` | `string \| null` | Google Analytics Property ID |
| `google_analytics` | `status` | `boolean` | هل Google Analytics مفعّل أم لا |

---

## 3. أخطاء محتملة (Error Responses)

- **`400 / 404 Subdomain not found`**: عند إرسال `x-subdomain` غير موجود أو عدم تمرير subdomain صالح في الطلب.
