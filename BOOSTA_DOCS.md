# توثيق تكامل الشحن مع بوسطة (Bosta / Boosta Shipping Integration)

> ملف توثيق منفصل خاص بإعدادات بوسطة (`boosta`) والربط التلقائي مع شحن الطلبات عند الـ Checkout.

---

## 1. شرح التعديل والشرح التفصيلي (Changes & Flow)

### أ. تعديلات قاعدة البيانات
1. **جدول `boosta`** ([boosta.ts](src/models/tenant/boosta.ts)) — مضاف أيضاً في `TENANT_TABLE_DEFINITIONS` داخل [tenantSchemaService.ts](src/services/tenantSchemaService.ts) ومشروع `ECommerce`:
   | العمود | النوع | الوصف |
   |---|---|---|
   | `id` | `CHAR(36) PK` | معرّف السجل |
   | `api_key` | `TEXT NOT NULL` | مفتاح الربط من لوحة تحكم بوسطة (يُرسل في هيدر `Authorization`) |
   | `business_location_id` | `VARCHAR(255) NULL` | معرّف موقع الاستلام الافتراضي (Pickup Location ID) في بوسطة (اختياري) |
   | `webhook_secret` | `TEXT NULL` | مفتاح التحقق من الـ Webhook الخاص ببوسطة (اختياري) |
   | `environment` | `ENUM('Staging', 'Live')` | بيئة التشغيل (`Staging`: `https://stg-app.bosta.co`، `Live`: `https://app.bosta.co` — الافتراضي `Live`) |
   | `status` | `BOOLEAN` | تفعيل/تعطيل التكامل (الافتراضي `true`) |
   | `created_at`, `updated_at` | `TIMESTAMP` | تواريخ الإنشاء والتحديث |

2. **عمود `shipping_tracking_number` في جدول `orders`** ([orders.ts](src/models/tenant/orders.ts)):
   - `VARCHAR(255) NULL` لتخزين رقم التتبع (`trackingNumber`) العائد من بوسطة عند إنشاء الشحنة.

> **تشغيل الهجرة (Migration):** يجب تشغيل `npm run db:migrate:tenants` لإنشاء جدول `boosta` وإضافة `shipping_tracking_number` لكل المتاجر الحالية.

### ب. آلية العمل في لوحة التحكم والـ Checkout
- **لوحة التحكم (`sub_admin/boosta`)**:
  - `GET /api/sub_admin/boosta`: يجلب أول سجل في جدول `boosta` (أو يرجع `boosta: null` إذا لم يُضف بعد).
  - `POST /api/sub_admin/boosta` أو `PUT /api/sub_admin/boosta`: إذا وجد سجل يقوم بتحديثه، وإذا لم يوجد ينشئ سجلاً جديداً.
- **الـ Checkout (`POST /api/user/checkout`)** ([checkout.ts](src/controllers/user/checkout.ts) و[boostaService.ts](src/services/boostaService.ts)):
  - عندما يكون حقل `shiping` يساوي `"boosta"` (أو `"bosta"`):
    1. يتم جلب إعدادات `boosta` من قاعدة بيانات الـ Tenant والتأكد من أن `status = true` و`api_key` موجود.
    2. يتم إرسال طلب `POST /api/v2/deliveries?apiVersion=1` إلى بوسطة ببيانات العميل (`receiver`)، وعنوان التوصيل (`dropOffAddress` من المدينة والمنطقة والعنوان)، وعدد القطع (`itemsCount`)، وقيمة التحصيل (`cod` = إجمالي الطلب إذا كان `payment_method == "cash"` وإلا `0`).
    3. يتم حفظ `shipping_tracking_number` في الطلب وإرجاع `boosta_delivery: { delivery_id, tracking_number }` في استجابة الـ Checkout.

---

## 2. Headers المشتركة

| Header | إلزامي؟ | الوصف | مثال |
|---|---|---|---|
| `x-subdomain` | نعم (أو عبر الدومين أو `?subdomain=`) | معرّف المتجر (Tenant) | `x-subdomain: api-ahmed` |
| `Authorization` | نعم على مسارات `sub_admin/boosta`، واختياري على `user/checkout` | توكن JWT للأدمن (أو للعميل في Checkout) | `Authorization: Bearer <token>` |
| `Content-Type` | نعم لطلبات `POST` / `PUT` | نوع البيانات المرسلة | `application/json` |

---

## 3. توثيق APIs

### 3.1 جلب إعدادات Boosta (Fetch First)
- **Endpoint**: `GET /api/sub_admin/boosta`
- **Headers**: `x-subdomain`, `Authorization: Bearer <admin_token>`
- **Query / Path Params**: لا يوجد.

#### Response (`200 OK`) — في حال وجود إعدادات
```json
{
  "success": true,
  "data": {
    "boosta": {
      "id": "uuid",
      "api_key": "bosta_api_key_here",
      "business_location_id": "loc_12345",
      "webhook_secret": "wh_secret_123",
      "environment": "Live",
      "status": true,
      "createdAt": "2026-11-30T14:30:00.000Z",
      "updatedAt": "2026-11-30T14:30:00.000Z"
    }
  }
}
```

#### Response (`200 OK`) — في حال عدم التهيئة مسبقاً
```json
{
  "success": true,
  "data": {
    "boosta": null
  }
}
```

---

### 3.2 إنشاء أو تحديث إعدادات Boosta (Upsert)
- **Endpoints**:
  - `POST /api/sub_admin/boosta`
  - `PUT /api/sub_admin/boosta`
- **Headers**: `x-subdomain`, `Authorization: Bearer <admin_token>`, `Content-Type: application/json`

#### Request Body
| Field | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `api_key` | `string` | **نعم** | مفتاح API الخاص بحساب بوسطة |
| `business_location_id` | `string \| null` | اختياري | معرّف موقع الاستلام في بوسطة (`pickupLocationId`) |
| `webhook_secret` | `string \| null` | اختياري | مفتاح التحقق من الـ Webhook |
| `environment` | `"Staging" \| "Live"` | اختياري | بيئة بوسطة (الافتراضي `"Live"`) |
| `status` | `boolean \| "true" \| "false" \| "1" \| "0"` | اختياري | حالة التفعيل (الافتراضي `true`) |

#### مثال Body
```json
{
  "api_key": "your_bosta_api_key",
  "business_location_id": "loc_12345",
  "webhook_secret": "wh_secret_123",
  "environment": "Staging",
  "status": true
}
```

#### Response (`201 Created` عند الإنشاء لأول مرة / `200 OK` عند التحديث)
```json
{
  "success": true,
  "data": {
    "message": "Boosta settings created successfully",
    "boosta": {
      "id": "uuid",
      "api_key": "your_bosta_api_key",
      "business_location_id": "loc_12345",
      "webhook_secret": "wh_secret_123",
      "environment": "Staging",
      "status": true,
      "createdAt": "2026-11-30T14:35:00.000Z",
      "updatedAt": "2026-11-30T14:35:00.000Z"
    }
  }
}
```

---

### 3.3 الشحن عبر Boosta أثناء الـ Checkout
- **Endpoint**: `POST /api/user/checkout`
- **Headers**: `x-subdomain`, `Content-Type: application/json` (مع `Authorization` إذا كان عميلاً مسجلاً)
- **Query Params**: `unique_key` (للضيف)، `lang` (اختياري)

#### Request Body (مثال Guest Checkout مع `shiping: "boosta"`)
```json
{
  "unique_key": "cart-guest-123",
  "payment_method": "cash",
  "shiping": "boosta",
  "shiping_price": 60,
  "customer_name": "Ahmed Ali",
  "customer_phone": "01012345678",
  "address": {
    "city_id": "70000000-0000-0000-0000-000000000001",
    "zone_id": "71000000-0000-0000-0000-000000000001",
    "building_num": "10",
    "floor": "3",
    "address": "10 Abbas El Akkad St",
    "street": "Abbas El Akkad",
    "lat": 30.0561,
    "lng": 31.3301
  }
}
```

#### Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "message": "Order placed successfully",
    "payment_url": null,
    "boosta_delivery": {
      "delivery_id": "bosta_delivery_id",
      "tracking_number": "12345678"
    },
    "order": {
      "id": "uuid",
      "order_number": 1,
      "price": 500,
      "discount": 0,
      "tax": 0,
      "final_price": 560,
      "shiping_price": 60,
      "payment_method_id": null,
      "payment_method": "cash",
      "transaction_id": null,
      "customer_name": "Ahmed Ali",
      "customer_phone": "01012345678",
      "customer_id": null,
      "address_id": "uuid",
      "receipt": null,
      "status": "pending",
      "reject_reason": null,
      "is_guest": true,
      "shiping": "boosta",
      "shipping_tracking_number": "12345678"
    }
  }
}
```

#### الأخطاء المحتملة عند الشحن عبر Boosta
- `404 Not Found`: لم يتم تهيئة إعدادات `boosta` للمتجر.
- `400 Bad Request`: تكامل `boosta` معطّل (`status = false`) أو فشل إنشاء الشحنة من Bosta API.
