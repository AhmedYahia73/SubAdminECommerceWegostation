# توثيق تعديلات الـ Sub-Admin APIs (المنتجات - Products)

## ملخص التعديلات (Summary of Changes)
تم إضافة 6 حقول جديدة لجدول المنتجات (`products`) وتحديث Endpoints الـ Sub-Admin الخاصة بالمنتجات:

| الحقل | النوع | القيمة الافتراضية | الإلزامية في Create / Update | الوصف |
| :--- | :--- | :--- | :--- | :--- |
| `seller_count` | `number` (int >= 0) | `0` | **مطلوب (Required)** | عدد مرات البيع / البائعين |
| `is_featured` | `boolean` | `false` | **مطلوب (Required)** | هل المنتج مميز أم لا |
| `recomm_products_ids` | `string[]` (UUID[]) | `[]` | **اختياري (Optional)** | مصفوفة IDs لمنتجات مقترحة (يجب أن تكون موجودة في جدول `products`) |
| `related_stock` | `boolean` | `true` | **مطلوب (Required)** | هل يتم ربط الطلب بالتحقق من المخزون أم لا |
| `stock_status` | `"show" \| "hide" \| "specific"` | `"show"` | **مطلوب (Required)** | حالة عرض المخزون |
| `specific_stock` | `number \| null` | `null` | **مطلوب > 0 فقط إذا كان `stock_status === "specific"`**، وغير مطلوب في `"show"` أو `"hide"` | رقم المخزون المخصص للعرض |

---

## Headers المشتركة
| Header | القيمة | مطلوب؟ | الوصف |
| :--- | :--- | :--- | :--- |
| `Authorization` | `Bearer <admin_token>` | نعم | توكن الأدمن (`checkOnlyAdmin`) |
| `x-subdomain` | `<tenant_subdomain>` | نعم (أو من الدومين الفرعي) | لتحديد التينانت |
| `Content-Type` | `application/json` أو `multipart/form-data` | نعم (في POST / PUT) | حسب طريقة رفع الصور |

---

## 1. إنشاء منتج جديد (Create Product)
- **Method & Endpoint:** `POST /api/sub_admin/products`

### Body (JSON أو `multipart/form-data`)
```json
{
  "name": { "ar": "تيشيرت قطن", "en": "Cotton T-Shirt" },
  "description": { "ar": "وصف المنتج", "en": "Product description" },
  "category_id": "11111111-1111-1111-1111-111111111111",
  "sub_category_id": null,
  "brand_id": null,
  "discount_id": null,
  "flash_discount_id": null,
  "tax_id": null,
  "warrantly_id": null,
  "warrantly_note": null,
  "today_deal": false,
  "free_shipping": false,
  "shipping_days": 2,
  "stock": 50,
  "price": 250,
  "published": true,
  "seller_count": 0,
  "is_featured": true,
  "recomm_products_ids": [
    "22222222-2222-2222-2222-222222222222",
    "33333333-3333-3333-3333-333333333333"
  ],
  "related_stock": true,
  "stock_status": "specific",
  "specific_stock": 10,
  "image": "https://example.com/uploads/main.jpg",
  "gallery": ["https://example.com/uploads/g1.jpg"],
  "product_values": [
    {
      "value_ids": ["44444444-4444-4444-4444-444444444444"],
      "sku": "12345678",
      "quantity": 15,
      "price": 270,
      "image": null
    }
  ]
}
```

### ملاحظات Validation
- `seller_count`: مطلوب (`int >= 0`).
- `is_featured`: مطلوب (`boolean`).
- `related_stock`: مطلوب (`boolean`).
- `stock_status`: مطلوب، ويجب أن يكون أحد القيم: `"show"` أو `"hide"` أو `"specific"`.
- `specific_stock`:
  - لو `stock_status === "specific"` -> **مطلوب ويجب أن يكون > 0**.
  - لو `stock_status === "show"` أو `"hide"` -> **غير مطلوب** (ويتم حفظه `null`).
- `recomm_products_ids`: غير مطلوب، ولو تم إرساله يتم التحقق من وجود جميع الـ IDs في جدول `products`.

### Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "message": "Product created successfully",
    "id": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
  }
}
```

### Error Responses
- `400 Bad Request` (في حالة `stock_status === "specific"` و `specific_stock` مفقود أو `<= 0`)
- `404 Not Found` (في حالة عدم وجود `category_id` أو أحد الـ IDs في `recomm_products_ids`)

---

## 2. تعديل منتج (Update Product)
- **Method & Endpoint:** `PUT /api/sub_admin/products/:id`

### Params
| Param | النوع | مطلوب؟ | الوصف |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | نعم | معرف المنتج |

### Body
نفس قواعد الحقول الجديدة المذكورة في `Create Product`:
- `seller_count`, `is_featured`, `related_stock`, `stock_status` **مطلوبة**.
- `specific_stock` مطلوب وأكبر من `0` فقط عندما `stock_status === "specific"`.
- `recomm_products_ids` اختياري (ولا يمكن أن يحتوي على نفس `id` المنتج الحالي).

### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Product updated successfully"
  }
}
```

---

## 3. جلب منتج بالـ ID (Get Product By ID)
- **Method & Endpoint:** `GET /api/sub_admin/products/:id`

### Params & Query
| المكان | الاسم | النوع | مطلوب؟ | الوصف |
| :--- | :--- | :--- | :--- | :--- |
| `params` | `id` | `UUID` | نعم | معرف المنتج |
| `query` | `lang` | `string` | لا | كود اللغة (مثل `ar` أو `en`) لترجمة أسماء المنتج والمنتجات المقترحة |

### Response (`200 OK`)
تمت إضافة الحقول الجديدة في `data.product`، مع إرجاع `recomm_products_ids` كمصفوفة كائنات `{ id, name }` مترجمة حسب `lang`:
```json
{
  "success": true,
  "data": {
    "product": {
      "id": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      "name": "تيشيرت قطن",
      "names": { "ar": "تيشيرت قطن", "en": "Cotton T-Shirt" },
      "stock": 50,
      "price": "250.00",
      "seller_count": 0,
      "is_featured": true,
      "recomm_products_ids": [
        {
          "id": "22222222-2222-2222-2222-222222222222",
          "name": "بنطلون جينز"
        }
      ],
      "related_stock": true,
      "stock_status": "specific",
      "specific_stock": 10,
      "variants": []
    }
  }
}
```

---

## 4. جلب جميع المنتجات (Get All Products)
- **Method & Endpoint:** `GET /api/sub_admin/products`
- **Query Params:** `page` (افتراضي `1`)، `limit` (افتراضي `10`)، `lang` (اختياري).
- يرجع نفس الحقول الجديدة داخل كل عنصر في مصفوفة `products` بما فيها `recomm_products_ids` كـ `[{ id, name }]`.
