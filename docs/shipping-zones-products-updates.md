# Documentation: Shipping Calculation, Zones Price & Products Category Filter

هذا الملف يوثّق جميع التعديلات التي تمت على الـ APIs، الـ Database، والـ Controllers الخاصة بـ:
1. إضافة حقل `price` إلى جدول الـ `zone` وربطه بـ `sub_admin/zones` و `user/zones`.
2. حساب سعر الشحن في الـ `checkout` من الـ Backend (إما عبر **Bosta API** من إحداثيات المتجر `settings(lat, lng)` أو من `zones.price`).
3. فلترة منتجات الـ Sub-Admin بـ `category_id` (يشمل `category_id` أو `sub_category_id`).

---

## ملخص التعديلات البرمجية (Modified Files)

| الملف | التعديل |
|---|---|
| `SubAdminECommerce/src/models/tenant/zones.ts` | إضافة عمود `price` (`DECIMAL(10, 2) NOT NULL DEFAULT '0.00'`). |
| `SubAdminECommerce/src/services/tenantSchemaService.ts` | تحديث `TENANT_TABLE_DEFINITIONS` لجدول `zone` بإضافة عمود `price`. |
| `ECommerce/src/services/tenantSchemaService.ts` | تحديث `TENANT_TABLE_DEFINITIONS` لجدول `zone` بإضافة عمود `price`. |
| `SubAdminECommerce/src/validators/sub_admin/zones.ts` | جعل `price` **required** في `createZoneSchema` و **optional** في `updateZoneSchema`. |
| `SubAdminECommerce/src/controllers/sub_admin/zones.ts` | حفظ `price` في الإنشاء والتعديل وإرجاعه كـ `number` في `getAllZones`, `getZonesSelection`, `getZoneById`. |
| `SubAdminECommerce/src/controllers/user/lookups.ts` | إرجاع `price` في `getUserZones`. |
| `SubAdminECommerce/src/services/boostaService.ts` | إضافة `calculateBostaShippingPrice` لحساب سعر شحن Bosta من `settings(lat, lng)` عبر `/api/v2/pricing/shipment/calculator`. |
| `SubAdminECommerce/src/controllers/user/checkout.ts` | إلغاء الاعتماد على `shiping_price` من الفرونت وحساب الشحن في السيرفر (Bosta أو `zones.price`). |
| `SubAdminECommerce/src/controllers/sub_admin/products.ts` | إضافة فلتر `category_id` في `getAllProducts` بحيث يطابق `products.category_id` أو `products.sub_category_id`. |

> **ملاحظة Database Migration:** بعد تشغيل خادم MySQL، يجب تنفيذ:
> ```bash
> npm run db:migrate:tenants
> ```
> لإضافة عمود `price` تلقائياً إلى جدول `zone` في كل قواعد بيانات الـ Tenants الحالية.

---

## 1. Zones APIs (Sub-Admin & User)

### 1.1 Create Zone
- **Endpoint:** `POST /api/sub_admin/zones`
- **Headers:**
  - `Authorization: Bearer <sub_admin_token>`
  - `x-subdomain: <tenant_subdomain>` (أو عبر الدومين الفرعي)
  - `Content-Type: application/json`
- **Body:**
  ```json
  {
    "name": ["مدينة نصر", "Nasr City"],
    "city_id": "550e8400-e29b-41d4-a716-446655440000",
    "price": 50,
    "status": true
  }
  ```
  - `name` (`string[]`, **required**): أسماء المنطقة حسب اللغات المفعلة.
  - `city_id` (`uuid`, **required**): معرف المدينة.
  - `price` (`number >= 0`, **required**): سعر الشحن لهذه المنطقة.
  - `status` (`boolean`, optional, default: `true`).
- **Response (`201 Created`):**
  ```json
  {
    "success": true,
    "data": {
      "message": "Zone created successfully"
    }
  }
  ```

### 1.2 Update Zone
- **Endpoint:** `PUT /api/sub_admin/zones/:id`
- **Headers:** نفس Headers الإنشاء.
- **Params:**
  - `id` (`uuid`, **required**): معرف المنطقة.
- **Body (كل الحقول optional):**
  ```json
  {
    "name": ["مدينة نصر", "Nasr City"],
    "city_id": "550e8400-e29b-41d4-a716-446655440000",
    "price": 65,
    "status": true
  }
  ```
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "message": "Zone updated successfully"
    }
  }
  ```

### 1.3 Get All Zones / Get Zone By ID / Select
- **Endpoints:**
  - `GET /api/sub_admin/zones?page=1&limit=10&lang=en`
  - `GET /api/sub_admin/zones/select`
  - `GET /api/sub_admin/zones/:id`
- **Response (`GET /api/sub_admin/zones` - `200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "zones": [
        {
          "id": "...",
          "name": ["مدينة نصر", "Nasr City"],
          "city_id": "...",
          "city_name": "Cairo",
          "price": 50,
          "status": true,
          "createdAt": "2026-12-16T08:00:00.000Z",
          "updatedAt": "2026-12-16T08:00:00.000Z"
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

### 1.4 Get Active Zones (User Lookup)
- **Endpoint:** `GET /api/user/zones?city_id=<uuid>&lang=en`
- **Headers:**
  - `x-subdomain: <tenant_subdomain>`
- **Query Params:**
  - `city_id` (`uuid`, optional): فلترة المناطق حسب المدينة.
  - `lang` (`string`, optional): اللغة المطلوبة.
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "zones": [
        {
          "id": "...",
          "name": "Nasr City",
          "city_id": "...",
          "price": 50
        }
      ]
    }
  }
  ```

---

## 2. Checkout API (حساب الشحن من السيرفر)

### آلية حساب الشحن الجديدة
لم يعد الـ Backend يعتمد على `shiping_price` القادم من الـ Frontend:
1. إذا كانت قيمة `shiping` غير مفعلة (`null` / `false` / `0` / `""`): يكون `shiping_price = 0`.
2. إذا كانت قيمة `shiping` هي `"boosta"` أو `"bosta"` (case-insensitive):
   - يقرأ السيرفر إحداثيات المتجر `settings(lat, lng)` ويحوّلها إلى `pickupCity` (مع fallback لـ `/api/v2/business-locations` في Bosta إذا توفر `business_location_id`).
   - يقرأ مدينة التسليم `dropOffCity` من جدول `city` بناءً على `city_id` في عنوان العميل.
   - يستدعي Bosta Pricing API:
     `GET https://app.bosta.co/api/v2/pricing/shipment/calculator` (أو `stg-app.bosta.co` في بيئة Staging)
     مع `{ cod, dropOffCity, pickupCity, size: "Normal", type: "SEND" }`.
   - يأخذ السعر الفعلي من استجابة Bosta (`priceAfterVat ?? priceBeforeVat ?? price`).
3. لأي قيمة أخرى لـ `shiping` (شحن المتجر العادي):
   - يجلب السيرفر `zones.price` بناءً على `zone_id` الخاص بعنوان العميل.

### Endpoint Details
- **Endpoint:** `POST /api/user/checkout`
- **Headers:**
  - `x-subdomain: <tenant_subdomain>`
  - `Authorization: Bearer <customer_token>` *(اختياري — مطلوب فقط للمستخدم المسجّل؛ في حالة الضيف يتم استخدام `unique_key`)*
  - `Content-Type: multipart/form-data` *(مطلوب عند إرفاق ملف `receipt`)* أو `application/json`
- **Query Params:**
  - `unique_key` (`string`, optional): معرف سلة الضيف (أو يُرسل في الـ body).
  - `lang` (`string`, optional): لغة الرسائل.
- **Body:**
  - `payment_method` (`string`, **required**): مثال `"cash"`, `"paymob"`, إلخ.
  - `payment_method_id` (`uuid`, optional): معرف طريقة الدفع اليدوية.
  - `receipt` (`file`, optional): مطلوب كملف إذا تم إرسال `payment_method_id`.
  - `shiping` (`boolean | string | number`, optional): مثال `"boosta"` أو `"bosta"` أو `"true"` أو `false`.
  - `address_id` (`uuid`, optional): مطلوب إذا كان العميل مسجّل دخول.
  - `address` (`object`, optional): مطلوب في حالة الضيف (Guest Checkout):
    ```json
    {
      "city_id": "uuid",
      "zone_id": "uuid",
      "building_num": "12",
      "floor": "3",
      "address": "شارع عباس العقاد",
      "street": "عباس العقاد",
      "lat": 30.0561,
      "lng": 31.3301,
      "additional_data": "بجوار..."
    }
    ```
  - `customer_name`, `customer_phone` (مطلوبان للضيف)، `customer_whats_app`، `wallet_phone` (اختياري).
  - *(ملاحظة: لو أرسل الفرونت `shiping_price` يتم تجاهله تماماً ولا يؤثر على الحساب).*
- **Response (`201 Created`):**
  ```json
  {
    "success": true,
    "data": {
      "message": "Order placed successfully",
      "payment_url": null,
      "boosta_delivery": {
        "delivery_id": "...",
        "tracking_number": "..."
      },
      "order": {
        "id": "...",
        "order_number": "ORD-0001",
        "price": 500,
        "discount": 0,
        "tax": 0,
        "shiping_price": 60,
        "final_price": 560,
        "payment_method": "cash",
        "status": "pending",
        "shiping": "boosta",
        "shiping_status": "pickup_requested",
        "shipping_tracking_number": "..."
      }
    }
  }
  ```
- **أشهر أخطاء حساب شحن Bosta (`400` / `404`):**
  - `Boosta shipping is not configured` (`404`)
  - `Boosta shipping is currently disabled` (`400`)
  - `Store location (lat, lng) in settings is required for Boosta shipping` (`400`)
  - `Could not resolve pickup city from store settings (lat, lng) for Boosta shipping` (`400`)

---

## 3. Sub-Admin Products Filter by Category

- **Endpoint:** `GET /api/sub_admin/products`
- **Headers:**
  - `Authorization: Bearer <sub_admin_token>`
  - `x-subdomain: <tenant_subdomain>`
- **Query Params:**
  - `page` (`number`, optional, default: `1`)
  - `limit` (`number`, optional, default: `10`)
  - `lang` (`string`, optional): مثال `en` أو `ar`.
  - `category_id` (`uuid`, optional): عند إرساله يتم فلترة المنتجات بشرط:
    ```sql
    WHERE products.category_id = :category_id
       OR products.sub_category_id = :category_id
    ```
- **Example Request:**
  ```http
  GET /api/sub_admin/products?page=1&limit=10&lang=en&category_id=550e8400-e29b-41d4-a716-446655440000
  ```
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "products": [
        {
          "id": "...",
          "name": "Product Name",
          "category": { "id": "...", "name": "Electronics" },
          "sub_category": { "id": "..." },
          "price": "250.00",
          "stock": 10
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
