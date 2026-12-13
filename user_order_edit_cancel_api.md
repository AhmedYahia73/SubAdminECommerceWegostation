# User Order Edit & Cancel API Documentation

توثيق الـ API الخاص بتعديل أو إلغاء الطلبات للعميل المسجل (`customerAuth`) طالما حالة الطلب **`pending`**، مع الحفاظ الكامل على نظام الحساب والمخزون وإرسال إشعار فوري للأدمن (Real-time).

---

## 1. Endpoint

```http
PUT /api/user/orders/:id
```

---

## 2. Headers

| Header | Required | Type | Description |
| --- | --- | --- | --- |
| `Authorization` | **Yes** | `string` | `Bearer <customer_jwt_token>` (توكن العميل المسجل) |
| `x-subdomain` | **Yes*** | `string` | اسم الـ Subdomain الخاص بالمتجر (أو يُستخرج تلقائياً من الـ Hostname) |
| `Content-Type` | **Yes** | `string` | `application/json` أو `multipart/form-data` (عند رفع صورة إيصال `receipt`) |
| `Accept-Language` | No | `string` | كود اللغة (مثل `ar` أو `en`) في حال عدم تمرير `?lang=` |

---

## 3. Parameters

### Path Params

| Param | Required | Type | Description |
| --- | --- | --- | --- |
| `id` | **Yes** | `string` | رقم الطلب (`order_number`) أو المعرف الفريد (`UUID`) الخاص بالطلب |

### Query Params

| Param | Required | Type | Description |
| --- | --- | --- | --- |
| `lang` | No | `string` | لغة عرض أسماء المنتجات والخصائص والعناوين (مثال: `ar` أو `en`) |

---

## 4. Request Body

يمكن استخدام نفس الـ Endpoint لـ **تعديل الطلب** أو **إلغاء الطلب** (لا يجوز إرسال حقول التعديل مع `status: "canceled"` في نفس الطلب).

### الحالة الأولى: تعديل الطلب (`Edit Pending Order`)

جميع الحقول اختيارية، ولكن يجب إرسال حقل واحد على الأقل للتعديل:

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `items` | `Array<OrderItemInput>` | No | قائمة المنتجات/الباقات الجديدة (تستبدل عناصر الطلب الحالية بالكامل، ويجب أن تحتوي على عنصر واحد على الأقل عند إرسالها) |
| `items[].product_id` | `string (UUID)` | Conditional | معرف المنتج (مطلوب إذا لم يُرسل `bundle_id`) |
| `items[].bundle_id` | `string (UUID)` | Conditional | معرف الباقة (مطلوب إذا لم يُرسل `product_id`) |
| `items[].value_ids` | `Array<string (UUID)>` | No | مصفوفة قيم الـ Variant (للمنتجات ذات الخصائص)، الافتراضي `[]` |
| `items[].quantity` | `number (integer >= 1)` | **Yes** (inside item) | الكمية المطلوبة |
| `address_id` | `string (UUID)` | No | معرف عنوان جديد تابع لنفس العميل |
| `shiping` | `boolean \| string \| number \| null` | No | تفعيل/تغيير شركة الشحن أو إلغاؤها (`null` / `false` / `0`) |
| `shiping_price` | `number (>= 0) \| null` | No | سعر الشحن (مطلوب عند تفعيل `shiping`) |
| `payment_method` | `string` | No | اسم طريقة الدفع (مثل `"cash"`). لا يُسمح بالتحويل إلى بوابة دفع إلكترونية أثناء التعديل |
| `payment_method_id` | `string (UUID) \| null` | No | معرف طريقة الدفع اليدوية (أو `null` لإزالتها) |
| `receipt` | `File \| string \| null` | No | صورة إيصال الدفع (ملف عبر `multipart/form-data` أو رابط URL). مطلوب عند وجود `payment_method_id` |

#### مثال `application/json` (تعديل العناصر والعنوان والشحن):

```json
{
  "address_id": "550e8400-e29b-41d4-a716-446655440000",
  "shiping": "bosta",
  "shiping_price": 50,
  "items": [
    {
      "product_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "value_ids": ["11111111-2222-3333-4444-555555555555"],
      "quantity": 2
    },
    {
      "bundle_id": "b1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "quantity": 1
    }
  ]
}
```

#### مثال `multipart/form-data` (رفع إيصال جديد مع تعديل):

- `payment_method`: `"manual"`
- `payment_method_id`: `"99999999-8888-7777-6666-555555555555"`
- `receipt`: `(binary image file)`
- `items`: `'[{"product_id":"...","value_ids":[],"quantity":3}]'` (يتم تحليل الـ JSON تلقائياً)

---

### الحالة الثانية: إلغاء الطلب (`Cancel Pending Order`)

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `status` | `"canceled"` | **Yes** | القيمة الوحيدة المسموح بها هي `"canceled"` |
| `reject_reason` | `string \| null` | No | سبب الإلغاء (اختياري) |

#### مثال `application/json` (إلغاء الطلب):

```json
{
  "status": "canceled",
  "reject_reason": "تغيير العنوان أو الرغبة في طلب آخر"
}
```

---

## 5. Responses

### Success Response (`200 OK`)

يعيد نفس شكل كائن الطلب المعتمد في `GET /api/user/orders/:id`:

```json
{
  "success": true,
  "data": {
    "message": "Order updated successfully",
    "order": {
      "id": "c7b8a9d0-1234-4567-890a-bcdef1234567",
      "order_number": "10042",
      "price": 500,
      "discount": 50,
      "tax": 70,
      "final_price": 570,
      "shiping_price": 50,
      "payment_method": "cash",
      "transaction_id": null,
      "payment_method_details": null,
      "receipt": null,
      "customer_id": "d1e2f3a4-5678-4901-bcde-f12345678901",
      "customer_name": "Ahmed Ali",
      "customer_phone": "01000000000",
      "address": {
        "city": { "id": "...", "name": "القاهرة" },
        "zone": { "id": "...", "name": "مدينة نصر" },
        "building_num": "12",
        "floor": "3",
        "address": "شارع عباس العقاد",
        "street": "عباس العقاد",
        "lat": "30.0561",
        "lng": "31.3301",
        "additional_data": null,
        "map_url": "https://www.google.com/maps/search/?api=1&query=30.0561,31.3301"
      },
      "status": "pending",
      "reject_reason": null,
      "is_guest": false,
      "shiping": "bosta",
      "shiping_status": null,
      "shipping_tracking_number": null,
      "rate": null,
      "comment": null,
      "createdAt": "2026-12-13T08:00:00.000Z",
      "updatedAt": "2026-12-13T08:55:00.000Z",
      "products": [
        {
          "id": "...",
          "product_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
          "bundle_id": null,
          "name": "تيشيرت قطن",
          "image": "https://...",
          "quantity": 2,
          "price": 500,
          "discount": 50,
          "tax": 70,
          "final_price": 520,
          "attributes": []
        }
      ]
    }
  }
}
```

> عند الإلغاء، تكون `message` هي `"Order canceled successfully"` وتصبح `order.status` هي `"canceled"`.

---

### Error Responses

| Status Code | Cause | Example Message |
| --- | --- | --- |
| `400 Bad Request` | حالة الطلب ليست `pending` | `"Only pending orders can be edited or canceled"` |
| `400 Bad Request` | الطلب مدفوع عبر بوابة إلكترونية | `"Orders paid via an online payment gateway cannot be edited"` |
| `400 Bad Request` | إرسال تعديلات مع `status: "canceled"` | `"Cannot modify order fields while canceling the order"` |
| `400 Bad Request` | المخزون غير كافٍ بعد احتساب الكمية السابقة | `"Insufficient stock for \"...\""` |
| `400 Bad Request` | عدم إرسال أي حقل للتحديث | `"At least one field must be provided to update the order"` |
| `400 Bad Request` | تفعيل الشحن بدون `shiping_price` أو `payment_method_id` بدون `receipt` | `"shiping_price is required when shiping has a value"` |
| `401 Unauthorized` | توكن العميل مفقود أو غير صالح | `"Unauthorized"` |
| `404 Not Found` | الطلب أو العنوان أو المنتج أو الباقة غير موجود | `"Order not found"` |

---

## 6. الشرح وآلية العمل (Architecture & Business Logic)

1. **الصلاحية والحالة (`Auth & Status Guard`)**:
   - الـ Endpoint محمي بـ `customerAuth`، ويتحقق أن الطلب يخص العميل المسجل (`orders.customer_id === req.user.id`) وغير فاشل (`status !== "faild"`).
   - لا يُسمح بالتعديل أو الإلغاء إلا عندما تكون `orders.status === "pending"`.
   - يُمنع تعديل الطلبات المدفوعة أونلاين (`transaction_id` موجود أو بوابة دفع إلكترونية).

2. **الحفاظ على نظام الحساب والمخزون (`Transaction-Safe Accounting`)**:
   - تتم جميع تعديلات العناصر والمخزون داخل **`db.transaction`**:
     - **عند تعديل `items`**: يتم أولاً استرجاع المخزون المخصوم من العناصر القديمة (`restoreStockForOrderItems`) لكل منتج أو باقة مرتبطة بالمخزون (`related_stock = true`)، ثم التحقق من توفر المنتجات والباقات وحساب الأسعار والضرائب والخصومات والـ `flash_discounts` و`price_tiers` الحالية، ثم التحقق من المخزون المجمّع (`assertAggregatedStock`) لمنع تجاوز المخزون في حال تكرار المنتج عبر أكثر من سطر أو داخل باقة، وأخيراً خصم المخزون الجديد (`applyStockDeductions`).
     - في حال فشل أي خطوة (مثل نقص المخزون)، يتم التراجع (`Rollback`) تلقائياً ولا يتأثر المخزون أو الطلب.
     - **عند الإلغاء (`status: "canceled"`)**: يتم إرجاع كامل المخزون المحجوز لعناصر الطلب داخل الـ Transaction قبل تغيير الحالة إلى `canceled`.
   - **إعادة حساب الإجماليات**:
     - `final_price = (مجموع final_price للعناصر) + shiping_price`، مع تقريب القيم إلى منزلتين عشريتين (`round2`).

3. **إشعار الأدمن الفوري (`Real-time Admin Notification`)**:
   - بعد نجاح التعديل أو الإلغاء، يتم استدعاء `notifyOrderUpdated` الذي يقوم بـ:
     1. حفظ إشعار جديد في جدول `notifications` (يحتوي اسم العميل ورقم الطلب والإجمالي الجديد ونوع العملية: `updated` أو `canceled`).
     2. بث حدثين عبر **Socket.IO** إلى غرفة الأدمن الخاصة بالمتجر (`tenant:<subdomain>:admin`):
        - `new_notification`: لتحديث جرس الإشعارات لحظياً.
        - `order_updated`: لتحديث بيانات الطلب في لوحة التحكم لحظياً.
