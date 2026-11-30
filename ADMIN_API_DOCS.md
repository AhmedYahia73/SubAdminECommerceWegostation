# توثيق APIs لوحة التحكم (Admin / SubAdmin) — التعديلات الجديدة والـ Real-Time

> يوثّق هذا الملف جميع التعديلات والـ APIs الجديدة الخاصة بالـ Admin (`/api/sub_admin`) التي أُضيفت لإدارة الطلبات (`Orders`)، الإشعارات (`Notifications`)، وتحديث أسعار المنتجات (`products.price`)، بالإضافة إلى دليل الربط الفوري (**Real-Time Socket.IO**) للفرونت إند.

---

## فهرس المحتويات

1. [ملخص التعديلات على قاعدة البيانات والسلوك](#1-ملخص-التعديلات-على-قاعدة-البيانات-والسلوك)
2. [الـ Headers المشتركة وصلاحيات الوصول](#2-الـ-headers-المشتركة-وصلاحيات-الوصول)
3. [تعديل APIs المنتجات (إضافة `price`)](#3-تعديل-apis-المنتجات-إضافة-price)
4. [إدارة الطلبات (`Orders`)](#4-إدارة-الطلبات-orders)
5. [إدارة الإشعارات (`Notifications`)](#5-إدارة-الإشعارات-notifications)
6. [دليل الربط الفوري (Real-Time / Socket.IO)](#6-دليل-الربط-الفوري-real-time--socketio)

---

## 1. ملخص التعديلات على قاعدة البيانات والسلوك

1. **إضافة عمود `price` في جدول `products`**:
   - النوع: `DECIMAL(10, 2) NOT NULL DEFAULT '0.00'`.
   - يُستخدم كسعر أساسي للمنتج عند عدم وجود متغير (`product_values`) أو عند الإضافة للسلة بدون `value_ids`.
   - تم تحديث endpoints إنشاء/تعديل/جلب المنتجات في `sub_admin/products` لتدعم `price`.
2. **تعديل عمود `customer_id` في جدول `address`**:
   - أصبح `CHAR(36) NULL` بدلاً من `NOT NULL` (مع `ON DELETE SET NULL`) لدعم حفظ عنوان جديد عند طلب الضيف (`Guest Checkout`).
3. **إضافة جدول الطلبات `orders`**:
   - الحقول: `id`, `price`, `discount`, `tax`, `final_price`, `shiping_price`, `payment_method_id` (nullable), `payment_method` (default `"manuel"`), `customer_name` (nullable), `customer_phone` (nullable), `customer_id` (nullable), `address_id`, `receipt` (nullable), `status` (`pending | approve | reject | faild | canceled | returned`, default `pending`), `is_guest` (default `true`), `shiping` (nullable), `created_at`, `updated_at`.
4. **إضافة جدول عناصر الطلب `order_items`**:
   - الحقول: `id`, `order_id`, `product_id`, `value_ids` (JSON array), `quantity` (default `1`), `price`, `discount`, `tax`, `final_price`, `created_at`, `updated_at`.
5. **إضافة جدول الإشعارات `notifications`**:
   - الحقول: `id`, `body`, `is_read` (default `false`), `created_at`, `updated_at`.
6. **تفعيل Socket.IO للـ Admin Real-Time**:
   - عند تنفيذ أي طلب جديد عبر `POST /api/user/checkout` يتم حفظ إشعار في `notifications` وإرسال حدثين فوريين (`new_order` و`new_notification`) لغرفة الأدمن الخاصة بالمتجر `tenant:<subdomain>:admin`.

---

## 2. الـ Headers المشتركة وصلاحيات الوصول

جميع مسارات `/api/sub_admin/*` تمر عبر `tenantMiddleware` و`checkOnlyAdmin()`.

| Header | إلزامي؟ | الوصف | مثال |
|---|---|---|---|
| `x-subdomain` | نعم | النطاق الفرعي للمتجر (أو يُمرّر عبر `?subdomain=` أو Hostname). | `x-subdomain: ahmed` |
| `Authorization` | نعم | توكن JWT الخاص بالأدمن (`Bearer <token>`) أو Cookie باسم `token`. | `Authorization: Bearer eyJhbGci...` |
| `Content-Type` | حسب الطلب | `application/json` أو `multipart/form-data`. | `application/json` |

### تنسيق الاستجابات والأخطاء القياسي
- **النجاح**:
```json
{
  "success": true,
  "data": { ... }
}
```
- **الخطأ**:
```json
{
  "success": false,
  "error": {
    "code": 400,
    "message": "Validation failed",
    "details": [
      { "field": "query.lang", "message": "lang is required" }
    ]
  }
}
```

---

## 3. تعديل APIs المنتجات (إضافة `price`)

### 3.1 إنشاء منتج — `POST /api/sub_admin/products`
### 3.2 تعديل منتج — `PUT /api/sub_admin/products/:id`

- **التعديل**: أُضيف الحقل `price` إلى الـ Body والـ Validator (`z.union([z.number().min(0), z.string().regex(/^\d+(\.\d{1,2})?$/)])`).
  - في `POST`: اختياري بقيمة افتراضية `0` (`"0.00"`).
  - في `PUT`: اختياري لتحديث السعر.
- **في الاستجابة (`GET /api/sub_admin/products` و`GET /api/sub_admin/products/:id`)**:
  - أصبح كائن المنتج يحتوي على `"price": "1500.00"` بجانب باقي حقول المنتج.

### 3.3 توليد SKU عشوائي للمنتج — `GET /api/sub_admin/products/generate-sku`
- **Headers**: `x-subdomain`, `Authorization: Bearer <admin_token>`
- **الوصف**: يولّد رقماً عشوائياً من 8 أرقام غير مكرر في جدول `product_values` ويرجعه للفرونت لاستخدامه كـ `sku`.
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "sku": "48291057"
  }
}
```

---

## 4. إدارة الطلبات (`Orders`)

> **ملاحظة هامة عن `lang`**: في endpoints جلب الطلبات (`GET /api/sub_admin/orders` و`GET /api/sub_admin/orders/:id`)، معامل **`lang` في الـ Query إجباري (`required`)**، وترجع جميع الأسماء متعددة اللغات (`payment_method_details.name`, `city.name`, `zone.name`, `products[].name`, `attributes[].name`, `value.name`) كنص مفرد للغة المطلوبة فقط وليس كـ object/array كامل.

---

### 4.1 جلب كل الطلبات (مع Pagination)
`GET /api/sub_admin/orders`

- **Headers**: `x-subdomain`, `Authorization: Bearer <admin_token>`
- **Query Params**:

| Param | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `lang` | string | **نعم** | رمز اللغة المطلوبة مثل `ar` أو `en`. |
| `page` | number (digits) | لا | رقم الصفحة (افتراضي `1`). |
| `limit` | number (digits) | لا | عدد العناصر بالصفحة (افتراضي `10`). |
| `status` | enum | لا | فلترة بالحالة: `pending`, `approve`, `reject`, `faild`, `canceled`, `returned`. |

- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "orders": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "price": 1000,
        "discount": 114,
        "tax": 140,
        "final_price": 1076,
        "shiping_price": 50,
        "payment_method": "manuel",
        "payment_method_details": {
          "id": "uuid-pm",
          "name": "الدفع بالمحفظة"
        },
        "receipt": "https://wegostores.com/uploads/abc123.png",
        "customer_name": "أحمد محمد",
        "customer_phone": "+201012345678",
        "status": "pending",
        "is_guest": false,
        "shiping": "standard"
      }
    ],
    "pagination": {
      "total": 25,
      "page": 1,
      "limit": 10,
      "totalPages": 3
    }
  }
}
```
> **ملاحظات الحقول**:
> - `customer_name` و`customer_phone`: إذا كان `is_guest = true` يُجلبان من جدول `orders`، وإذا كان `is_guest = false` يُجلبان من جدول `customer` عبر `customer_id`.
> - `payment_method`: القيمة النصية المخزنة في الطلب (مثل `"manuel"`, `"cash"`).
> - `payment_method_details`: كائن `{ id, name }` لطريقة الدفع المرتبطة بـ `payment_method_id` (أو `null` إذا لم تُحدد).
> - `receipt`: رابط الصورة الكامل (`http(s)://.../uploads/...`) أو `null`.

---

### 4.2 جلب تفاصيل طلب بالـ ID
`GET /api/sub_admin/orders/:id`

- **Headers**: `x-subdomain`, `Authorization: Bearer <admin_token>`
- **Path Params**:

| Param | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `id` | UUID | **نعم** | معرف الطلب (`Order ID`). |

- **Query Params**:

| Param | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `lang` | string | **نعم** | رمز اللغة المطلوبة مثل `ar` أو `en`. |

- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "order": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "price": 1000,
      "discount": 114,
      "tax": 140,
      "final_price": 1076,
      "shiping_price": 50,
      "payment_method": "manuel",
      "payment_method_details": {
        "id": "uuid-pm",
        "name": "Vodafone Cash"
      },
      "receipt": "https://wegostores.com/uploads/abc123.png",
      "customer_name": "Ahmed Ali",
      "customer_phone": "+201012345678",
      "address": {
        "city": {
          "id": "uuid-city",
          "name": "Cairo"
        },
        "zone": {
          "id": "uuid-zone",
          "name": "Nasr City"
        },
        "building_num": "14",
        "floor": "3",
        "address": "14 Abbas El Akkad St",
        "street": "Abbas El Akkad",
        "lat": "30.05610000",
        "lng": "31.34120000",
        "additional_data": "Near City Stars",
        "map_url": "https://www.google.com/maps/search/?api=1&query=30.05610000,31.34120000"
      },
      "status": "pending",
      "is_guest": true,
      "shiping": "standard",
      "products": [
        {
          "id": "uuid-product",
          "name": "iPhone 15 Pro",
          "price": 1000,
          "discount": 114,
          "tax": 140,
          "final_price": 1026,
          "quantity": 1,
          "attributes": [
            {
              "id": "uuid-attr-color",
              "name": "Color",
              "value": {
                "id": "uuid-val-black",
                "name": "Black"
              }
            }
          ]
        }
      ]
    }
  }
}
```

---

### 4.3 تغيير حالة الطلب
`PATCH /api/sub_admin/orders/:id/status`

- **Headers**: `x-subdomain`, `Authorization: Bearer <admin_token>`, `Content-Type: application/json`
- **Path Params**: `id` (UUID — **نعم**)
- **Body**:
```json
{
  "status": "approve"
}
```
> القيم المسموحة لـ `status`: `pending` | `approve` | `reject` | `faild` | `canceled` | `returned`.

- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "message": "Order status updated successfully",
    "status": "approve"
  }
}
```

---

## 5. إدارة الإشعارات (`Notifications`)

### 5.1 جلب الإشعارات (مع Pagination)
`GET /api/sub_admin/notifications`

- **Headers**: `x-subdomain`, `Authorization: Bearer <admin_token>`
- **Query Params**: `page` (اختياري، افتراضي `1`)، `limit` (اختياري، افتراضي `10`).
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "notifications": [
      {
        "id": "uuid-notif",
        "body": "Customer Ahmed Ali placed a new order (#550e8400-e29b-41d4-a716-446655440000) totaling 1076.00.",
        "is_read": false,
        "createdAt": "2026-11-30T09:10:00.000Z",
        "updatedAt": "2026-11-30T09:10:00.000Z"
      }
    ],
    "unread_count": 3,
    "pagination": {
      "total": 12,
      "page": 1,
      "limit": 10,
      "totalPages": 2
    }
  }
}
```

---

### 5.2 تعليم جميع الإشعارات كمقروءة (`is_read = true`)
`PATCH /api/sub_admin/notifications/read-all`

- **Headers**: `x-subdomain`, `Authorization: Bearer <admin_token>`
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "message": "All notifications marked as read"
  }
}
```

---

### 5.3 حذف إشعار واحد
`DELETE /api/sub_admin/notifications/:id`

- **Headers**: `x-subdomain`, `Authorization: Bearer <admin_token>`
- **Path Params**: `id` (UUID — **نعم**)
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "message": "Notification deleted successfully"
  }
}
```

---

### 5.4 حذف مجموعة إشعارات أو حذف الكل
`DELETE /api/sub_admin/notifications`

- **Headers**: `x-subdomain`, `Authorization: Bearer <admin_token>`, `Content-Type: application/json`
- **Body** (اختياري):
  - إذا أرسلت `{ "ids": ["uuid-1", "uuid-2"] }`: يحذف الإشعارات المحددة فقط.
  - إذا أرسلت Body فارغاً أو بدون `ids`: يحذف **جميع** الإشعارات.
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "message": "2 notification(s) deleted successfully",
    "deletedCount": 2
  }
}
```

---

## 6. دليل الربط الفوري (Real-Time / Socket.IO)

يستخدم السيرفر مكتبة **Socket.IO** على نفس منفذ السيرفر (مثلاً `http://localhost:3001` أو `https://wegostores.com`).

### 6.1 تفاصيل الاتصال والقناة (Room / Channel)
- **URL**: نفس Base URL للـ Backend.
- **CORS**: `origin: "*"`, `methods: ["GET", "POST"]`.
- **اسم الغرفة (Room / Channel)**: `tenant:<subdomain>:admin` (بأحرف صغيرة `lowercase`, مثلاً `tenant:api-zara:admin` أو `tenant:ahmed:admin`).
  > **هام**: يجب تمرير نفس الـ `subdomain` الفعلي الذي يتصل به الأدمن (مثلاً القيمة المخزنة في `req.subdomain` مثل `api-zara` أو `ahmed`).
- **طرق الانضمام للغرفة (اختر إحدى الطريقتين أو كلتيهما)**:
  1. **تلقائياً عند الاتصال (Handshake)**: تمرير `subdomain` في `query` أو `auth` أو header `x-subdomain`.
  2. **يدوياً بعد الاتصال**: إرسال الحدث `join_admin` مع قيمة `subdomain`.

### 6.2 الأحداث الصادرة من السيرفر للأدمن (Server -> Client Events)

| Event Name | متى يُرسل؟ | القناة (Room) |
|---|---|---|
| `new_order` | فور نجاح `POST /api/user/checkout` وإنشاء الطلب | `tenant:<subdomain>:admin` |
| `new_notification` | فور حفظ الإشعار في جدول `notifications` بعد الـ Checkout | `tenant:<subdomain>:admin` |

#### شكل Payload للحدث `new_order`:
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "price": 1000,
  "discount": 114,
  "tax": 140,
  "final_price": 1076,
  "shiping_price": 50,
  "payment_method": "manuel",
  "payment_method_id": "uuid-pm",
  "receipt": "https://wegostores.com/uploads/abc123.png",
  "customer_name": "Ahmed Ali",
  "status": "pending",
  "is_guest": true,
  "shiping": "standard",
  "createdAt": "2026-11-30T09:10:00.000Z"
}
```

#### شكل Payload للحدث `new_notification`:
```json
{
  "id": "uuid-notif",
  "body": "Customer Ahmed Ali placed a new order (#550e8400-e29b-41d4-a716-446655440000) totaling 1076.00.",
  "is_read": false,
  "createdAt": "2026-11-30T09:10:00.000Z"
}
```

### 6.3 مثال كود جاهز للفرونت إند (`socket.io-client`)
```ts
import { io } from "socket.io-client";

const SUBDOMAIN = "ahmed"; // أو api-zara حسب subdomain المستأجر
const socket = io("https://wegostores.com", {
  query: { subdomain: SUBDOMAIN },
  auth: { subdomain: SUBDOMAIN },
});

socket.on("connect", () => {
  // تأكيد الانضمام لغرفة الأدمن الخاصة بالمتجر
  socket.emit("join_admin", SUBDOMAIN);
});

// استقبال الطلبات الجديدة لحظياً
socket.on("new_order", (order) => {
  console.log("New order received:", order);
  // حدّث قائمة الطلبات في الـ UI
});

// استقبال الإشعارات الجديدة لحظياً
socket.on("new_notification", (notification) => {
  console.log("New notification:", notification);
  // زِد عداد الإشعارات غير المقروءة وأضف الإشعار للقائمة
});
```
