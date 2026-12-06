# User Storefront APIs: Bundles, Cart & Checkout

توثيق التعديلات والـ APIs الخاصة بالمستخدم النهائي (`user`) في واجهة المتجر للـ Frontend.

---

## 1. Headers المطلوبة

| Header | Required | Description |
| --- | --- | --- |
| `x-subdomain` | Optional* | اسم الـ Subdomain الخاص بالمتجر (أو يُؤخذ تلقائياً من الـ host) |
| `Authorization` | Optional | `Bearer <customer_jwt_token>` — **غير مطلوب** في عرض الـ Bundles، واختياري في `cart` و `checkout` (للـ Guest يُستخدم `unique_key`) |
| `lang` | Optional | لغة العرض (`ar` أو `en`...)، أو كـ Query Param `?lang=ar` |

---

## 2. Bundles APIs (بدون Auth)

### 2.1 Get Active Bundles (Paginated)
`GET /api/user/products/bundles`

**Query Parameters:**
- `page` (optional, default: `1`)
- `limit` (optional, default: `10`)
- `lang` (optional)

**شروط الظهور (Server-side Filtering):**
- الباقة مفعلة (`bundles.status = true`).
- كل منتج داخل `bundle_items` إذا كان `related_stock = true`:
  - يجب أن يكون `products.stock > 0`.
  - وإذا كان العنصر محدداً له `values_ids`، يجب أن يكون `product_values.quantity > 0`.
  - إذا نفد مخزون أي عنصر (وهو `related_stock = true`)، لا تظهر الباقة في النتائج.

**حساب الضريبة (`tax_val`, `final_price`):**
- إذا كان للباقة `tax_id` مفعّل (`taxes.status = true`):
  - `type === "percentage"` -> `tax_val = price * (amount / 100)`
  - `type === "value"` -> `tax_val = amount`
- `final_price = price + tax_val`

**Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "bundles": [
      {
        "id": "bundle-uuid",
        "name": "باقة الصيف",
        "description": "وصف الباقة",
        "image": "https://store.example.com/uploads/uuid-main.png",
        "price": 450,
        "tax_val": 63,
        "final_price": 513,
        "bundle_items": [
          {
            "product": {
              "id": "prod-uuid",
              "name": "تيشيرت قطن"
            },
            "attributes": [
              {
                "id": "attr-uuid-1",
                "name": "اللون",
                "values": [
                  { "id": "val-uuid-1", "name": "أحمر" }
                ]
              },
              {
                "id": "attr-uuid-2",
                "name": "المقاس",
                "values": [
                  { "id": "val-uuid-2", "name": "L" }
                ]
              }
            ]
          }
        ]
      }
    ],
    "pagination": {
      "total": 5,
      "page": 1,
      "limit": 10,
      "totalPages": 1
    }
  }
}
```

---

### 2.2 Get Bundle By ID
`GET /api/user/products/bundles/:id?lang=ar`

**Path Params:**
- `id` (UUID, required)

**Response (`200 OK`):**
نفس الحقول السابقة مضافاً إليها `gallery` كروابط:
```json
{
  "success": true,
  "data": {
    "bundle": {
      "id": "bundle-uuid",
      "name": "باقة الصيف",
      "description": "وصف الباقة",
      "image": "https://store.example.com/uploads/uuid-main.png",
      "gallery": [
        "https://store.example.com/uploads/uuid-1.png",
        "https://store.example.com/uploads/uuid-2.png"
      ],
      "price": 450,
      "tax_val": 63,
      "final_price": 513,
      "bundle_items": [
        {
          "product": { "id": "prod-uuid", "name": "تيشيرت قطن" },
          "attributes": [
            {
              "id": "attr-uuid-1",
              "name": "اللون",
              "values": [{ "id": "val-uuid-1", "name": "أحمر" }]
            }
          ]
        }
      ]
    }
  }
}
```

**Error (`404 Not Found`):** إذا كانت الباقة غير موجودة أو غير مفعلة أو أحد منتجاتها (`related_stock = true`) نفد مخزونه.

---

## 3. Cart APIs (`/api/user/cart`)

> للـ Guest User بدون Token، أرسل `unique_key` في Query أو Body.

### 3.1 Get Cart
`GET /api/user/cart?lang=ar&unique_key=guest_123`

**سلوك التحديث التلقائي (24h Sync):**
- إذا مرّ **24 ساعة أو أكثر** على آخر تحديث للسلة (`order_cart.updated_at`):
  - يراجع السيرفر الأسعار والضرائب والخصومات الحالية لكل المنتجات والـ Bundles.
  - يزيل تلقائياً أي عنصر حُذف أو أُوقف أو نفد مخزونه (`related_stock = true` و `stock <= 0` / `quantity <= 0`).
  - يعيد حساب إجماليات `order_product` و `order_cart` قبل إرجاع النتيجة.

**Response (`200 OK`):**
- للمنتج العادي: `bundle` يكون `null`.
- للـ Bundle: `product_id` يكون `null` و `bundle` يرجع تفاصيل الباقة وعناصرها:
```json
{
  "success": true,
  "data": {
    "order_cart": {
      "id": "cart-uuid",
      "price": 650,
      "discount": 0,
      "tax": 91,
      "final_price": 741,
      "customer_id": null,
      "unique_key": "guest_123",
      "order_products": [
        {
          "id": "cart-item-uuid-1",
          "product_id": "prod-uuid",
          "bundle_id": null,
          "name": "حذاء رياضي",
          "image": "https://store.example.com/uploads/shoe.png",
          "quantity": 1,
          "price": 200,
          "discount": 0,
          "tax": 28,
          "final_price": 228,
          "value_ids": ["val-uuid"],
          "values": [{ "id": "val-uuid", "name": "42" }],
          "bundle": null
        },
        {
          "id": "cart-item-uuid-2",
          "product_id": null,
          "bundle_id": "bundle-uuid",
          "name": "باقة الصيف",
          "image": "https://store.example.com/uploads/bundle.png",
          "quantity": 1,
          "price": 450,
          "discount": 0,
          "tax": 63,
          "final_price": 513,
          "value_ids": [],
          "values": [],
          "bundle": {
            "id": "bundle-uuid",
            "name": "باقة الصيف",
            "bundle_items": [
              {
                "id": "bi-uuid-1",
                "product": { "id": "prod-uuid", "name": "تيشيرت قطن" },
                "values": [
                  { "id": "val-uuid-1", "name": "أحمر" },
                  { "id": "val-uuid-2", "name": "L" }
                ]
              }
            ]
          }
        }
      ]
    }
  }
}
```

---

### 3.2 Add to Cart
`POST /api/user/cart/items?lang=ar`

**Body (JSON) — أرسل إما `product_id` أو `bundle_id`:**

**لإضافة منتج:**
```json
{
  "product_id": "prod-uuid",
  "value_ids": ["val-uuid-1"],
  "quantity": 2,
  "unique_key": "guest_123"
}
```

**لإضافة Bundle:**
```json
{
  "bundle_id": "bundle-uuid",
  "quantity": 1,
  "unique_key": "guest_123"
}
```

**التحقق من المخزون (Stock Error):**
إذا كانت الكمية المطلوبة أكبر من المتاح وكان `products.related_stock = true`:
- يرجع **`400 Bad Request`** برسالة توضح المنتج والـ `values` والكمية المتاحة:
```json
{
  "success": false,
  "message": "Insufficient stock for \"تيشيرت قطن\" (أحمر, L). Available: 2, Requested: 5"
}
```

---

### 3.3 Update Cart Item
`PUT /api/user/cart/items/:id?lang=ar&unique_key=guest_123`

**Body (JSON):**
```json
{
  "quantity": 3,
  "unique_key": "guest_123"
}
```
- يعمل لكل من المنتجات والـ Bundles (مع نفس التحقق من المخزون وإعادة حساب السعر والضريبة × `quantity`).

---

## 4. Checkout API (`/api/user/checkout`)

`POST /api/user/checkout?lang=ar`

### السلوك الجديد عند Checkout:
1. **مزامنة الأسعار والتوفر تلقائياً قبل التنفيذ:**
   - يراجع السيرفر السلة مقابل الأسعار والضرائب والخصومات الحالية والمخزون.
   - **إذا تغير إجمالي السلة أو تم حذف عنصر غير متاح (`syncResult.changed === true`):**
     - السلة يتم تحديثها وحفظها في قاعدة البيانات فوراً بالأسعار الجديدة.
     - يرجع **`400 Bad Request`** لتنبيه المستخدم:
       ```json
       {
         "success": false,
         "message": "Prices or availability have changed (previous total: 500.00, new total: 550.00). Your cart has been updated; please refresh your cart and try checkout again."
       }
       ```
     - **ما يجب أن يفعله الـ Frontend عند هذا الخطأ:**
       1. عرض رسالة التنبيه للمستخدم.
       2. استدعاء `GET /api/user/cart` لتحديث واجهة السلة بالأسعار الجديدة.
       3. السماح للمستخدم بالضغط على Checkout مرة أخرى لتنفيذ الطلب بالأسعار المحدثة.
2. **التحقق من الكميات وسحب المخزون:**
   - يتحقق من كفاية المخزون لكل منتج (أو عناصر الـ Bundle) عند `related_stock = true`، ويرجع `400` بتفاصيل المنتج والـ `values` والكمية المتاحة عند النقص.
   - يحفظ `bundle_id` في `order_items` لعناصر الـ Bundle.
   - يخصم الكميات المباعة من `products.stock` ومن `product_values.quantity`.

---

## 5. ملخص التعديلات (Frontend Action Checklist)
- إضافة صفحة/قسم **Bundles** باستخدام `GET /api/user/products/bundles` و `GET /api/user/products/bundles/:id`.
- تحديث `POST /api/user/cart/items` ليدعم إرسال `bundle_id` بجانب `product_id`.
- تحديث عرض السلة (`GET /api/user/cart`) للتعامل مع عناصر الـ `bundle` عندما يكون `item.bundle !== null`.
- في صفحة **Checkout**: التعامل مع خطأ تغيير الأسعار (`Prices or availability have changed...`) بإعادة استدعاء `GET /api/user/cart` ثم إعادة إرسال `checkout`.
