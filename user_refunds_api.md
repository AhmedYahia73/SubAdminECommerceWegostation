# User (Storefront) Refunds API Documentation

> توثيق الـ APIs الخاصة بطلبات الاسترجاع (**Refunds**) للعملاء (**User / Guest**) في المتجر.

---

## 1. شرح عام (Overview & Business Logic)

1. **إنشاء طلب الاسترجاع (`POST /api/user/refunds`)**:
   - يدعم المصادقة الاختيارية (`optionalAuth`):
     - **عند إرسال `Authorization: Bearer <token>`**: يتم ربط الطلب بالعميل تلقائياً (`customer_id = req.user.id`, `is_guest = false`)، والتحقق أن `order_id` يخص هذا العميل.
     - **بدون `Authorization`**: يتم تسجيل الطلب كضيف (`customer_id = null`, `is_guest = true`).
   - **حساب `final_price` تلقائياً**:
     - لا يرسل العميل السعر؛ يتم حسابه من جدول `order_items` الخاص بالطلب عبر المعادلة:
       $$\text{final\_price} = \sum \left(\frac{\text{orderItem.final\_price}}{\text{orderItem.quantity}} \times \text{refundItem.quantity}\right)$$
   - **التحقق من العناصر والكميات**:
     - كل عنصر في `refundProduct` يجب أن يطابق `product_id` أو `bundle_id` مع نفس `values_ids` الموجودة في `order_items` لنفس `order_id`.
     - يتم جمع الكميات المطلوبة في الطلب الحالي + الكميات المطلوبة سابقاً في أي طلب استرجاع غير مرفوض (`pending` أو `approve`) لنفس العنصر في نفس `order_id`، والتأكد أن المجموع لا يتجاوز الكمية المشتراة (`orderItem.quantity`).

2. **جلب طلبات الاسترجاع (`GET /api/user/refunds` و `GET /api/user/refunds/:id`)**:
   - محميان بـ `customerAuth` (يتطلبان تسجيل دخول العميل).
   - يرجعان نفس بنية الاستجابة الموجودة في `sub_admin` (بيانات العميل، العنوان مع ترجمة `city` و `zone` و `map_url`، وقائمة `products` مترجمة حسب `lang`).

---

## 2. Headers المشتركة (Common Headers)

| Header | Required | Value / Description |
| :--- | :---: | :--- |
| `x-subdomain` | **نعم** (أو عبر الـ Host) | اسم الـ Subdomain الخاص بالمتجر (مثال: `ahmed`) |
| `Authorization` | اختياري في `POST` / **نعم** في `GET` | `Bearer <customer_jwt_token>` |
| `Content-Type` | في `POST` | `application/json` |

---

## 3. Endpoints

### 3.1. إنشاء طلب استرجاع جديد
- **Method & URL**: `POST /api/user/refunds`
- **Auth**: `optionalAuth` (يعمل للمستخدم المسجل وللضيف)

#### Request Body (`application/json`)
| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `order_id` | string (UUID) | **نعم** | معرف الطلب المراد الاسترجاع منه |
| `reasons` | string | **نعم** | سبب طلب الاسترجاع |
| `refundProduct` | array | **نعم** (عنصر واحد على الأقل) | قائمة المنتجات أو الباقات المراد استرجاعها |

**تفاصيل كل عنصر داخل `refundProduct`:**
| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `product_id` | string (UUID) \| null | **نعم إذا `bundle_id` غير موجود** | معرف المنتج (لا يُرسل مع `bundle_id` في نفس العنصر) |
| `bundle_id` | string (UUID) \| null | **نعم إذا `product_id` غير موجود** | معرف الباقة (لا يُرسل مع `product_id` في نفس العنصر) |
| `values_ids` | string[] (UUIDs) | لا (افتراضي `[]`) | معرفات خصائص/قيم المنتج كما في الطلب |
| `quantity` | integer (`>= 1`) | لا (افتراضي `1`) | الكمية المطلوب استرجاعها (يجب ألا تتجاوز الكمية المتاحة في الطلب) |

```json
{
  "order_id": "a1234567-89ab-cdef-0123-456789abcdef",
  "reasons": "المقاس غير مناسب واللون مختلف",
  "refundProduct": [
    {
      "product_id": "p1234567-89ab-cdef-0123-456789abcdef",
      "bundle_id": null,
      "values_ids": [
        "v1111111-89ab-cdef-0123-456789abcdef",
        "v2222222-89ab-cdef-0123-456789abcdef"
      ],
      "quantity": 1
    },
    {
      "product_id": null,
      "bundle_id": "b1234567-89ab-cdef-0123-456789abcdef",
      "values_ids": [],
      "quantity": 1
    }
  ]
}
```

#### Response (201 Created)
```json
{
  "success": true,
  "data": {
    "message": "Refund request created successfully",
    "refund": {
      "id": "r1234567-89ab-cdef-0123-456789abcdef",
      "order_id": "a1234567-89ab-cdef-0123-456789abcdef",
      "customer_id": "c9876543-89ab-cdef-0123-456789abcdef",
      "is_guest": false,
      "final_price": 450,
      "reasons": "المقاس غير مناسب واللون مختلف",
      "status": "pending"
    }
  }
}
```

#### Error Responses
- `400 Bad Request`:
  - `"Requested product or bundle with the specified values was not found in this order"`
  - `"Refund quantity cannot exceed ordered quantity"`
  - أخطاء التحقق (مثل غياب `reasons` أو إرسال `product_id` و `bundle_id` معاً أو غيابهما معاً).
- `403 Forbidden`: `"You do not have permission to request a refund for this order"` (عند محاولة عميل مسجل استرجاع طلب لا يخصه).
- `404 Not Found`: `"Order not found"` أو `"Customer not found"`.

---

### 3.2. جلب طلبات الاسترجاع الخاصة بالعميل (Paginated)
- **Method & URL**: `GET /api/user/refunds`
- **Auth**: `customerAuth` (`Authorization: Bearer <customer_jwt_token>` مطلوب)

#### Query Parameters
| Parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `lang` | string | لا | كود اللغة المطلوبة لترجمة الأسماء (`ar`, `en`...) |
| `page` | string (digits) | لا | رقم الصفحة (افتراضي `1`) |
| `limit` | string (digits) | لا | عدد العناصر في الصفحة (افتراضي `10`) |
| `status` | enum | لا | فلترة بالحالة: `pending` \| `approve` \| `reject` |
| `order_id` | string (UUID) | لا | فلترة بطلب محدد |

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "refunds": [
      {
        "id": "r1234567-...",
        "order_id": "a1234567-...",
        "order_number": "ORD-10025",
        "customer_id": "c9876543-...",
        "customer_name": "أحمد محمد",
        "customer_phone": "01012345678",
        "final_price": 250,
        "reject_reason": null,
        "reasons": "المقاس غير مناسب",
        "status": "pending",
        "is_guest": false,
        "address": {
          "id": "addr-uuid",
          "city": { "id": "city-uuid", "name": "القاهرة" },
          "zone": { "id": "zone-uuid", "name": "مدينة نصر" },
          "building_num": "12",
          "floor": "3",
          "address": "شارع عباس العقاد",
          "street": "عباس العقاد",
          "lat": "30.05610000",
          "lng": "31.33010000",
          "additional_data": "بجوار المسجد",
          "map_url": "https://www.google.com/maps/search/?api=1&query=30.05610000,31.33010000"
        },
        "products": [
          {
            "product": { "id": "prod-uuid", "name": "تيشيرت قطن" },
            "bundle": null,
            "quantity": 1,
            "values": [
              { "id": "val-uuid-1", "name": "أحمر" },
              { "id": "val-uuid-2", "name": "XL" }
            ]
          }
        ],
        "createdAt": "2026-12-10T10:00:00.000Z",
        "updatedAt": "2026-12-10T10:00:00.000Z"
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

### 3.3. جلب تفاصيل طلب استرجاع محدد للعميل
- **Method & URL**: `GET /api/user/refunds/:id`
- **Auth**: `customerAuth` (`Authorization: Bearer <customer_jwt_token>` مطلوب)

#### Path Params
| Param | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `id` | string (UUID) | **نعم** | معرف طلب الاسترجاع |

#### Query Parameters
| Parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `lang` | string | لا | كود اللغة المطلوبة (`ar`, `en`...) |

#### Response (200 OK)
يرجع نفس بنية كائن `refund` الموضحة في `GET /api/user/refunds` داخل `data.refund`.

#### Error Responses
- `401 Unauthorized`: `"Authentication token is required"`
- `404 Not Found`: `"Refund not found"` (إذا لم يكن الطلب موجوداً أو لا يخص العميل المسجل).
