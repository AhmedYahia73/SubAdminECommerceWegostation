# Settings API Documentation

توثيق كامل لـ **Settings API** الخاص بإعدادات المتجر (Tenant Settings) في لوحة تحكم الأدمن (`sub_admin`) وواجهة المستخدم العامة (`user`).

---

## نظرة عامة (Overview)

- جدول `settings` يحتوي على سجل واحد لكل Tenant (متجر).
- **جميع الحقول اختيارية وقابلة لأن تكون `null` (Nullable)**.
- حقل `brand_name` يدعم تعدد اللغات (JSON Object مثل `{"ar": "...", "en": "..."}`).
- حقل `logo` يدعم الرفع عبر `multipart/form-data` أو تمرير رابط URL مباشر، ويُحذف الملف القديم تلقائياً عند التحديث أو التصفير (`null` / `""`).
- عند وجود `lat` و `lng` يتم حساب حقل `map_url` تلقائياً في الاستجابة:
  `https://www.google.com/maps/search/?api=1&query={lat},{lng}`

---

## الحقول (Schema Fields)

| الحقل | النوع | Nullable | الوصف |
| :--- | :--- | :---: | :--- |
| `id` | `UUID (char 36)` | لا | المعرف الفريد للسجل (يُنشأ تلقائياً) |
| `whatsapp` | `string` | نعم | رقم أو رابط واتساب |
| `instagram` | `string` | نعم | رابط أو حساب إنستغرام |
| `tiktok` | `string` | نعم | رابط أو حساب تيك توك |
| `facebook` | `string` | نعم | رابط صفحة فيسبوك |
| `brand_name` | `object (JSON)` | نعم | اسم البراند متعدد اللغات، مثال: `{"ar": "متجري", "en": "My Store"}` |
| `logo` | `string / file` | نعم | صورة الشعار (ملف عبر form-data أو رابط URL) |
| `lat` | `number / string` | نعم | خط العرض (Latitude) |
| `lng` | `number / string` | نعم | خط الطول (Longitude) |
| `address` | `string` | نعم | العنوان النصي للمتجر |
| `map_url` | `string \| null` | نعم | (محسوب في الـ Response) رابط خرائط جوجل عند توفر `lat` و `lng` |

---

## 1. Sub-Admin APIs (تتطلب صلاحية Admin)

### 1.1 جلب الإعدادات (Fetch Settings)

- **Method & Endpoint:** `GET /api/sub_admin/settings`
- **الوصف:** يجلب سجل الإعدادات الحالي للـ Tenant، أو يرجع `null` إذا لم يتم إنشاؤه بعد.

#### Headers
| Header | Required | الوصف |
| :--- | :---: | :--- |
| `Authorization` | نعم | `Bearer <admin_jwt_token>` |
| `x-subdomain` | نعم (أو عبر الـ Host) | اسم الـ Subdomain الخاص بالمتجر (مثال: `ahmed`) |
| `lang` | لا | كود اللغة المطلوبة (مثال: `ar` أو `en`) |

#### Query Params
| Param | Type | Required | الوصف |
| :--- | :--- | :---: | :--- |
| `lang` | `string` | لا | اللغة المطلوبة لحقل `localized_brand_name` (الافتراضي `ar` ثم أول لغة متاحة) |

#### Response `200 OK` (عند وجود بيانات)
```json
{
  "success": true,
  "data": {
    "settings": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "whatsapp": "+201000000000",
      "instagram": "https://instagram.com/mystore",
      "tiktok": "https://tiktok.com/@mystore",
      "facebook": "https://facebook.com/mystore",
      "brand_name": {
        "ar": "متجري",
        "en": "My Store"
      },
      "localized_brand_name": "متجري",
      "logo": "http://localhost:3000/uploads/1234-logo.png",
      "lat": "30.04440000",
      "lng": "31.23570000",
      "address": "القاهرة، مصر",
      "map_url": "https://www.google.com/maps/search/?api=1&query=30.04440000,31.23570000",
      "createdAt": "2026-12-01T12:00:00.000Z",
      "updatedAt": "2026-12-01T12:00:00.000Z"
    }
  }
}
```

#### Response `200 OK` (عند عدم وجود سجل بعد)
```json
{
  "success": true,
  "data": {
    "settings": null
  }
}
```

---

### 1.2 إنشاء أو تحديث الإعدادات (Create if Empty / Update if Exists)

- **Method & Endpoint:**
  - `POST /api/sub_admin/settings`
  - `PUT /api/sub_admin/settings`
- **الوصف:**
  - إذا لم يكن هناك سجل في جدول `settings`، يقوم بإنشاء سجل جديد ويعيد حالة **`201 Created`**.
  - إذا كان هناك سجل موجود مسبقاً، يقوم بتحديث الحقول المرسلة فقط (مع الحفاظ على باقي الحقول كما هي) ويعيد حالة **`200 OK`**.
  - لإزالة قيمة أي حقل أثناء التحديث، أرسل القيمة `null` أو نص فارغ `""`.

#### Headers
| Header | Required | الوصف |
| :--- | :---: | :--- |
| `Authorization` | نعم | `Bearer <admin_jwt_token>` |
| `x-subdomain` | نعم (أو عبر الـ Host) | اسم الـ Subdomain الخاص بالمتجر |
| `Content-Type` | نعم | `multipart/form-data` (عند رفع ملف `logo`) أو `application/json` |

#### Query Params
| Param | Type | Required | الوصف |
| :--- | :--- | :---: | :--- |
| `lang` | `string` | لا | اللغة المطلوبة لحقل `localized_brand_name` في الاستجابة |

#### Body Parameters (كلها Optional & Nullable)
| Field | Type | الوصف |
| :--- | :--- | :--- |
| `whatsapp` | `string \| null` | رقم أو رابط الواتساب |
| `instagram` | `string \| null` | رابط الإنستغرام |
| `tiktok` | `string \| null` | رابط التيك توك |
| `facebook` | `string \| null` | رابط الفيسبوك |
| `brand_name` | `object \| null` | كائن اللغات: `{"ar": "...", "en": "..."}` (في `form-data` يُرسل كـ JSON string ويُحوَّل تلقائياً) |
| `logo` | `File \| string \| null` | ملف صورة (`form-data`) أو رابط URL، أو `null`/`""` لحذف الشعار الحالي |
| `lat` | `number \| string \| null` | خط العرض |
| `lng` | `number \| string \| null` | خط الطول |
| `address` | `string \| null` | العنوان |

#### مثال Request (`application/json`)
```json
{
  "whatsapp": "+201000000000",
  "instagram": "https://instagram.com/mystore",
  "tiktok": "https://tiktok.com/@mystore",
  "facebook": "https://facebook.com/mystore",
  "brand_name": {
    "ar": "متجري",
    "en": "My Store"
  },
  "lat": 30.0444,
  "lng": 31.2357,
  "address": "القاهرة، مصر"
}
```

#### مثال Request (`multipart/form-data`)
- `brand_name`: `{"ar":"متجري","en":"My Store"}`
- `logo`: *(ملف صورة)*
- `whatsapp`: `+201000000000`

#### Response `201 Created` (عند الإنشاء لأول مرة)
```json
{
  "success": true,
  "data": {
    "message": "Settings created successfully",
    "settings": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "whatsapp": "+201000000000",
      "instagram": "https://instagram.com/mystore",
      "tiktok": "https://tiktok.com/@mystore",
      "facebook": "https://facebook.com/mystore",
      "brand_name": {
        "ar": "متجري",
        "en": "My Store"
      },
      "localized_brand_name": "متجري",
      "logo": "http://localhost:3000/uploads/1234-logo.png",
      "lat": "30.04440000",
      "lng": "31.23570000",
      "address": "القاهرة، مصر",
      "map_url": "https://www.google.com/maps/search/?api=1&query=30.04440000,31.23570000",
      "createdAt": "2026-12-01T12:00:00.000Z",
      "updatedAt": "2026-12-01T12:00:00.000Z"
    }
  }
}
```

#### Response `200 OK` (عند التحديث)
نفس شكل الاستجابة أعلاه مع:
- `"message": "Settings updated successfully"`

---

## 2. User / Storefront API (بدون Authentication)

### 2.1 جلب الإعدادات للعميل (Fetch Public Settings)

- **Method & Endpoint:** `GET /api/user/settings`
- **الوصف:** نقطة نهاية عامة (لا تتطلب Token) لكي تعرض واجهة المتجر بيانات البراند، روابط السوشيال ميديا، اللوجو، والموقع الجغرافي.
- **ملاحظة:** حقل `brand_name` يُرجع مترجماً كنص مباشر حسب اللغة المطلوبة (`?lang=`) مع fallback تلقائي للغة الأولى.

#### Headers
| Header | Required | الوصف |
| :--- | :---: | :--- |
| `x-subdomain` | نعم (أو عبر الـ Host) | اسم الـ Subdomain الخاص بالمتجر |
| `lang` | لا | كود اللغة المطلوبة (مثال: `en` أو `ar`) |

#### Query Params
| Param | Type | Required | الوصف |
| :--- | :--- | :---: | :--- |
| `lang` | `string` | لا | كود اللغة المطلوبة لترجمة `brand_name` (الافتراضي `ar` ثم أول لغة متوفرة) |

#### Response `200 OK` (عند وجود إعدادات)
```json
{
  "success": true,
  "data": {
    "settings": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "whatsapp": "+201000000000",
      "instagram": "https://instagram.com/mystore",
      "tiktok": "https://tiktok.com/@mystore",
      "facebook": "https://facebook.com/mystore",
      "brand_name": "My Store",
      "logo": "http://localhost:3000/uploads/1234-logo.png",
      "lat": "30.04440000",
      "lng": "31.23570000",
      "address": "القاهرة، مصر",
      "map_url": "https://www.google.com/maps/search/?api=1&query=30.04440000,31.23570000"
    }
  }
}
```

#### Response `200 OK` (عند عدم وجود إعدادات)
```json
{
  "success": true,
  "data": {
    "settings": null
  }
}
```
