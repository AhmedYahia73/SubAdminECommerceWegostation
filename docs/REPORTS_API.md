# Sub-Admin Reports API Documentation

توثيق كامل لجميع APIs التقارير الخاصة بلوحة تحكم التاجر (`sub_admin`).

- **Base URL:** `/api/sub_admin/reports`
- **Authentication:** جميع الـ Endpoints تتطلب صلاحية Admin (`checkOnlyAdmin`).
- **Excluded Order Statuses:** جميع حسابات المبيعات تستبعد الطلبات ذات الحالات: `canceled`, `faild`, `returned`.

---

## Common Headers (مطلوبة في جميع الطلبات)

| Header | Required | Type | Description |
| :--- | :---: | :--- | :--- |
| `Authorization` | Yes | `string` | `Bearer <admin_jwt_token>` (أو يتم تمرير التوكن عبر Cookie `token`) |
| `x-subdomain` | Conditional | `string` | اسم الـ subdomain الخاص بالمتجر (مطلوب في حال عدم إرساله ضمن الـ Hostname مثل `ahmed.wego.com`) |

---

## 1. تقرير مبيعات المنتجات (Sales Product Report)

يجلب إجمالي الكمية المباعة وإجمالي السعر لكل منتج من جدول `order_items` (مرتبطاً بالطلبات الصالحة في `orders`)، مع إمكانية الفلترة بالقسم والفترة الزمنية والترتيب والـ Pagination.

- **Endpoint:** `GET /api/sub_admin/reports/sales_product`
- **Body:** لا يوجد (`GET` request)

### Query Parameters

| Parameter | Required | Type | Default | Description |
| :--- | :---: | :--- | :--- | :--- |
| `lang` | **Yes** | `string` | - | كود اللغة المطلوبة لعرض اسم المنتج والقسم (مثل `ar` أو `en`) |
| `category_id` | No | `string (UUID)` | - | فلترة المنتجات حسب القسم |
| `from` | No | `string (Date / DateTime)` | من البداية | تاريخ/وقت البداية (مثال: `2026-12-01` أو `2026-12-01T10:30:00Z`). إذا لم يُرسل يجلب من أول سجل |
| `to` | No | `string (Date / DateTime)` | حتى الآن | تاريخ/وقت النهاية (مثال: `2026-12-31` أو `2026-12-31T23:59:59Z`). إذا لم يُرسل يجلب حتى آخر سجل |
| `order_quantity` | No | `asc \| desc` | `desc` (افتراضي إذا لم يُحدد أي ترتيب) | ترتيب النتائج حسب مجموع الكمية `sum_quantity` |
| `order_price` | No | `asc \| desc` | - | ترتيب النتائج حسب مجموع السعر `sum_price` |
| `page` | No | `number` | `1` | رقم الصفحة |
| `limit` | No | `number` | `10` | عدد العناصر في الصفحة |

> **ملاحظة حول التاريخ:** إذا أُرسل التاريخ بصيغة `YYYY-MM-DD` فقط، يتم تحويل `from` تلقائياً لبداية اليوم `00:00:00.000` و `to` لنهاية اليوم `23:59:59.999`. وإذا كان `from > to` يرجع خطأ `400 Bad Request`.

### Response Example (`200 OK`)

```json
{
  "success": true,
  "data": {
    "sales_product": [
      {
        "product_id": "550e8400-e29b-41d4-a716-446655440000",
        "product_name": "تيشيرت قطن",
        "category_name": "ملابس رجالي",
        "sum_quantity": 45,
        "sum_price": 13500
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

## 2. قائمة الأقسام للاختيار (Report Categories Selection)

يرجع قائمة بجميع الأقسام (`id` و `name` حسب اللغة المطلوبة) بدون Pagination لاستخدامها في فلتر `category_id` بتقرير مبيعات المنتجات.

- **Endpoint:** `GET /api/sub_admin/reports/categories`
- **Body:** لا يوجد (`GET` request)

### Query Parameters

| Parameter | Required | Type | Description |
| :--- | :---: | :--- | :--- |
| `lang` | **Yes** | `string` | كود اللغة المطلوبة لاسم القسم (مثل `ar` أو `en`) |

### Response Example (`200 OK`)

```json
{
  "success": true,
  "data": {
    "categories": [
      {
        "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
        "name": "ملابس رجالي"
      },
      {
        "id": "b2c3d4e5-f6a7-8901-bcde-f12345678901",
        "name": "إلكترونيات"
      }
    ]
  }
}
```

---

## 3. تقرير مبيعات متغيرات المنتج (Sales Product Variants Report)

يجلب مبيعات منتج محدد مجمعة حسب كل مجموعة `value_ids` متشابهة (بغض النظر عن ترتيب الـ IDs داخل المصفوفة)، مع ترجمة أسماء القيم (`values`) إلى مصفوفة نصوص حسب اللغة المطلوبة.

- **Endpoint:** `GET /api/sub_admin/reports/sales_product/variants`
- **Body:** لا يوجد (`GET` request)

### Query Parameters

| Parameter | Required | Type | Description |
| :--- | :---: | :--- | :--- |
| `lang` | **Yes** | `string` | كود اللغة المطلوبة لاسم المنتج وأسماء القيم |
| `product_id` | **Yes** | `string (UUID)` | معرف المنتج المطلوب عرض تفاصيل متغيراته |
| `from` | No | `string (Date / DateTime)` | تاريخ/وقت البداية |
| `to` | No | `string (Date / DateTime)` | تاريخ/وقت النهاية |

### Response Example (`200 OK`)

```json
{
  "success": true,
  "data": {
    "variants": [
      {
        "product_name": "تيشيرت قطن",
        "values": ["أحمر", "XL"],
        "sum_quantity": 25,
        "sum_price": 7500
      },
      {
        "product_name": "تيشيرت قطن",
        "values": ["أسود", "L"],
        "sum_quantity": 20,
        "sum_price": 6000
      }
    ]
  }
}
```

> **ملاحظة:** إذا لم يكن `product_id` موجوداً في جدول المنتجات، يرجع `404 Not Found`.

---

## 4. تقرير المبيعات حسب وسيلة الدفع (Payment Method Sales Report)

يجمع إجمالي `final_price` من جدول `orders` لكل وسيلة دفع. إذا كان `payment_method_id` غير فارغ، يتم جلب اسم وسيلة الدفع من جدول `payment_method` حسب `lang`؛ وإذا كان `null` يتم استخدام قيمة `orders.payment_method` ودمج المجموعين تحت نفس المفتاح `payment_method_name`.

- **Endpoint:** `GET /api/sub_admin/reports/payment_method_sales`
- **Body:** لا يوجد (`GET` request)

### Query Parameters

| Parameter | Required | Type | Description |
| :--- | :---: | :--- | :--- |
| `lang` | **Yes** | `string` | كود اللغة المطلوبة لاسم وسيلة الدفع |
| `from` | No | `string (Date / DateTime)` | تاريخ/وقت البداية |
| `to` | No | `string (Date / DateTime)` | تاريخ/وقت النهاية |

### Response Example (`200 OK`)

```json
{
  "success": true,
  "data": {
    "payment_method_sales": [
      {
        "payment_method_name": "الدفع عند الاستلام",
        "sum_final_price": 18500.5
      },
      {
        "payment_method_name": "manuel",
        "sum_final_price": 4200
      },
      {
        "payment_method_name": "paymob",
        "sum_final_price": 9800
      }
    ]
  }
}
```

---

## 5. تقرير المبيعات العام (Overall Sales Report)

يرجع إجمالي مبالغ الطلبات الصالحة من جدول `orders` خلال الفترة المحددة (السعر قبل الخصم والضريبة، الخصم، الضريبة، مصاريف الشحن، والسعر النهائي).

- **Endpoint:** `GET /api/sub_admin/reports/sales`
- **Body:** لا يوجد (`GET` request)

### Query Parameters

| Parameter | Required | Type | Description |
| :--- | :---: | :--- | :--- |
| `lang` | No | `string` | اختياري (غير مؤثر على الأرقام) |
| `from` | No | `string (Date / DateTime)` | تاريخ/وقت البداية |
| `to` | No | `string (Date / DateTime)` | تاريخ/وقت النهاية |

### Response Example (`200 OK`)

```json
{
  "success": true,
  "data": {
    "sales": {
      "sum_price": 35000,
      "sum_discount": 2500,
      "sum_tax": 1200,
      "sum_shiping_price": 800.5,
      "sum_final_price": 34500.5
    }
  }
}
```

---

## Error Responses (الأخطاء الشائعة)

| Status Code | Cause | Example Response |
| :--- | :--- | :--- |
| `400` | نقص حقل مطلوب (`lang` أو `product_id`) أو صيغة تاريخ غير صالحة أو `from > to` | `{ "success": false, "error": { "code": 400, "message": "lang is required" } }` |
| `401` | عدم إرسال التوكن أو عدم صلاحية حساب الأدمن | `{ "success": false, "error": { "code": 401, "message": "Authentication token is required" } }` |
| `404` | الـ `product_id` غير موجود أو الـ `subdomain` غير مسجل | `{ "success": false, "error": { "code": 404, "message": "Product not found" } }` |
