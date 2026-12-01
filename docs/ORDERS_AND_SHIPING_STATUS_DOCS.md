# توثيق APIs أوردرات العميل وحالة الشحن (`shiping_status`)

---

## 1. شرح التعديلات المنفذة

### أولاً: إضافة APIs أوردرات العميل المسجل دخول (`User Orders`)
تم إنشاء موديول جديد لأوردرات العميل في واجهة المتجر محمي بـ `customerAuth` بحيث يرى العميل أوردراته فقط (`orders.customer_id = req.user.id`) مع استبعاد الأوردرات ذات الحالة `"faild"`:
- **Validator**: `src/validators/user/orders.ts` (`userOrdersQuerySchema`, `userOrderByIdSchema`)
- **Controller**: `src/controllers/user/orders.ts` (`getCustomerOrders`, `getCustomerOrderById`)
- **Route**: `src/routes/user/orders.ts` وتم ربطه في `src/routes/user/index.ts` على المسار `/orders`.

### ثانياً: إضافة حقل `shiping_status` (حالات بوسطة Boosta)
- **Model**: في `src/models/tenant/orders.ts` تم تعريف `BOOSTA_SHIPPING_STATUSES` وإضافة عمود `shiping_status` (Nullable Enum) بالـ 10 حالات الخاصة ببوسطة:
  `pickup_requested`, `picked_up`, `in_transit`, `out_for_delivery`, `delivered`, `awaiting_action`, `unsuccessful`, `returned`, `cancelled`, `exception`.
- **Multi-Tenant Schema Sync**: تم تحديث `TENANT_TABLE_DEFINITIONS` لجدول `orders` في:
  - `SubAdminECommerce/src/services/tenantSchemaService.ts`
  - `ECommerce/src/services/tenantSchemaService.ts`
- **إظهار الحقل في الـ Responses**:
  - `src/controllers/sub_admin/orders.ts` (`getAllOrders` / الفلاتر و `getOrderById`)
  - `src/controllers/user/orders.ts` (`getCustomerOrders` و `getCustomerOrderById`)
  - `src/controllers/user/checkout.ts` (عند إنشاء شحنة Boosta تلقائياً أثناء الـ checkout يتم تعيين `shiping_status: "pickup_requested"`، وإلا `null`).
- **API تغيير `shiping_status`**:
  - **Validator**: `updateOrderShippingStatusSchema` في `src/validators/sub_admin/orders.ts`
  - **Controller**: `updateOrderShippingStatus` في `src/controllers/sub_admin/orders.ts`
  - **Route**: `PATCH /api/sub_admin/orders/:id/shiping-status` في `src/routes/sub_admin/orders.ts` (محمي بـ `checkOnlyAdmin()`).

> **تنبيه Migration**: يجب تشغيل `npm run db:migrate:tenants` مع تشغيل MySQL لإضافة عمود `shiping_status` لـ schemas الـ tenants الحالية.

---

## 2. تفاصيل الـ APIs

---

### 1) عرض سجل أوردرات العميل (Order History)

- **API**: `GET /api/user/orders`
- **Auth**: Customer Token (`customerAuth`)

#### Headers
| Header | Required | Value | الوصف |
| :--- | :--- | :--- | :--- |
| `Authorization` | نعم | `Bearer <customer_jwt_token>` | توكن تسجيل دخول العميل |
| `x-subdomain` | حسب الدومين | `<tenant_subdomain>` | لتحديد الـ tenant schema (أو من الـ hostname) |
| `lang` | لا | `ar` / `en` | لغة عرض اسم وسيلة الدفع (يمكن تمريرها في query أو header) |

#### Params (Query Parameters)
| Param | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `lang` | string | لا | لغة العرض (`ar`, `en`, ...) — يرجع لأول لغة متاحة عند عدم وجودها |
| `page` | string (digits) | لا | رقم الصفحة (الافتراضي `1`) |
| `limit` | string (digits) | لا | عدد العناصر في الصفحة (الافتراضي `10`) |
| `status` | enum | لا | فلتر بحالة الأوردر: `pending`, `approve`, `reject`, `canceled`, `returned` |
| `date_from` | date/datetime string | لا | بداية تاريخ الإنشاء (مثال: `2026-01-01`) |
| `date_to` | date/datetime string | لا | نهاية تاريخ الإنشاء (مثال: `2026-12-31`) |
| `search` | string | لا | بحث برقم الأوردر (`order_number`) |
| `payment_method` | string | لا | فلتر بنوع وسيلة الدفع (مثل `manuel`, `cash`) |
| `payment_method_id` | UUID | لا | فلتر بمعرف وسيلة الدفع |

#### Body
لا يوجد (`GET`).

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "orders": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "order_number": 1024,
        "price": 500,
        "discount": 50,
        "tax": 63,
        "final_price": 563,
        "shiping_price": 50,
        "payment_method": "cash",
        "transaction_id": null,
        "payment_method_details": {
          "id": "a1b2c3d4-...",
          "name": "الدفع عند الاستلام"
        },
        "receipt": null,
        "customer_id": "c1d2e3f4-...",
        "customer_name": "أحمد محمد",
        "customer_phone": "01000000000",
        "status": "pending",
        "reject_reason": null,
        "is_guest": false,
        "shiping": "boosta",
        "shiping_status": "pickup_requested",
        "shipping_tracking_number": "123456789",
        "createdAt": "2026-12-01T08:00:00.000Z",
        "updatedAt": "2026-12-01T08:00:00.000Z"
      }
    ],
    "pagination": {
      "total": 15,
      "page": 1,
      "limit": 10,
      "totalPages": 2
    }
  }
}
```

#### الشرح
يعرض سجل جميع الأوردرات الخاصة بالعميل المسجل دخول فقط مع دعم الـ Pagination والفلاتر (الحالة، التاريخ، رقم الأوردر، وسيلة الدفع)، ويستبعد تلقائياً الأوردرات ذات الحالة `"faild"`، ويعيد حقل `shiping_status` مع كل أوردر.

---

### 2) عرض تفاصيل أوردر محدد للعميل (Filter by ID)

- **API**: `GET /api/user/orders/:id`
- **Auth**: Customer Token (`customerAuth`)

#### Headers
| Header | Required | Value | الوصف |
| :--- | :--- | :--- | :--- |
| `Authorization` | نعم | `Bearer <customer_jwt_token>` | توكن تسجيل دخول العميل |
| `x-subdomain` | حسب الدومين | `<tenant_subdomain>` | لتحديد الـ tenant schema |
| `lang` | لا | `ar` / `en` | لغة العرض |

#### Params
- **Path Params**:
  | Param | Type | Required | Description |
  | :--- | :--- | :--- | :--- |
  | `id` | UUID | نعم | معرف الأوردر (`orders.id`) |
- **Query Params**:
  | Param | Type | Required | Description |
  | :--- | :--- | :--- | :--- |
  | `lang` | string | لا | لغة العرض لأسماء المنتجات، الخصائص، المدن، المناطق، ووسيلة الدفع |

#### Body
لا يوجد (`GET`).

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "order": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "order_number": 1024,
      "price": 500,
      "discount": 50,
      "tax": 63,
      "final_price": 563,
      "shiping_price": 50,
      "payment_method": "cash",
      "transaction_id": null,
      "payment_method_details": {
        "id": "a1b2c3d4-...",
        "name": "الدفع عند الاستلام"
      },
      "receipt": null,
      "customer_id": "c1d2e3f4-...",
      "customer_name": "أحمد محمد",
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
        "additional_data": "بجوار المسجد",
        "map_url": "https://www.google.com/maps/search/?api=1&query=30.0561,31.3301"
      },
      "status": "approve",
      "reject_reason": null,
      "is_guest": false,
      "shiping": "boosta",
      "shiping_status": "out_for_delivery",
      "shipping_tracking_number": "123456789",
      "createdAt": "2026-12-01T08:00:00.000Z",
      "updatedAt": "2026-12-01T08:10:00.000Z",
      "products": [
        {
          "id": "p1...",
          "name": "تيشيرت قطن",
          "price": 250,
          "discount": 25,
          "tax": 31.5,
          "final_price": 256.5,
          "quantity": 2,
          "attributes": [
            {
              "id": "attr1...",
              "name": "المقاس",
              "value": { "id": "val1...", "name": "L" }
            }
          ]
        }
      ]
    }
  }
}
```

#### Error Responses
- `404 Not Found`: `{ "message": "Order not found" }` (إذا كان الأوردر غير موجود، أو يخص عميل آخر، أو حالته `"faild"`).

#### الشرح
يجلب تفاصيل أوردر واحد بالكامل للعميل المسجل دخول (تفاصيل السعر، وسيلة الدفع، العنوان مع رابط خرائط جوجل `map_url`، المنتجات بالخصائص والقيم المختارة، وحالة الشحن `shiping_status`).

---

### 3) تعديل حالة الشحن للأوردر (`shiping_status`) - لوحة تحكم الأدمن

- **API**: `PATCH /api/sub_admin/orders/:id/shiping-status`
- **Auth**: Admin / Sub-Admin Token (`checkOnlyAdmin()`)

#### Headers
| Header | Required | Value | الوصف |
| :--- | :--- | :--- | :--- |
| `Authorization` | نعم | `Bearer <admin_jwt_token>` | توكن الأدمن |
| `x-subdomain` | حسب الدومين | `<tenant_subdomain>` | لتحديد الـ tenant schema |
| `Content-Type` | نعم | `application/json` | نوع البيانات |

#### Params (Path Parameters)
| Param | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `id` | UUID | نعم | معرف الأوردر (`orders.id`) |

#### Body
```json
{
  "shiping_status": "in_transit"
}
```
القيم المسموحة لـ `shiping_status` (حالات بوسطة Boosta):
- `"pickup_requested"` — تم طلب الاستلام
- `"picked_up"` — تم استلام الشحنة من التاجر
- `"in_transit"` — الشحنة في الطريق / بالمخزن
- `"out_for_delivery"` — خرجت للتوصيل
- `"delivered"` — تم التسليم بنجاح
- `"awaiting_action"` — في انتظار إجراء (مشكلة توصيل/عنوان)
- `"unsuccessful"` — محاولة توصيل غير ناجحة
- `"returned"` — تم الإرجاع للمرسل
- `"cancelled"` — ملغاة
- `"exception"` — استثناء (تلف / فقدان / عائق)

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Order shipping status updated successfully",
    "shiping_status": "in_transit"
  }
}
```

#### Error Responses
- `400 Bad Request`: إذا كانت قيمة `shiping_status` غير موجودة أو خارج القيم المسموحة، أو `id` ليس UUID صحيح.
- `404 Not Found`: `{ "message": "Order not found" }` إذا لم يكن الأوردر موجوداً.

#### الشرح
يسمح للأدمن بتحديث حالة الشحن (`shiping_status`) لأي أوردر باستخدام نفس حالات بوسطة المعتمدة، وتنعكس القيمة فوراً عند عرض الأوردرات سواء في `sub_admin/orders` أو في `user/orders`.
