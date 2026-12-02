# Paymob Vodafone Cash (Mobile Wallet) — Frontend Integration Docs

توثيق كامل للتعديلات المطلوبة في **الفرونت إند (Dashboard + Storefront)** بعد تفعيل الدفع عبر **Vodafone Cash / Mobile Wallets** من خلال Paymob (Classic Accept API)، مع اعتماد حالة الأوردر الأولية `faild` حتى تأكيد الدفع عبر الـ Callback.

---

## ملخص التعديلات المطلوبة من الفرونت إند

1. **في لوحة تحكم التاجر (Sub-Admin Dashboard):**
   - إضافة حقل `wallet_integration_id` في فورمة إعدادات Paymob.
   - جعل حقول الكارت (`iframe_id` و `integration_id`) اختيارية في الفورمة بشرط وجود بيانات الكارت **أو** `wallet_integration_id` على الأقل.
2. **في المتجر (Storefront Checkout):**
   - إتاحة خيار دفع جديد بقيمة `payment_method: "vodafone_cash"` (أو `"paymob_wallet"`).
   - إظهار حقل اختياري لرقم محفظة العميل `wallet_phone` (يمكن تعبئته افتراضياً برقم هاتف العميل، ولو لم يُرسل سيعتمد الباك إند على رقم الهاتف تلقائياً).
   - عمل Redirect للعميل على `payment_url` الراجع من استجابة الـ Checkout.
   - مراعاة أن أي أوردر ببوابة دفع أونلاين يبدأ بحالة `"faild"` (ولا يظهر في `GET /api/user/orders` أو `GET /api/sub_admin/orders` ولا يرسل إشعار أدمن) إلا بعد تأكيد الدفع عبر الـ Callback وتحويله إلى `"approve"`.

---

## Headers المشتركة لكل الطلبات (Tenant Resolution)

| Header | Required | الوصف |
| :--- | :--- | :--- |
| `x-subdomain` | مشروط | Subdomain التاجر (أو يُستخرج تلقائياً من الـ `Host` / `x-custom-domain` / query `subdomain`) |
| `lang` | اختياري | `ar` أو `en` للغة النصوص في طلبات الـ `GET` |

---

## أولاً: لوحة تحكم التاجر (Sub-Admin Paymob Settings)

### 1. جلب إعدادات Paymob
- **Endpoint:** `GET /api/sub_admin/paymob`
- **Headers:**
  - `Authorization: Bearer <admin_token>` *(مطلوب)*
  - `x-subdomain: <subdomain>` *(أو عبر Host)*
- **Query Params:**
  - `lang` *(اختياري)*: `ar` | `en`
- **التعديل في الـ Response:**
  - أصبح كائن `paymob` يحتوي على الحقول الجديدة الخاصة بفودافون كاش:
    - `wallet_integration_id` (`string | null`)
    - `wallet_name` (`string | null` — مترجم حسب `lang`) و `wallet_names` (`{ ar, en } | null`)
    - `wallet_logo` (`string | null`)
    - `wallet_status` (`boolean`)
  - أصبح `iframe_id` و `integration_id` قد يرجعان `null` إذا كان التاجر مفعّل المحفظة فقط.

```json
{
  "status": true,
  "data": {
    "paymob": {
      "id": "uuid",
      "name": "Paymob Gateway",
      "names": { "ar": "باي موب", "en": "Paymob Gateway" },
      "logo": "https://.../uploads/paymob.png",
      "api_key": "...",
      "iframe_id": "789012",
      "integration_id": "123456",
      "wallet_integration_id": "654321",
      "wallet_name": "فودافون كاش",
      "wallet_names": { "ar": "فودافون كاش", "en": "Vodafone Cash" },
      "wallet_logo": "https://.../uploads/vodafone-cash.png",
      "wallet_status": true,
      "hmac": "...",
      "type": "test",
      "status": true,
      "callback_url": "ahmed/api/paymob_callback",
      "full_callback_url": "https://ahmed.domain.com/api/paymob_callback"
    }
  }
}
```

---

### 2. إنشاء أو تحديث إعدادات Paymob
- **Endpoint:** `POST /api/sub_admin/paymob` أو `PUT /api/sub_admin/paymob`
- **Content-Type:** `multipart/form-data` *(عند رفع صورة `logo`)* أو `application/json` *(عند التحديث بدون تغيير الصورة)*
- **Headers:**
  - `Authorization: Bearer <admin_token>` *(مطلوب)*
  - `x-subdomain: <subdomain>`
- **Body Parameters:**

| الحقل | النوع | الحالة | الوصف |
| :--- | :--- | :--- | :--- |
| `name` | `object \| string` | **مطلوب** | اسم البوابة متعدد اللغات مثل `{"ar":"باي موب","en":"Paymob"}` |
| `logo` | `File \| string` | مطلوب عند الإنشاء فقط | ملف صورة اللوجو أو رابط URL |
| `api_key` | `string` | **مطلوب** | Paymob API Key |
| `hmac` | `string` | **مطلوب** | Paymob HMAC Secret |
| `iframe_id` | `string \| number \| null` | اختياري* | Iframe ID الخاص بالدفع بالكارت |
| `integration_id` | `string \| number \| null` | اختياري* | Integration ID الخاص بالدفع بالكارت |
| `wallet_integration_id` | `string \| number \| null` | اختياري* **(جديد)** | Integration ID الخاص بالمحافظ الإلكترونية (Vodafone Cash) |
| `wallet_name` | `object \| string \| null` | اختياري **(جديد)** | اسم المحفظة متعدد اللغات مثل `{"ar":"فودافون كاش","en":"Vodafone Cash"}` |
| `wallet_logo` | `File \| string \| null` | اختياري **(جديد)** | لوجو فودافون كاش (ملف صورة في `multipart/form-data` أو رابط URL) |
| `wallet_status` | `boolean` | اختياري (افتراضي `true`) **(جديد)** | تفعيل / تعطيل الدفع عبر فودافون كاش بشكل مستقل |
| `type` | `"test" \| "live"` | اختياري (افتراضي `"test"`) | بيئة التشغيل |
| `status` | `boolean` | اختياري (افتراضي `true`) | تفعيل / تعطيل البوابة |

> **قواعد الـ Validation الجديدة على الفورمة:**
> - لو التاجر دخل `iframe_id` لازم يدخل `integration_id` معاه (والعكس).
> - لازم يدخل **بيانات الكارت (`iframe_id` + `integration_id`)** أو **`wallet_integration_id`** على الأقل (أو الاتنين مع بعض).
> - وضّح للتاجر في الواجهة أن يضع نفس رابط `full_callback_url` (`/api/paymob_callback`) داخل إعدادات الـ Mobile Wallet Integration في لوحة Paymob.

---

## ثانياً: المتجر — إتمام الطلب (Storefront Checkout)

- **Endpoint:** `POST /api/user/checkout`
- **Content-Type:** `application/json` *(أو `multipart/form-data` عند رفع `receipt` مع `payment_method_id`)*
- **Headers:**
  - `x-subdomain: <subdomain>` *(أو عبر Host)*
  - `Authorization: Bearer <customer_token>` *(للعميل المسجل)*
  - `x-unique-key: <unique_key>` *(اختياري للـ Guest كبديل عن إرساله في Query/Body)*
- **Query Params (اختيارية):**
  - `unique_key`: معرف سلة الزائر (Guest) إذا لم يُرسل في الـ Body أو الـ Header.
  - `lang`: `ar` | `en`

- **Body Parameters:**

| الحقل | النوع | الحالة | الوصف |
| :--- | :--- | :--- | :--- |
| `payment_method` | `string` | **مطلوب** | لبوابة فودافون كاش أرسل **`"vodafone_cash"`** أو **`"paymob_wallet"`** (القيم الأخرى: `"paymob"`, `"fawry"`, `"gedia"`, `"kashier"`, `"cash"`, أو اسم الطريقة اليدوية) |
| `wallet_phone` | `string \| null` | اختياري **(جديد)** | رقم محفظة العميل (مثل `"01012345678"` أو `"+201012345678"` — يتم تنسيقه تلقائياً). إذا لم يُرسل سيُستخدم رقم العميل من حسابه أو `customer_phone`. |
| `address_id` | `string (UUID)` | مطلوب للمسجل | معرف العنوان المحفوظ للعميل المسجل |
| `customer_name` | `string` | مطلوب للـ Guest | اسم العميل الزائر |
| `customer_phone` | `string` | مطلوب للـ Guest | رقم هاتف العميل الزائر |
| `address` | `object` | مطلوب للـ Guest | `{ city_id, zone_id, building_num, floor, address, street, lat, lng, additional_data? }` |
| `unique_key` | `string` | مطلوب للـ Guest* | مطلوب في Body أو Query أو `x-unique-key` header |
| `shiping` | `boolean \| string \| number` | اختياري | مثل `"boosta"` أو `true` |
| `shiping_price` | `number` | مطلوب لو `shiping` له قيمة | تكلفة الشحن (>= 0) |
| `payment_method_id` | `string (UUID)` | اختياري | للتحويلات اليدوية فقط |
| `receipt` | `File \| string` | مطلوب لو `payment_method_id` مبعوت | صورة إيصال الدفع |

- **مثال Request Body (Vodafone Cash - عميل مسجل):**

```json
{
  "payment_method": "vodafone_cash",
  "wallet_phone": "01012345678",
  "address_id": "550e8400-e29b-41d4-a716-446655440000",
  "shiping": "boosta",
  "shiping_price": 50
}
```

- **مثال Response (`201 Created`):**

```json
{
  "status": true,
  "data": {
    "message": "Order placed successfully",
    "payment_url": "https://accept.paymob.com/api/acceptance/post_pay?...",
    "boosta_delivery": null,
    "order": {
      "id": "ord-uuid",
      "order_number": 105,
      "price": 500,
      "discount": 0,
      "tax": 0,
      "final_price": 550,
      "shiping_price": 50,
      "payment_method_id": null,
      "payment_method": "vodafone_cash",
      "transaction_id": "248912345",
      "customer_name": null,
      "customer_phone": null,
      "customer_id": "cust-uuid",
      "address_id": "addr-uuid",
      "receipt": null,
      "status": "faild",
      "reject_reason": null,
      "is_guest": false,
      "shiping": "boosta",
      "shiping_status": null,
      "shipping_tracking_number": null
    }
  }
}
```

> **ملاحظات مهمة للفرونت إند بعد الـ Checkout:**
> 1. لو `payment_url` مش `null` -> اعمل Redirect للمستخدم فوراً إلى `payment_url` (`window.location.href = res.data.payment_url`) لإتمام الدفع عبر Vodafone Cash.
> 2. لأي طلب دفع أونلاين، ستكون قيمة `order.status` هي **`"faild"`** مبدئياً و`boosta_delivery` ستكون `null`.
> 3. الطلب لن يظهر في `GET /api/user/orders` أو لوحة الأدمن `GET /api/sub_admin/orders` إلا بعد تأكيد الدفع من الـ Callback وتحويله إلى **`"approve"`**.

---

## ثالثاً: تأكيد الدفع (Paymob Callback)

- **Endpoint:** `GET /api/paymob_callback` و `POST /api/paymob_callback`
- **Headers / Query:**
  - `x-subdomain` أو query `subdomain=<subdomain>` (أو Host).
  - باقي الـ Query Params / Body ترسلها Paymob تلقائياً مع `hmac`.
- **آلية العمل:**
  - نفس الـ Endpoint يعالج كلاً من الدفع بالكارت والمحفظة الإلكترونية (Vodafone Cash) بنفس التحقق الأمني `HMAC-SHA512`.
  - عند نجاح الدفع (`success=true`, `pending=false`, `error_occured=false`):
    - تتغير حالة الأوردر من `"faild"` إلى **`"approve"`**.
    - يتم إنشاء شحنة Bosta تلقائياً (إن وُجدت)، وتسجيل الطلب، وإرسال إشعار وSocket event (`new_order` / `new_notification`) للأدمن.
- **Response (`200 OK`):**

```json
{
  "status": true,
  "data": {
    "gateway": "paymob",
    "payment_channel": "wallet",
    "subdomain": "ahmed",
    "received": true,
    "verified": true,
    "order_id": "ord-uuid",
    "transaction_id": "248912345",
    "status": "approve",
    "already_processed": false,
    "data": {}
  }
}
```

> **تنبيه للفرونت إند في صفحة العودة من الدفع (Redirect Page):**
> - لو Paymob بترجع المستخدم على صفحة في الفرونت إند (Transaction Response URL) بدل الباك إند مباشرة، على الفرونت قراءة الـ query parameters القادمة من Paymob وإرسالها كما هي إلى:
>   `GET /api/paymob_callback?<all_paymob_query_params>&subdomain=<subdomain>`
> - وبناءً على `data.status === "approve"` يظهر للعميل شاشة "تم تأكيد الدفع بنجاح" ويُعرض الطلب في قائمة طلباته، أو "فشل الدفع" لو `data.status === "faild"`.
