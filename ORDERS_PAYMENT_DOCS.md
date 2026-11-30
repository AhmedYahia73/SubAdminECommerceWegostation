# توثيق تحديثات الطلبات وبوابات الدفع (Orders & Payment Gateways APIs)

> توثيق شامل للتعديلات التي تمت على نظام الطلبات (`orders`) وبوابات الدفع الإلكتروني (`Paymob`، `Fawry`، `Geidea`، `Kashier`) وواجهات إدارة الطلبات (`sub_admin/orders`).

---

## 1. شرح التعديل (Changelog & Architecture Summary)

### أ. تعديلات قاعدة البيانات (Tenant `orders` Schema)
تمت إضافة الأعمدة التالية إلى جدول `orders` في [orders.ts](src/models/tenant/orders.ts) وتحديث `TENANT_TABLE_DEFINITIONS` في [tenantSchemaService.ts](src/services/tenantSchemaService.ts) (والمشروع المركزي `ECommerce`):

| العمود | النوع في MySQL | الوصف |
|---|---|---|
| `order_number` | `INT NOT NULL AUTO_INCREMENT UNIQUE` | رقم طلب رقمي يبدأ من `1` ويزيد تلقائياً مع كل طلب جديد لكل متجر (Tenant). |
| `transaction_id` | `VARCHAR(255) NULL` | معرّف المعاملة/الجلسة العائد من بوابة الدفع للربط مع الـ Callback. |
| `reject_reason` | `TEXT NULL` | سبب الرفض أو الإلغاء، يكون إلزامياً عند تغيير حالة الطلب إلى `canceled` أو `reject`. |

> **تشغيل الهجرة (Migration):** يجب تشغيل `npm run db:migrate:tenants` ليتم إضافة الأعمدة تلقائياً لكل المتاجر المسجلة دون فقدان البيانات الحالية.

### ب. ربط الدفع الإلكتروني في الـ Checkout ([checkout.ts](src/controllers/user/checkout.ts) و [paymentGatewayService.ts](src/services/paymentGatewayService.ts))
- عند إرسال `payment_method` بأحد القيم: `paymob` أو `fawry` أو `gedia` (أو `geidea`) أو `kashier`:
  1. يتم التأكد أن إجمالي الطلب `final_price > 0` وأن البوابة مُفعّلة ومُهيّأة من جدولها الخاص داخل قاعدة بيانات الـ Tenant.
  2. يتم استدعاء بوابة الدفع باستخدام مفاتيح الـ Tenant المخزنة في الموديل الخاص بها (`paymob.ts` / `fawry.ts` / `gedia.ts` / `kashier.ts`).
  3. يتم حفظ `transaction_id` داخل جدول `orders` وإرجاع `payment_url` في استجابة الـ Checkout مع إبقاء حالة الطلب المبدئية `pending`.
- عند استخدام `cash` أو `payment_method_id` (دفع يدوي بإيصال)، يستمر إنشاء الطلب بحالة `pending` و`transaction_id: null` و`payment_url: null`.

### ج. تحديث الـ Callbacks ([paymentCallbacks.ts](src/controllers/callbacks/paymentCallbacks.ts))
- جميع نقاط الاستدعاء (`/api/paymob_callback`, `/api/fawry_callback`, `/api/gedia_callback`, `/api/kashier_callback`) تتحقق من التوقيع الرقمي (HMAC/SHA-256/SHA-512) باستخدام مفاتيح الـ Tenant من الموديل الخاص بالبوابة.
- يتم البحث عن الطلب عبر `orders.transaction_id` (مع Fallback على `orders.id` عند توفر مرجع الطلب).
- إذا تأكد نجاح الدفع: تتغير حالة الطلب في `orders.status` إلى `approve` (بشكل Idempotent لا يتأثر بتكرار الـ Webhook).
- إذا فشل الدفع أو أُلغي: تتغير حالة الطلب إلى `faild` (ما لم يكن معتمداً مسبقاً كـ `approve`).

### د. تحديثات إدارة الطلبات للأدمن ([orders.ts](src/controllers/sub_admin/orders.ts))
1. **سبب الرفض/الإلغاء (`reject_reason`)** في `PATCH /api/sub_admin/orders/:id/status`: إلزامي عند اختيار `canceled` أو `reject`، ويتم تصفيره (`null`) عند التحويل إلى أي حالة أخرى.
2. **البحث والفلترة المتقدمة** في `GET /api/sub_admin/orders`:
   - استبعاد الطلبات ذات الحالة `faild` تلقائياً من جميع عمليات الجلب (`GET /`, `GET /:id`, `GET /counts`, ومسارات الحالات) لأنها مخصصة للتحول إلى `approve` عبر الـ Callback بعد نجاح الدفع.
   - فلترة بالتاريخ والوقت (`date_from`, `date_to`).
   - البحث النصي (`search`) على `customer_name`, `customer_phone`, `order_number`.
   - فلترة حسب العميل (`customer_id`)، طريقة الدفع (`payment_method`)، أو معرّف طريقة الدفع (`payment_method_id`).
3. **قوائم الفلترة بدون Pagination**: إضافة `GET /api/sub_admin/orders/lists` لإرجاع `payment_methods` (`id`, `name` مترجم حسب `?lang=`) و`customers` (`id`, `name`, `phone`).
4. **5 مسارات مخصصة لكل حالة + مسار إحصائيات الحالات**:
   - `GET /api/sub_admin/orders/pending`
   - `GET /api/sub_admin/orders/approve`
   - `GET /api/sub_admin/orders/reject`
   - `GET /api/sub_admin/orders/canceled`
   - `GET /api/sub_admin/orders/returned`
   - `GET /api/sub_admin/orders/counts` (عدد كل حالة من الحالات الخمس فقط دون `faild`).

---

## 2. Headers المشتركة

| Header | إلزامي؟ | الوصف | مثال |
|---|---|---|---|
| `x-subdomain` | نعم (أو عبر الدومين أو `?subdomain=`) | معرّف المتجر (Tenant) | `x-subdomain: api-ahmed` |
| `Authorization` | نعم على مسارات `sub_admin`، واختياري على `user/checkout` | توكن JWT الخاص بالأدمن أو العميل | `Authorization: Bearer <token>` |
| `Content-Type` | نعم للطلبات ذات Body | `application/json` أو `multipart/form-data` (عند رفع `receipt`) | `application/json` |

---

## 3. توثيق APIs

### 3.1 إتمام الطلب والدفع (Checkout)
- **Endpoint**: `POST /api/user/checkout`
- **Auth**: اختياري (`optionalAuth` — يدعم العميل المسجل والضيف `Guest`).

#### Query Params
| Param | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `unique_key` | `string` | مطلوب للضيف إذا لم يُرسل في الـ Body أو الهيدر `x-unique-key` | معرّف السلة للضيف |
| `lang` | `string` | اختياري | اللغة المفضلة |

#### Request Body
| Field | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `payment_method` | `string` | **نعم** | `"cash"` أو `"paymob"` أو `"fawry"` أو `"gedia"` أو `"kashier"` أو اسم طريقة يدوية |
| `payment_method_id` | `UUID \| null` | اختياري | معرّف طريقة دفع من `payment_method` (يتطلب إرفاق ملف `receipt` عبر `multipart/form-data`) |
| `shiping` | `boolean \| string \| number \| null` | اختياري | تفعيل الشحن |
| `shiping_price` | `number \| null` | مطلوب إذا كان `shiping` مفعّلاً | قيمة الشحن |
| `address_id` | `UUID \| null` | مطلوب للعميل المسجل | معرّف عنوان العميل |
| `customer_name` | `string` | مطلوب للضيف | اسم العميل |
| `customer_phone` | `string` | مطلوب للضيف | هاتف العميل |
| `address` | `object` | مطلوب للضيف | `{ city_id, zone_id, building_num, floor, address, street, lat, lng, additional_data? }` |
| `unique_key` | `string` | مطلوب للضيف | معرّف السلة |

#### مثال Body (Guest Checkout عبر Paymob)
```json
{
  "unique_key": "cart-guest-123",
  "payment_method": "paymob",
  "shiping": true,
  "shiping_price": 50,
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
    "payment_url": "https://accept.paymob.com/api/acceptance/iframes/12345?payment_token=...",
    "order": {
      "id": "f261b634-0a2c-4973-901c-0df86fdbadcf",
      "order_number": 1,
      "price": 500,
      "discount": 0,
      "tax": 0,
      "final_price": 550,
      "shiping_price": 50,
      "payment_method_id": null,
      "payment_method": "paymob",
      "transaction_id": "777666",
      "customer_name": "Ahmed Ali",
      "customer_phone": "01012345678",
      "customer_id": null,
      "address_id": "34487327-1c0a-4856-870f-df3d18a2e508",
      "receipt": null,
      "status": "pending",
      "reject_reason": null,
      "is_guest": true,
      "shiping": "true"
    }
  }
}
```

---

### 3.2 بوابات الدفع — Callbacks
- **Endpoints** (`POST` للـ Webhook و`GET` للـ Redirect):
  - `POST|GET /api/paymob_callback`
  - `POST|GET /api/fawry_callback`
  - `POST|GET /api/gedia_callback`
  - `POST|GET /api/kashier_callback`
- **Tenant Resolution**: عبر `x-subdomain` أو `?subdomain=<tenant>` أو Subdomain في الـ Hostname.

#### آلية التحقق وتحديث الحالة لكل بوابة
| البوابة | مصدر المفاتيح (Model) | التوقيع المُتحقق منه | ربط الطلب (`orders.transaction_id`) | شرط التحول إلى `approve` |
|---|---|---|---|---|
| **Paymob** | `paymob.ts` (`hmac`) | `HMAC-SHA512` على حقول المعاملة | `obj.id` أو `obj.order.id` (أو `order.merchant_order_id`) | `success=true` و`pending=false` و`error_occured=false` و`is_refunded=false` و`is_voided=false` |
| **Fawry** | `fawry.ts` (`merchant_secret_key`) | `SHA-256` على `fawryRefNumber + merchantRefNumber + paymentAmount + orderAmount + orderStatus + paymentMethod + [additionalAmount] + merchant_secret_key` | `fawryRefNumber` / `referenceNumber` / `merchantRefNumber` | `orderStatus == "PAID"` |
| **Geidea** | `gedia.ts` (`public_key`, `api_password`) | `HMAC-SHA256 (Base64)` على `publicKey + amount + currency + orderId + status + merchantReferenceId + timeStamp` | `sessionId` / `orderId` / `merchantReferenceId` | `status == "Success"` أو `detailedStatus == "Paid"` أو `responseCode == "000"` |
| **Kashier** | `kashier.ts` (`secret_key` / `api_key`) | `HMAC-SHA256` على `Query String` المرتب أبجدياً (باستثناء `signature`, `mode`, `subdomain`) | `merchantOrderId` / `orderId` / `transactionId` / `orderReference` | `paymentStatus` أو `status` = `SUCCESS` / `PAID` / `CAPTURED` |

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "gateway": "paymob",
    "subdomain": "api-ahmed",
    "received": true,
    "verified": true,
    "order_id": "f261b634-0a2c-4973-901c-0df86fdbadcf",
    "transaction_id": "777666",
    "status": "approve",
    "already_processed": false,
    "data": {}
  }
}
```

#### أخطاء الـ Callback
- `400 Bad Request`: البوابة غير مُهيأة في إعدادات المتجر.
- `401 Unauthorized`: التوقيع مفقود أو غير صالح.
- `404 Not Found`: لم يتم العثور على طلب مطابق لـ `transaction_id` / `order_id`.

---

### 3.3 جلب جميع الطلبات للأدمن (مع البحث والفلترة)
- **Endpoint**: `GET /api/sub_admin/orders`
- **Headers**: `x-subdomain`, `Authorization: Bearer <admin_token>`

#### Query Params
| Param | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `lang` | `string` | **نعم** | كود اللغة (مثل `ar` أو `en`) |
| `page` | `number` | اختياري | رقم الصفحة (الافتراضي `1`) |
| `limit` | `number` | اختياري | عدد العناصر بالصفحة (الافتراضي `10`) |
| `status` | `enum` | اختياري | `pending \| approve \| reject \| canceled \| returned` (حالة `faild` مستبعدة دائماً من العرض) |
| `date_from` | `string (ISO date/datetime)` | اختياري | بداية النطاق الزمني على `created_at` (مثال: `2026-11-01` أو `2026-11-01T00:00:00Z`) |
| `date_to` | `string (ISO date/datetime)` | اختياري | نهاية النطاق الزمني على `created_at` (مثال: `2026-11-30` — يمتد حتى `23:59:59.999` عند إرسال التاريخ فقط) |
| `search` | `string` | اختياري | بحث جزئي في `customer_name` (للضيف والمسجل) و`customer_phone` (للضيف والمسجل) و`order_number` |
| `customer_id` | `UUID` | اختياري | فلترة بطلبات عميل محدد |
| `payment_method` | `string` | اختياري | فلترة بنوع طريقة الدفع (مثل `cash`, `paymob`, `fawry`, `gedia`, `kashier`) |
| `payment_method_id` | `UUID` | اختياري | فلترة بمعرّف طريقة الدفع من جدول `payment_method` |

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "orders": [
      {
        "id": "f261b634-0a2c-4973-901c-0df86fdbadcf",
        "order_number": 1,
        "price": 500,
        "discount": 0,
        "tax": 0,
        "final_price": 550,
        "shiping_price": 50,
        "payment_method": "paymob",
        "transaction_id": "777666",
        "payment_method_details": null,
        "receipt": null,
        "customer_id": null,
        "customer_name": "Ahmed Ali",
        "customer_phone": "01012345678",
        "status": "approve",
        "reject_reason": null,
        "is_guest": true,
        "shiping": "true",
        "createdAt": "2026-11-30T14:00:00.000Z",
        "updatedAt": "2026-11-30T14:05:00.000Z"
      }
    ],
    "pagination": {
      "total": 1,
      "page": 1,
      "limit": 10,
      "totalPages": 1
    }
  }
}
```

---

### 3.4 جلب الطلبات حسب الحالة (5 APIs مخصصة)
نفس آلية العرض والترقيم (`pagination`) والفلاتر (`date_from`, `date_to`, `search`, `customer_id`, `payment_method`, `payment_method_id`, `lang`) الخاصة بـ `GET /api/sub_admin/orders` ولكن بشرط ثابت لكل حالة:

- `GET /api/sub_admin/orders/pending` (حالة `pending`)
- `GET /api/sub_admin/orders/approve` (حالة `approve`)
- `GET /api/sub_admin/orders/reject` (حالة `reject`)
- `GET /api/sub_admin/orders/canceled` (حالة `canceled`)
- `GET /api/sub_admin/orders/returned` (حالة `returned`)

- **Headers**: `x-subdomain`, `Authorization: Bearer <admin_token>`
- **Query Params**: `lang` (**مطلوب**), `page`, `limit`, `date_from`, `date_to`, `search`, `customer_id`, `payment_method`, `payment_method_id`
- **Response (`200 OK`)**: نفس بنية `GET /api/sub_admin/orders`.

---

### 3.5 إحصائيات عدد الطلبات لكل حالة (Counts)
- **Endpoint**: `GET /api/sub_admin/orders/counts`
- **Headers**: `x-subdomain`, `Authorization: Bearer <admin_token>`
- **الوصف**: يعرض عدد الطلبات لكل حالة من الحالات الخمس فقط (`pending`, `approve`, `reject`, `canceled`, `returned`) مع استبعاد `faild`.

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "counts": {
      "pending": 4,
      "approve": 12,
      "reject": 1,
      "canceled": 2,
      "returned": 0
    }
  }
}
```

---

### 3.6 قوائم الفلترة للطلبات بدون Pagination (Lists)
- **Endpoint**: `GET /api/sub_admin/orders/lists`
- **Headers**: `x-subdomain`, `Authorization: Bearer <admin_token>`

#### Query Params
| Param | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `lang` | `string` | اختياري | كود اللغة لترجمة أسماء طرق الدفع (`ar` افتراضياً) |

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "payment_methods": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "name": "كاش"
      }
    ],
    "customers": [
      {
        "id": "660e8400-e29b-41d4-a716-446655440001",
        "name": "Mona",
        "phone": "01099887766"
      }
    ]
  }
}
```

---

### 3.5 جلب تفاصيل طلب محدد
- **Endpoint**: `GET /api/sub_admin/orders/:id`
- **Headers**: `x-subdomain`, `Authorization: Bearer <admin_token>`
- **Path Params**: `id` (`UUID` — **مطلوب**)
- **Query Params**: `lang` (`string` — **مطلوب**)

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "order": {
      "id": "f261b634-0a2c-4973-901c-0df86fdbadcf",
      "order_number": 1,
      "price": 500,
      "discount": 0,
      "tax": 0,
      "final_price": 550,
      "shiping_price": 50,
      "payment_method": "paymob",
      "transaction_id": "777666",
      "payment_method_details": null,
      "receipt": null,
      "customer_id": null,
      "customer_name": "Ahmed Ali",
      "customer_phone": "01012345678",
      "address": {
        "city": { "id": "uuid", "name": "Cairo" },
        "zone": { "id": "uuid", "name": "Nasr City" },
        "building_num": "10",
        "floor": "3",
        "address": "10 Abbas El Akkad St",
        "street": "Abbas El Akkad",
        "lat": "30.0561",
        "lng": "31.3301",
        "additional_data": null,
        "map_url": "https://www.google.com/maps/search/?api=1&query=30.0561,31.3301"
      },
      "status": "reject",
      "reject_reason": "العميل لم يؤكد الطلب هاتفياً",
      "is_guest": true,
      "shiping": "true",
      "createdAt": "2026-11-30T14:00:00.000Z",
      "updatedAt": "2026-11-30T14:10:00.000Z",
      "products": []
    }
  }
}
```

---

### 3.6 تغيير حالة الطلب (Update Order Status)
- **Endpoint**: `PATCH /api/sub_admin/orders/:id/status`
- **Headers**: `x-subdomain`, `Authorization: Bearer <admin_token>`, `Content-Type: application/json`

#### Path Params
| Param | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `id` | `UUID` | **نعم** | معرّف الطلب |

#### Request Body
| Field | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `status` | `enum` | **نعم** | `"pending" \| "approve" \| "reject" \| "faild" \| "canceled" \| "returned"` |
| `reject_reason` | `string \| null` | **مطلوب عند `canceled` أو `reject`** | سبب الرفض أو الإلغاء (يجب ألا يكون فارغاً) |

#### مثال Body
```json
{
  "status": "canceled",
  "reject_reason": "تم إلغاء الطلب بناءً على طلب العميل"
}
```

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Order status updated successfully",
    "status": "canceled",
    "reject_reason": "تم إلغاء الطلب بناءً على طلب العميل"
  }
}
```

#### خطأ التحقق (`400 Bad Request`) عند عدم إرسال `reject_reason` مع `canceled` أو `reject`
```json
{
  "success": false,
  "error": {
    "code": 400,
    "message": "Validation failed",
    "details": [
      {
        "field": "body.reject_reason",
        "message": "reject_reason is required when status is canceled or reject"
      }
    ]
  }
}
```
