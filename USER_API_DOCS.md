# توثيق APIs واجهة المستخدم والمتجر (User / Storefront) — الشرح الكامل والـ Real-Time

> يوثّق هذا الملف جميع مسارات واجهة المتجر للعملاء والضيوف تحت البادئة **`/api/user`**، بما في ذلك التسجيل وتسجيل الدخول (`Signup / Login`)، التصنيفات والعلامات التجارية والمنتجات والخصومات، الثيم والسكاشن، السلة (`OrderCart / OrderProduct`)، إتمام الطلب (`Checkout`)، وما يترتب عليه في الـ Real-Time.

---

## فهرس المحتويات

1. [نظرة عامة والـ Headers المشتركة](#1-نظرة-عامة-والـ-headers-المشتركة)
2. [آلية حساب الأسعار والضرائب والخصومات](#2-آلية-حساب-الأسعار-والضرائب-والخصومات)
3. [حساب العميل (`Signup & Login`)](#3-حساب-العميل-signup--login)
4. [العلامات التجارية والتصنيفات والثيم والسكاشن](#4-العلامات-التجارية-والتصنيفات-والثيم-والسكاشن)
5. [المنتجات والمتغيرات (`Products & Variants`)](#5-المنتجات-والمتغيرات-products--variants)
6. [السلة (`OrderCart` & `OrderProduct` CRUD)](#6-السلة-ordercart--orderproduct-crud)
7. [عناوين العميل (`Customer Addresses CRUD`)](#7-عناوين-العميل-customer-addresses-crud)
8. [إتمام الطلب (`Checkout`) وأحداث الـ Real-Time](#8-إتمام-الطلب-checkout-وأحداث-الـ-real-time)

---

## 1. نظرة عامة والـ Headers المشتركة

- **Base Prefix**: `/api/user`
- جميع مسارات `/api/user/*` تمر عبر `tenantMiddleware` لتحديد قاعدة بيانات المتجر من الـ `subdomain`.
- **لا تتطلب Token** للتصفح، ولا للـ Guest Cart / Guest Checkout (تعتمد على `unique_key` عند غياب التوكن).
- عند تمرير `Authorization: Bearer <customer_token>` في السلة أو الـ Checkout، يعمل الـ API بوضع العميل المسجّل (`customer_id = auth.id`).

### الـ Headers المدعومة

| Header | إلزامي؟ | الوصف | مثال |
|---|---|---|---|
| `x-subdomain` | نعم | النطاق الفرعي للمتجر (أو `?subdomain=` أو Hostname مثل `zara.wegostores.com`). | `x-subdomain: ahmed` |
| `Authorization` | اختياري (مطلوب فقط لوضع العميل المسجّل في `cart` و`checkout`) | توكن العميل الناتج عن `/api/user/auth/login` أو `/api/user/auth/signup`. | `Authorization: Bearer eyJhbGci...` |
| `lang` | اختياري | لغة الترجمة المطلوبة (يُقرأ من `?lang=` أو Header `lang` أو Body `lang`، والافتراضي `"ar"` مع fallback لأول لغة متاحة). | `lang: en` |
| `x-unique-key` | اختياري للضيف | مفتاح الجلسة للضيف في `cart` و`checkout` (بديل عن تمرير `unique_key` في الـ Query أو Body). | `x-unique-key: guest-123` |
| `Content-Type` | حسب الطلب | `application/json` أو `multipart/form-data` (في `signup` عند رفع `image` وفي `checkout` عند رفع `receipt`). | `application/json` |

### تنسيق الاستجابات والأخطاء القياسي
- **النجاح**: `{ "success": true, "data": { ... } }`
- **الخطأ**: `{ "success": false, "error": { "code": 400, "message": "...", "details": [...] } }`

---

## 2. آلية حساب الأسعار والضرائب والخصومات

تُحسب جميع الأسعار في السيرفر (في عرض المنتجات، المتغيرات، السلة، والـ Checkout) وفق الترتيب التالي:

1. **`price`**:
   - في قوائم وتفاصيل المنتجات: من `products.price`.
   - في متغيرات المنتج (`productValues`) أو عنصر السلة عند إرسال `value_ids`: من `product_values.price`؛ وإذا لم تُرسل `value_ids` فمن `products.price`.
2. **`tax`** (حسب `product.tax_id` بشرط `tax.status = true`):
   - إذا كان `type == "percentage"`: `tax = price * (amount / 100)`
   - إذا كان `type == "value"`: `tax = amount`
   - إذا لم يكن هناك ضريبة نشطة: `tax = 0`
3. **`discount`** (يُحسب على `price + tax`):
   - **الأولوية لـ `flashDiscounts`** (من `product.flash_discount_id`) بشرط: `status = true` و`now` بين `start_date` و`end_date`:
     - `percentage`: `(price + tax) * (amount / 100)`
     - `value`: `amount`
   - **إذا لم يوجد Flash Discount نشط**، يُفحص **`discounts`** (من `product.discount_id`) بشرط `status = true`:
     - `percentage`: `(price + tax) * (amount / 100)`
     - `value`: `amount`
   - وإلا `discount = 0`.
4. **`final_price`**:
   - `final_price = max(0, price + tax - discount)` (مقرّبة لأقرب منزلتين عشريتين).

---

## 3. حساب العميل (`Signup & Login`)

### 3.1 تسجيل حساب جديد للعميل (Signup)
`POST /api/user/auth/signup`

- **Headers**: `x-subdomain`، و`Content-Type: application/json` أو `multipart/form-data` (عند رفع صورة).
- **Body**:

| الحقل | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `name` | string | **نعم** | اسم العميل |
| `phone` | string | **نعم** | رقم الهاتف (فريد) |
| `email` | string (email) | **نعم** | البريد الإلكتروني (فريد) |
| `password` | string (min 6) | **نعم** | كلمة المرور |
| `image` | file أو URL | لا | صورة شخصية اختيارية |

- **Response (`201 Created`)**:
```json
{
  "success": true,
  "data": {
    "message": "Customer registered successfully",
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "customer": {
      "id": "uuid-customer",
      "name": "Ahmed Ali",
      "phone": "+201012345678",
      "email": "ahmed@example.com",
      "image": null
    }
  }
}
```

---

### 3.2 تسجيل دخول العميل (Login)
`POST /api/user/auth/login`

- **Headers**: `x-subdomain`, `Content-Type: application/json`
- **Body**:

| الحقل | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `email` | string (email) | **نعم** | البريد الإلكتروني للعميل |
| `password` | string | **نعم** | كلمة المرور |

- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "message": "Customer login successful",
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "customer": {
      "id": "uuid-customer",
      "name": "Ahmed Ali",
      "phone": "+201012345678",
      "email": "ahmed@example.com",
      "image": null
    }
  }
}
```
> استخدم `token` الناتج في Header `Authorization: Bearer <token>` عند استدعاء `/api/user/cart` و`/api/user/checkout`.

---

## 4. العلامات التجارية والتصنيفات والثيم والسكاشن

### 4.1 جلب العلامات التجارية (`Brands`)
`GET /api/user/brands`

- **Headers**: `x-subdomain`
- **Query Params**: `page` (افتراضي `1`), `limit` (افتراضي `10`), `lang` (اختياري)
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "brands": [
      {
        "id": "uuid-brand",
        "name": "Apple",
        "logo": "https://wegostores.com/uploads/apple.png"
      }
    ],
    "pagination": { "total": 10, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

---

### 4.2 جلب التصنيفات (`Categories`)
`GET /api/user/categories`

- **Headers**: `x-subdomain`
- **Query Params**: `page` (افتراضي `1`), `limit` (افتراضي `10`), `lang` (اختياري، مثل `ar` أو `en`)
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "categories": [
      {
        "id": "uuid-cat",
        "name": "Electronics",
        "category_id": null,
        "order_number": 1,
        "banner": "https://wegostores.com/uploads/banner.png",
        "icon": "https://wegostores.com/uploads/icon.png",
        "cover_image": null
      }
    ],
    "pagination": { "total": 5, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

---

### 4.3 جلب الثيم الأول (`First Theme`)
`GET /api/user/theme`

- **Headers**: `x-subdomain`
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "theme": {
      "id": "uuid-theme",
      "name": "Modern Theme"
    }
  }
}
```

---

### 4.4 جلب السكاشن المفعّلة (`Sections where status = true`)
`GET /api/user/sections`

- **Headers**: `x-subdomain`
- **Query Params**: `page` (افتراضي `1`), `limit` (افتراضي `10`)
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "sections": [
      {
        "id": "uuid-section",
        "name": "hero_slider",
        "data": [
          { "title": "Summer Sale", "image": "https://wegostores.com/uploads/hero.png" }
        ],
        "status": true
      }
    ],
    "pagination": { "total": 4, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

---

### 4.5 جلب المدن النشطة (`Cities where status = true` — بدون Pagination)
`GET /api/user/cities`

- **Headers**: `x-subdomain`
- **Query Params**: `lang` (اختياري، مثل `ar` أو `en`)
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "cities": [
      {
        "id": "uuid-city",
        "name": "القاهرة"
      }
    ]
  }
}
```

---

### 4.6 جلب المناطق النشطة (`Zones where status = true` — مع فلتر بالمدينة وبدون Pagination)
`GET /api/user/zones`

- **Headers**: `x-subdomain`
- **Query Params**:
  - `city_id` (UUID اختياري — لفلترة المناطق التابعة لمدينة محددة)
  - `lang` (اختياري، مثل `ar` أو `en`)
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "zones": [
      {
        "id": "uuid-zone",
        "name": "مدينة نصر"
      }
    ]
  }
}
```

---

### 4.7 جلب طرق الدفع النشطة (`Payment Methods where status = true` — بدون Pagination)
`GET /api/user/payment_methods`

- **Headers**: `x-subdomain`
- **Query Params**: `lang` (اختياري لترجمة `name` و`description`)
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "payment_methods": [
      {
        "id": "uuid-pm",
        "name": "Smart Wallets",
        "description": "Fast transfer via mobile wallets",
        "icon": "https://wegostores.com/uploads/wallets.png"
      }
    ]
  }
}
```

---

## 5. المنتجات والمتغيرات (`Products & Variants`)

> جميع مسارات المنتجات التالية تُرجع فقط المنتجات المنشورة (`published = true`).

### 5.1 جلب المنتجات (مع فلتر اختياري بالتصنيف)
`GET /api/user/products`

- **Headers**: `x-subdomain`
- **Query Params**:
  - `category_id` (UUID اختياري — يطابق `category_id` أو `sub_category_id`)
  - `page` (افتراضي `1`), `limit` (افتراضي `10`), `lang` (اختياري)
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "products": [
      {
        "id": "uuid-product",
        "name": "iPhone 15 Pro",
        "image": "https://wegostores.com/uploads/iphone.png",
        "price": 1000,
        "tax": 140,
        "discount": 114,
        "final_price": 1026
      }
    ],
    "pagination": { "total": 15, "page": 1, "limit": 10, "totalPages": 2 }
  }
}
```

---

### 5.2 جلب المنتجات التي لها خصم نشط (`discount_id` و`discount.status = true`)
`GET /api/user/products/discounts`

- **Headers**: `x-subdomain`
- **Query Params**: `page` (افتراضي `1`), `limit` (افتراضي `10`), `lang` (اختياري)
- **Response (`200 OK`)**: نفس شكل `GET /api/user/products` مع `pagination`.

---

### 5.3 جلب المنتجات التي لها Flash Discount نشط الآن
`GET /api/user/products/flash-discounts`

- **الشرط**: `flash_discount_id IS NOT NULL` و`flash_discount.status = true` و`now` بين `start_date` و`end_date`.
- **Headers**: `x-subdomain`
- **Query Params**: `page` (افتراضي `1`), `limit` (افتراضي `10`), `lang` (اختياري)
- **Response (`200 OK`)**: نفس شكل `GET /api/user/products` مع `pagination`.

---

### 5.4 جلب تفاصيل منتج بالـ ID مع الخصائص والقيم
`GET /api/user/products/:id`

- **Headers**: `x-subdomain`
- **Path Params**: `id` (UUID — **نعم**)
- **Query Params**: `lang` (اختياري)
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "product": {
      "id": "uuid-product",
      "name": "iPhone 15 Pro",
      "image": "https://wegostores.com/uploads/iphone.png",
      "gallery": [
        "https://wegostores.com/uploads/side.png",
        "https://wegostores.com/uploads/back.png"
      ],
      "price": 1000,
      "tax": 140,
      "discount": 114,
      "final_price": 1026,
      "attributes": [
        {
          "id": "uuid-attr-color",
          "name": "Color",
          "values": [
            { "id": "uuid-val-black", "name": "Black" },
            { "id": "uuid-val-blue", "name": "Blue" }
          ]
        }
      ]
    }
  }
}
```

---

### 5.5 جلب بيانات وسعر متغير المنتج (`ProductValues`)
`POST /api/user/products/variant`

- **Headers**: `x-subdomain`, `Content-Type: application/json`
- **Query Params**: `lang` (اختياري)
- **Body**:
```json
{
  "product_id": "uuid-product",
  "value_ids": ["uuid-val-black", "uuid-val-256gb"]
}
```
> **ملاحظة**: مطابقة `value_ids` مستقلة عن ترتيب العناصر داخل المصفوفة.

- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "variant": {
      "id": "uuid-product-value",
      "quantity": 25,
      "image": "https://wegostores.com/uploads/ip15_black.jpg",
      "price": 62000,
      "tax": 8680,
      "discount": 7068,
      "final_price": 63612,
      "values": [
        { "id": "uuid-val-black", "name": "Black" },
        { "id": "uuid-val-256gb", "name": "256GB" }
      ]
    }
  }
}
```

---

### 5.6 جلب المنتجات حسب العلامة التجارية (`Filter by Brand`)
`GET /api/user/products/brand/:brand_id`

> يعرض بيانات المنتجات بنفس تنسيق لوحة التحكم (`sub_admin/products`) شاملاً العلاقات والمتغيرات (`variants`) مع ترجمة حسب `lang`.

- **Headers**: `x-subdomain`
- **Path Params**: `brand_id` (UUID — **نعم**)
- **Query Params**: `page` (افتراضي `1`), `limit` (افتراضي `10`), `lang` (اختياري)
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "products": [
      {
        "id": "uuid-product",
        "name": "Apple iPhone 15 Pro Max",
        "names": { "ar": "آبل آيفون 15 برو ماكس", "en": "Apple iPhone 15 Pro Max" },
        "description": "Titanium design...",
        "descriptions": { "ar": "...", "en": "..." },
        "category": { "id": "uuid-cat", "name": "Electronics" },
        "sub_category": { "id": "uuid-subcat" },
        "brand": { "id": "uuid-brand", "name": "Apple" },
        "discount": { "id": "uuid-discount", "name": "Welcome 10%" },
        "flash_discount": null,
        "tax": { "id": "uuid-tax", "name": "VAT 14%" },
        "warranty": { "id": "uuid-warranty", "name": "1 Year Warranty" },
        "warrantly_note": "...",
        "today_deal": true,
        "free_shipping": true,
        "shipping_days": 2,
        "stock": 25,
        "price": "62000.00",
        "image": "https://wegostores.com/uploads/iphone.jpg",
        "gallery": ["https://wegostores.com/uploads/side.jpg"],
        "published": true,
        "variants": [
          {
            "id": "uuid-variant",
            "product_id": "uuid-product",
            "value_ids": ["uuid-val-1", "uuid-val-2"],
            "sku": "IP15PM-BLK-256",
            "quantity": 25,
            "image": "https://wegostores.com/uploads/ip15_black.jpg",
            "price": "62000.00"
          }
        ],
        "createdAt": "2026-11-30T09:00:00.000Z",
        "updatedAt": "2026-11-30T09:00:00.000Z"
      }
    ],
    "pagination": { "total": 5, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

---

## 6. السلة (`OrderCart` & `OrderProduct` CRUD)

تعمل جميع مسارات `/api/user/cart` عبر `optionalAuth`:
- **مع Auth (`Authorization: Bearer <token>`)**: يتعامل السيرفر مع السلة المرتبطة بـ `customer_id = auth.id`.
- **بدون Auth (Guest)**: **يجب إرسال `unique_key`** (في Query أو Body أو Header `x-unique-key`)، ويتعامل السيرفر مع السلة حيث `order_cart.unique_key = unique_key`.
- **الحسابات في Add وUpdate**: تُحسب بالكامل في السيرفر (`OrderProduct`: `price` من `productValues` لو أُرسلت `value_ids` وإلا من `Product`، ثم `tax` و`discount` و`final_price`، وتُجمع كلها في `OrderCart`).

---

### 6.1 جلب السلة (`Fetch Cart`)
`GET /api/user/cart`

- **Headers**: `x-subdomain` (و`Authorization: Bearer <token>` للعميل، أو `x-unique-key` للضيف)
- **Query Params**:
  - `unique_key` (مطلوب للضيف إذا لم يُرسل في Header)
  - `lang` (اختياري لترجمة `name` و`values[].name`)
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "order_cart": {
      "id": "uuid-cart",
      "price": 2000,
      "discount": 228,
      "tax": 280,
      "final_price": 2052,
      "customer_id": "uuid-customer-or-null",
      "unique_key": "guest-123-or-null",
      "order_products": [
        {
          "id": "uuid-order-product",
          "product_id": "uuid-product",
          "name": "iPhone 15 Pro",
          "image": "https://wegostores.com/uploads/iphone.png",
          "quantity": 2,
          "price": 2000,
          "discount": 228,
          "tax": 280,
          "final_price": 2052,
          "value_ids": ["uuid-val-black"],
          "values": [
            { "id": "uuid-val-black", "name": "Black" }
          ]
        }
      ]
    }
  }
}
```
> إذا لم توجد سلة بعد، يرجع `"order_cart": null`.

---

### 6.2 إضافة منتج للسلة (`Add Item`)
`POST /api/user/cart/items`

- **Headers**: `x-subdomain`, `Content-Type: application/json` (+ `Authorization` أو `unique_key`)
- **Query Params**: `lang` (اختياري)
- **Body**:

| الحقل | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `product_id` | UUID | **نعم** | معرف المنتج |
| `value_ids` | UUID[] | لا (افتراضي `[]`) | معرفات القيم المختارة؛ إذا كانت فارغة يُستخدم `products.price` |
| `quantity` | integer >= 1 | لا (افتراضي `1`) | الكمية (إذا وُجد نفس المنتج بنفس الـ `value_ids` تُجمع الكمية) |
| `unique_key` | string | مطلوب بدون Auth | مفتاح الضيف (إذا لم يُرسل في Query/Header) |

- **Response (`201 Created`)**: نفس هيكل `GET /api/user/cart`.

---

### 6.3 تعديل عنصر في السلة (`Update Item`)
`PUT /api/user/cart/items/:id`

- **Headers**: `x-subdomain`, `Content-Type: application/json` (+ `Authorization` أو `unique_key`)
- **Path Params**: `id` (UUID لـ `order_product` — **نعم**)
- **Query Params**: `unique_key` (للضيف)، `lang` (اختياري)
- **Body** (واحد على الأقل من `quantity` أو `value_ids` مطلوب):
```json
{
  "quantity": 3,
  "value_ids": ["uuid-val-blue"],
  "unique_key": "guest-123"
}
```
- **Response (`200 OK`)**: نفس هيكل `GET /api/user/cart` بعد إعادة الحساب في السيرفر.

---

### 6.4 حذف عنصر من السلة (`Delete Item`)
`DELETE /api/user/cart/items/:id`

- **Headers**: `x-subdomain` (+ `Authorization` أو `unique_key`)
- **Path Params**: `id` (UUID لـ `order_product` — **نعم**)
- **Query Params**: `unique_key` (مطلوب بدون Auth)، `lang` (اختياري)
- **Response (`200 OK`)**: نفس هيكل `GET /api/user/cart` بعد حذف العنصر وإعادة حساب المجاميع.

---

### 6.5 مسح السلة بالكامل (`Delete Cart`)
`DELETE /api/user/cart`

- **Headers**: `x-subdomain` (+ `Authorization` أو `unique_key`)
- **Query Params**: `unique_key` (مطلوب بدون Auth)
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "message": "Order cart deleted successfully"
  }
}
```

---

## 7. عناوين العميل (`Customer Addresses CRUD`)

> جميع مسارات `/api/user/addresses` تتطلب تسجيل دخول العميل (`Authorization: Bearer <customer_token>`)، وترتبط تلقائياً بـ `customer_id = auth.id`.

### 7.1 جلب عناوين العميل (مع Pagination)
`GET /api/user/addresses`

- **Headers**: `x-subdomain` (**نعم**), `Authorization: Bearer <customer_token>` (**نعم**)
- **Query Params**: `page` (افتراضي `1`), `limit` (افتراضي `10`), `lang` (اختياري لترجمة `city.name` و`zone.name`)
- **Response (`200 OK`)** (يرجع الحقول التالية فقط دون زيادة):
```json
{
  "success": true,
  "data": {
    "addresses": [
      {
        "id": "uuid-address",
        "city": { "id": "uuid-city", "name": "Cairo" },
        "zone": { "id": "uuid-zone", "name": "Nasr City" },
        "building_num": "14",
        "floor": "3",
        "address": "14 Abbas El Akkad St",
        "street": "Abbas El Akkad",
        "additional_data": "Near City Stars",
        "lat": "30.05610000",
        "lng": "31.34120000",
        "map_url": "https://www.google.com/maps/search/?api=1&query=30.05610000,31.34120000"
      }
    ],
    "pagination": { "total": 2, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

### 7.2 جلب عنوان محدد بالـ ID
`GET /api/user/addresses/:id`

- **Headers**: `x-subdomain`, `Authorization: Bearer <customer_token>`
- **Path Params**: `id` (UUID — **نعم**)
- **Query Params**: `lang` (اختياري)
- **Response (`200 OK`)**: `{ "success": true, "data": { "address": { ... } } }`

### 7.3 إضافة عنوان جديد
`POST /api/user/addresses`

- **Headers**: `x-subdomain`, `Authorization: Bearer <customer_token>`, `Content-Type: application/json`
- **Body**:
  - `city_id` (UUID — **نعم**)
  - `zone_id` (UUID — **نعم**)
  - `address` (string — **نعم**)
  - `building_num`, `floor`, `street`, `additional_data`, `lat`, `lng` (اختيارية / nullable)
- **Response (`201 Created`)**: `{ "success": true, "data": { "message": "Address created successfully", "address": { ... } } }`

### 7.4 تعديل عنوان
`PUT /api/user/addresses/:id`

- **Headers**: `x-subdomain`, `Authorization: Bearer <customer_token>`, `Content-Type: application/json`
- **Path Params**: `id` (UUID — **نعم**)
- **Body**: أي من الحقول السابقة (`city_id`, `zone_id`, `building_num`, `floor`, `address`, `street`, `additional_data`, `lat`, `lng`) اختيارية.
- **Response (`200 OK`)**: `{ "success": true, "data": { "message": "Address updated successfully", "address": { ... } } }`

### 7.5 حذف عنوان
`DELETE /api/user/addresses/:id`

- **Headers**: `x-subdomain`, `Authorization: Bearer <customer_token>`
- **Path Params**: `id` (UUID — **نعم**)
- **Response (`200 OK`)**: `{ "success": true, "data": { "message": "Address deleted successfully" } }`
> ملاحظة: لا يمكن حذف عنوان مرتبط بطلب قائم (`orders.address_id`).

---

## 8. إتمام الطلب (`Checkout`) وأحداث الـ Real-Time

`POST /api/user/checkout`

- **Headers**:
  - `x-subdomain` (**نعم**)
  - `Authorization: Bearer <customer_token>` (للعميل المسجل)، أو `unique_key` (للضيف عبر Body / Query / Header `x-unique-key`)
  - `Content-Type`: `multipart/form-data` (مطلوب عند إرفاق ملف `receipt` مع `payment_method_id`) أو `application/json` (مثل الدفع `cash`).

### حقول الـ Body

| الحقل | النوع | إلزامي؟ | القواعد والتفاصيل |
|---|---|---|---|
| `payment_method` | string | **نعم** | مثل `"cash"` أو `"manuel"` أو اسم وسيلة الدفع. |
| `payment_method_id` | UUID | لا | اختياري؛ إذا أُرسل يُشترط رفع ملف في `receipt`. |
| `receipt` | File (image) | **نعم إذا وُجد `payment_method_id`** | يُرسل كـ file في `multipart/form-data`. |
| `shiping` | boolean / string / number | لا | اختياري؛ إذا كانت له قيمة غير فارغة (`true` أو نص غير `"false"`/`"0"`) يصبح `shiping_price` إجبارياً. |
| `shiping_price` | number >= 0 | **نعم إذا لـ `shiping` قيمة** | قيمة الشحن؛ وتُضاف إلى `final_price` للطلب. |
| `address_id` | UUID | **نعم إذا مع Auth** | يجب أن يكون تابعاً للعميل `customer_id = auth.id`. |
| `address` | object (أو JSON string في `form-data`) | **نعم إذا بدون Auth** | يحتوي على الحقول الإلزامية: `city_id`, `zone_id`, `building_num`, `floor`, `address`, `street`, `lat`, `lng`، والحقل الاختياري: `additional_data`. |
| `customer_name` | string | **نعم إذا بدون Auth** | مع Auth يُخزّن `null` تلقائياً (يُؤخذ من `customer_id`). |
| `customer_phone` | string | **نعم إذا بدون Auth** | مع Auth يُخزّن `null` تلقائياً (يُؤخذ من `customer_id`). |
| `unique_key` | string | **نعم إذا بدون Auth** | لجلب سلة الضيف وتحويلها إلى الطلب. |

### منطق الحالة والحساب في السيرفر
- **حالة الطلب (`status`)**:
  - `"pending"` إذا كان `payment_method_id` موجوداً **أو** `payment_method == "cash"`.
  - `"faild"` في غير ذلك.
- **`is_guest`**: `true` بدون Auth، و`false` مع Auth.
- **حساب المجاميع**:
  - تُنسخ جميع عناصر `OrderProduct` من السلة إلى `OrderItems`.
  - `Order.price = sum(OrderItems.price)`
  - `Order.discount = sum(OrderItems.discount)`
  - `Order.tax = sum(OrderItems.tax)`
  - `Order.final_price = sum(OrderItems.final_price) + shiping_price`
- بعد إنشاء الطلب تُحذف `OrderCart` تلقائياً.

### مثال Body للضيف (`multipart/form-data` مع `receipt`)
- `payment_method`: `"manuel"`
- `payment_method_id`: `"uuid-pm"`
- `receipt`: *(ملف صورة الإيصال)*
- `shiping`: `"standard"`
- `shiping_price`: `50`
- `unique_key`: `"guest-123"`
- `customer_name`: `"Ahmed Ali"`
- `customer_phone`: `"+201012345678"`
- `address`:
```json
{"city_id":"uuid-city","zone_id":"uuid-zone","building_num":"14","floor":"3","address":"14 Abbas El Akkad","street":"Abbas El Akkad","lat":30.0561,"lng":31.3412,"additional_data":"Near Mall"}
```

### مثال Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "message": "Order placed successfully",
    "order": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "price": 1000,
      "discount": 114,
      "tax": 140,
      "final_price": 1076,
      "shiping_price": 50,
      "payment_method_id": "uuid-pm",
      "payment_method": "manuel",
      "customer_name": "Ahmed Ali",
      "customer_phone": "+201012345678",
      "customer_id": null,
      "address_id": "uuid-new-address",
      "receipt": "https://wegostores.com/uploads/abc123.png",
      "status": "pending",
      "is_guest": true,
      "shiping": "standard"
    }
  }
}
```

### ما الذي يحدث في الـ Real-Time عند الـ Checkout؟
- لا يحتاج فرونت إند العميل (User Storefront) إلى فتح اتصال Socket.IO لاستقبال أحداث Checkout؛ السيرفر نفسه يقوم بعد نجاح `POST /api/user/checkout` بـ:
  1. حفظ سجل في جدول `notifications` (`is_read = false`).
  2. إرسال حدث **`new_order`** وحدَث **`new_notification`** عبر Socket.IO إلى غرفة لوحة تحكم الأدمن الخاصة بالمتجر:
     - **Room / Channel**: `tenant:<subdomain>:admin`
     - **Events**: `new_order`, `new_notification`
  - *(تفاصيل الاستقبال والـ Payload في لوحة التحكم موثّقة بالكامل في `ADMIN_API_DOCS.md` القسم 6).*
