# Sub-Admin Refunds API Documentation

> توثيق الـ APIs الخاصة بإدارة طلبات الاسترجاع (**Refunds**) في لوحة تحكم الـ **Sub-Admin**.

---

## 1. شرح عام (Overview & Architecture)

1. **الجداول المستخدمة**:
   - `refunds` (`src/models/tenant/refunds.ts`):
     - `id`: `CHAR(36)` (UUID تلقائي)
     - `order_id`: `CHAR(36)` (مرجع لجدول `orders`)
     - `customer_id`: `CHAR(36)` (nullable - مرجع لجدول `customer`)
     - `is_guest`: `BOOLEAN` (افتراضي `false`)
     - `final_price`: `DECIMAL(10, 2)` (إجمالي مبلغ الاسترجاع المحسوب)
     - `reject_reason`: `TEXT` (nullable - سبب الرفض عند تغيير الحالة إلى `reject`)
     - `reasons`: `TEXT` (nullable - سبب طلب الاسترجاع المرسل من العميل)
     - `status`: `ENUM('pending', 'approve', 'reject')` (افتراضي `pending`)
     - `created_at` / `updated_at`: `TIMESTAMP`
   - `refund_products` (`src/models/tenant/refundProducts.ts`):
     - `id`: `CHAR(36)` (UUID تلقائي)
     - `refund_id`: `CHAR(36)` (مرجع لجدول `refunds`)
     - `product_id`: `CHAR(36)` (nullable - مرجع لجدول `products`)
     - `bundle_id`: `CHAR(36)` (nullable - مرجع لجدول `bundles`)
     - `values_ids`: `JSON` (`string[]` - معرفات القيم المختارة من `values`)
     - `quantity`: `INT` (افتراضي `1`)

2. **منطق جلب البيانات (Fetch Logic)**:
   - `customer_name` و `customer_phone`: يتم جلبهما من `orders` إذا كان `is_guest = true`، ومن جدول `customer` إذا كان `is_guest = false`.
   - `address`: يتم جلبه من `orders.address_id` مع ترجمة `city.name` و `zone.name` حسب `lang` وحساب `map_url`.
   - `products`: يتم جلبها من `refund_products` مع ترجمة `product.name`، `bundle.name`، و `values[].name` حسب `lang`.

3. **الصلاحيات (Permissions)**:
   - الموديول: `refunds` (`view`, `edit`, `all`) مسجل في `src/utils/permissions.ts`.

---

## 2. Headers المشتركة (Common Headers)

| Header | Required | Value / Description |
| :--- | :---: | :--- |
| `x-subdomain` | **نعم** (أو عبر الـ Host) | اسم الـ Subdomain الخاص بالمتجر (مثال: `ahmed`) |
| `Authorization` | **نعم** | `Bearer <sub_admin_jwt_token>` |
| `Content-Type` | في `PATCH` | `application/json` |

---

## 3. Endpoints

### 3.1. جلب جميع طلبات الاسترجاع (Paginated)
- **Method & URL**: `GET /api/sub_admin/refunds`
- **Permission**: `refunds` -> `view`
- **Description**: جلب جميع طلبات الاسترجاع مع دعم الـ pagination، الفلترة، البحث، والترجمة.

#### Query Parameters
| Parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `lang` | string | لا | كود اللغة المطلوبة لترجمة الأسماء (`ar`, `en`...) - يرجع لأول لغة عند عدم التمرير |
| `page` | string (digits) | لا | رقم الصفحة (افتراضي `1`) |
| `limit` | string (digits) | لا | عدد العناصر في الصفحة (افتراضي `10`) |
| `status` | enum | لا | فلترة بالحالة: `pending` \| `approve` \| `reject` |
| `date_from` | string (date/ISO) | لا | بداية تاريخ الإنشاء |
| `date_to` | string (date/ISO) | لا | نهاية تاريخ الإنشاء |
| `search` | string | لا | بحث باسم/هاتف العميل أو `order_number` |
| `customer_id` | string (UUID) | لا | فلترة بعميل محدد |
| `order_id` | string (UUID) | لا | فلترة بطلب محدد |

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "refunds": [
      {
        "id": "b7f9c120-...",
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

### 3.2. جلب طلب استرجاع واحد بالتفاصيل
- **Method & URL**: `GET /api/sub_admin/refunds/:id`
- **Permission**: `refunds` -> `view`

#### Path Params
| Param | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `id` | string (UUID) | **نعم** | معرف طلب الاسترجاع |

#### Query Parameters
| Parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `lang` | string | لا | كود اللغة المطلوبة (`ar`, `en`...) |

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "refund": {
      "id": "b7f9c120-...",
      "order_id": "a1234567-...",
      "order_number": "ORD-10025",
      "customer_id": null,
      "customer_name": "ضيف",
      "customer_phone": "01099998888",
      "final_price": 400,
      "reject_reason": null,
      "reasons": "المنتج تالف",
      "status": "pending",
      "is_guest": true,
      "address": {
        "id": "addr-uuid",
        "city": { "id": "city-uuid", "name": "الجيزة" },
        "zone": { "id": "zone-uuid", "name": "الدقي" },
        "building_num": "5",
        "floor": "2",
        "address": "شارع التحرير",
        "street": "التحرير",
        "lat": null,
        "lng": null,
        "additional_data": null,
        "map_url": null
      },
      "products": [
        {
          "product": null,
          "bundle": { "id": "bundle-uuid", "name": "باقة الصيف" },
          "quantity": 1,
          "values": []
        }
      ],
      "createdAt": "2026-12-10T10:00:00.000Z",
      "updatedAt": "2026-12-10T10:00:00.000Z"
    }
  }
}
```

#### Error Responses
- `404 Not Found`: `{ "success": false, "message": "Refund not found" }`

---

### 3.3. جلب أعداد طلبات الاسترجاع حسب الحالة
- **Method & URL**: `GET /api/sub_admin/refunds/counts`
- **Permission**: `refunds` -> `view`
- **Params / Query / Body**: لا يوجد

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "counts": {
      "pending": 4,
      "approve": 10,
      "reject": 2
    }
  }
}
```

---

### 3.4. جلب القوائم المرتبطة للفلترة (Unpaginated Lists)
- **Method & URL**: `GET /api/sub_admin/refunds/lists`
- **Permission**: `refunds` -> `view` أو `edit`
- **Params / Query / Body**: لا يوجد

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "orders": [
      { "id": "order-uuid", "name": "ORD-10025" }
    ],
    "customers": [
      { "id": "cust-uuid", "name": "أحمد محمد", "phone": "01012345678" }
    ]
  }
}
```

---

### 3.5. تغيير حالة طلب الاسترجاع (Approve / Reject)
- **Method & URL**: `PATCH /api/sub_admin/refunds/:id/status`
- **Permission**: `refunds` -> `edit`
- **Description**: الموافقة على الاسترجاع (`approve`) أو رفضه (`reject`). عند الرفض يكون حقل `reject_reason` **إلزامياً**.

#### Path Params
| Param | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `id` | string (UUID) | **نعم** | معرف طلب الاسترجاع |

#### Request Body (`application/json`)
| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `status` | enum | **نعم** | `approve` \| `reject` |
| `reject_reason` | string \| null | **نعم إذا `status === "reject"`** | سبب الرفض (يُحفظ كـ `null` عند `approve`) |

```json
{
  "status": "reject",
  "reject_reason": "تجاوز مدة الاسترجاع المسموحة (14 يوماً)"
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "message": "Refund status updated successfully",
    "status": "reject",
    "reject_reason": "تجاوز مدة الاسترجاع المسموحة (14 يوماً)"
  }
}
```

#### Error Responses
- `400 Bad Request`: `{ "success": false, "message": "reject_reason is required when status is reject" }`
- `404 Not Found`: `{ "success": false, "message": "Refund not found" }`
