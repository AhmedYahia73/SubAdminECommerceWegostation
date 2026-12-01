# User Settings API Documentation (Public)

توثيق **Settings API** الخاص بواجهة المتجر العامة (`user`) لجلب إعدادات المتجر **بدون Authentication**.

---

## نظرة عامة (Overview)

- نقطة نهاية عامة لا تتطلب إرسال `Authorization` Token.
- تعتمد فقط على تحديد الـ Tenant عبر `x-subdomain` أو الـ Host.
- حقل `brand_name` يُرجع مترجماً كنص مباشر حسب اللغة المطلوبة (`?lang=` أو Header `lang`) مع fallback تلقائي للغة الأولى.
- عند وجود `lat` و `lng` يتم إرجاع حقل `map_url` تلقائياً:
  `https://www.google.com/maps/search/?api=1&query={lat},{lng}`

---

## جلب الإعدادات للعميل (Fetch Public Settings)

- **Method & Endpoint:** `GET /api/user/settings`
- **Auth:** لا يتطلب Token (Public).

### Headers
| Header | Required | الوصف |
| :--- | :---: | :--- |
| `x-subdomain` | نعم (أو عبر الـ Host) | اسم الـ Subdomain الخاص بالمتجر (مثال: `ahmed`) |
| `lang` | لا | كود اللغة المطلوبة (مثال: `en` أو `ar`) |

### Query Params
| Param | Type | Required | الوصف |
| :--- | :--- | :---: | :--- |
| `lang` | `string` | لا | كود اللغة المطلوبة لترجمة `brand_name` (الافتراضي `ar` ثم أول لغة متوفرة) |

### Body
لا يوجد Body (طلب `GET`).

### Response `200 OK` (عند وجود إعدادات)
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

### Response `200 OK` (عند عدم وجود إعدادات)
```json
{
  "success": true,
  "data": {
    "settings": null
  }
}
```

### الحقول المرجعة (Response Fields)
| الحقل | النوع | Nullable | الوصف |
| :--- | :--- | :---: | :--- |
| `id` | `UUID` | لا | المعرف الفريد للسجل |
| `whatsapp` | `string` | نعم | رقم أو رابط واتساب |
| `instagram` | `string` | نعم | رابط أو حساب إنستغرام |
| `tiktok` | `string` | نعم | رابط أو حساب تيك توك |
| `facebook` | `string` | نعم | رابط صفحة فيسبوك |
| `brand_name` | `string` | نعم | اسم البراند مترجم حسب اللغة المطلوبة |
| `logo` | `string` | نعم | رابط صورة الشعار |
| `lat` | `string` | نعم | خط العرض |
| `lng` | `string` | نعم | خط الطول |
| `address` | `string` | نعم | العنوان النصي للمتجر |
| `map_url` | `string` | نعم | رابط خرائط جوجل (يُحسب تلقائياً عند توفر `lat` و `lng`) |
