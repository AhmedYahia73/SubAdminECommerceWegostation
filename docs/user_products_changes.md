# User Storefront Products API Documentation & Changes

## شرح التعديلات (Changelog)

تم إجراء تعديلين رئيسيين في `src/controllers/user/products.ts` و`src/routes/user/products.ts` و`src/validators/user/products.ts`:

### 1. تعديل منطق إرجاع مفتاح `stock` في جميع APIs عرض المنتجات
تمت إضافة دالة `resolveVisibleStock(stock, stock_status, specific_stock)` وتطبيقها على كل المنتجات في:
- `getUserProducts` (`GET /api/user/products`)
- `getUserDiscountedProducts` (`GET /api/user/products/discounts`)
- `getUserFlashDiscountProducts` (`GET /api/user/products/flash-discounts`)
- `getUserProductById` (`GET /api/user/products/:id`)
- `getUserProductsByBrand` (`GET /api/user/products/brand/:brand_id`)
- `getUserBestSellerProducts` (`GET /api/user/products/best-seller`)
- `getUserFeaturedProducts` (`GET /api/user/products/product-featured`)

**قاعدة حساب `stock` (بنفس المفتاح `stock` بدون إضافة مفتاح جديد):**
- إذا كانت `stock_status == "show"`: يتم إرجاع `stock` الفعلي.
- إذا كانت `stock_status == "hide"`: **لا يتم إرسال مفتاح `stock` أصلاً** في كائن المنتج داخل الـ Response.
- إذا كانت `stock_status == "specific"`:
  - إذا كان `specific_stock > stock`: يتم إرجاع `stock`.
  - وإلا (`specific_stock <= stock`): يتم إرجاع `specific_stock`.

### 2. إضافة 2 APIs جديدين للمنتجات
1. `GET /api/user/products/best-seller`: يعرض أعلى **10** منتجات منشورة (`published = true`) مرتبة تنازلياً حسب `seller_count`، وبنفس تنسيق `getUserProducts`.
2. `GET /api/user/products/product-featured`: يعرض المنتجات المنشورة التي فيها `is_featured = true` مع دعم الـ Pagination، وبنفس تنسيق `getUserProducts`.

---

## Headers المشتركة لجميع Endpoints الخاصة بـ `user`

| Header | Required | Description |
| :--- | :---: | :--- |
| `x-subdomain` | Yes* | اسم الـ subdomain الخاص بالمتجر (مثل `ahmed`) — أو يُستخرج تلقائياً من الـ `Host` |

> ملاحظة: لا تتطلب مسارات `user/products` توكن مصادقة (`Authorization`) لأنها مسارات عامة للمتجر.

---

## 1. APIs الجديدة

### 1.1 Best Seller Products
- **Endpoint**: `GET /api/user/products/best-seller`
- **الشرح**: إرجاع قائمة بأكثر 10 منتجات مبيعاً (`published = true`) مرتبة تنازلياً حسب `seller_count`، مع تطبيق حساب الأسعار والضرائب والخصومات ومنطق عرض `stock`.

#### Params & Query Params
| Query | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `lang` | `string` | No | كود اللغة المطلوبة لاسم المنتج (مثل `ar` أو `en`) |

#### Body
لا يوجد.

#### Response (`200 OK`)
```json
{
  "products": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440010",
      "name": "هاتف ذكي",
      "image": "https://example.com/uploads/phone.png",
      "stock": 5,
      "price": 1000,
      "tax": 140,
      "discount": 100,
      "final_price": 1040
    }
  ]
}
```
> ملاحظة: في حال كان `stock_status == "hide"` للمنتج، فلن يظهر المفتاح `"stock"` في كائن هذا المنتج.

---

### 1.2 Featured Products
- **Endpoint**: `GET /api/user/products/product-featured`
- **الشرح**: إرجاع المنتجات المميزة (`published = true` و`is_featured = true`) مع دعم الـ Pagination بنفس تنسيق `getUserProducts`.

#### Params & Query Params
| Query | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `page` | `number (string digits)` | No | رقم الصفحة (الافتراضي `1`) |
| `limit` | `number (string digits)` | No | عدد العناصر في الصفحة (الافتراضي `10`) |
| `lang` | `string` | No | كود اللغة المطلوبة لاسم المنتج |

#### Body
لا يوجد.

#### Response (`200 OK`)
```json
{
  "products": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440011",
      "name": "ساعة ذكية",
      "image": "https://example.com/uploads/watch.png",
      "stock": 20,
      "price": 500,
      "tax": 70,
      "discount": 0,
      "final_price": 570
    }
  ],
  "pagination": {
    "total": 15,
    "page": 1,
    "limit": 10,
    "totalPages": 2
  }
}
```

---

## 2. APIs المحدّثة بمنطق `stock`

جميع المسارات التالية أصبحت تطبق نفس قاعدة `stock` (إظهار `stock` عند `show`، إخفاء المفتاح عند `hide`، إرجاع `min(stock, specific_stock)` عند `specific`):

### 2.1 Get User Products
- **Endpoint**: `GET /api/user/products`
- **Query Params**: `page` (اختياري)، `limit` (اختياري)، `lang` (اختياري)، `category_id` (UUID اختياري).
- **Body**: لا يوجد.
- **Response (`200 OK`)**: نفس بنية `product-featured` (`products` + `pagination`).

### 2.2 Get User Discounted Products
- **Endpoint**: `GET /api/user/products/discounts`
- **Query Params**: `page` (اختياري)، `limit` (اختياري)، `lang` (اختياري).
- **Body**: لا يوجد.
- **Response (`200 OK`)**: نفس بنية `product-featured` (`products` + `pagination`).

### 2.3 Get User Flash Discount Products
- **Endpoint**: `GET /api/user/products/flash-discounts`
- **Query Params**: `page` (اختياري)، `limit` (اختياري)، `lang` (اختياري).
- **Body**: لا يوجد.
- **Response (`200 OK`)**: نفس بنية `product-featured` (`products` + `pagination`).

### 2.4 Get User Product By ID
- **Endpoint**: `GET /api/user/products/:id`
- **Params**: `id` (UUID - مطلوب).
- **Query Params**: `lang` (اختياري).
- **Body**: لا يوجد.
- **Response (`200 OK`)**:
```json
{
  "product": {
    "id": "550e8400-e29b-41d4-a716-446655440010",
    "name": "هاتف ذكي",
    "image": "https://example.com/uploads/phone.png",
    "gallery": [
      "https://example.com/uploads/phone-1.png"
    ],
    "stock": 5,
    "price": 1000,
    "tax": 140,
    "discount": 100,
    "final_price": 1040,
    "attributes": [
      {
        "id": "attr-uuid",
        "name": "اللون",
        "values": [
          {
            "id": "val-uuid",
            "name": "أسود"
          }
        ]
      }
    ]
  }
}
```
> إذا كان `stock_status == "hide"` يتم حذف مفتاح `"stock"` من كائن `product`.

### 2.5 Get User Products By Brand
- **Endpoint**: `GET /api/user/products/brand/:brand_id`
- **Params**: `brand_id` (UUID - مطلوب).
- **Query Params**: `page` (اختياري)، `limit` (اختياري)، `lang` (اختياري).
- **Body**: لا يوجد.
- **Response (`200 OK`)**: يرجع `products` بالتفاصيل الكاملة (شاملة `category`, `brand`, `discount`, `flash_discount`, `tax`, `warranty`, `variants`, وغيرها) + `pagination`، مع تطبيق نفس قاعدة حذف أو تعديل مفتاح `stock` داخل كل منتج.
