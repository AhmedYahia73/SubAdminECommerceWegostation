# توثيق تعديلات الـ User APIs (Upsaling & التحقق من المخزون)

## ملخص التعديلات (Summary of Changes)
1. **إضافة API جديد للـ Upsaling** لجلب المنتجات المقترحة (`recomm_products_ids`) الخاصة بمنتج معين مع ترجمة الاسم حسب اللغة.
2. **تفعيل التحقق من المخزون (Stock Validation)** في الـ **Cart** و الـ **Checkout** عندما يكون `related_stock === true` للمنتج:
   - لو المنتج له متغيرات (`value_ids`): يتم التحقق من `productValues.quantity` للمتغير المختار.
   - لو المنتج بدون متغيرات: يتم التحقق من `products.stock`.
   - في حالة عدم توفر الكمية المطلوبة يرجع خطأ `400 Bad Request` يحتوي على اسم المنتج حسب `lang` والمخزون المتوفر.

---

## Headers المشتركة
| Header | القيمة | مطلوب؟ | الوصف |
| :--- | :--- | :--- | :--- |
| `x-subdomain` | `<tenant_subdomain>` | نعم (أو من الدومين الفرعي) | لتحديد التينانت |
| `Authorization` | `Bearer <customer_token>` | اختياري (في Cart / Checkout) | للمستخدم المسجل (أو استخدام `unique_key` للزائر) |
| `Accept-Language` | `ar` / `en` | اختياري | بديل عن `?lang=` |

---

## 1. API المنتجات المقترحة (Upsaling)
- **Method & Endpoint:** `GET /api/user/products/upsaling/:product_id`

### Params & Query
| المكان | الاسم | النوع | مطلوب؟ | الوصف |
| :--- | :--- | :--- | :--- | :--- |
| `params` | `product_id` | `UUID` | نعم | معرف المنتج المطلوب جلب المنتجات المقترحة له |
| `query` | `lang` | `string` | لا | كود اللغة (مثل `ar` أو `en`) |

### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "recomm_products_ids": [
      {
        "id": "22222222-2222-2222-2222-222222222222",
        "name": "بنطلون جينز"
      },
      {
        "id": "33333333-3333-3333-3333-333333333333",
        "name": "حذاء رياضي"
      }
    ]
  }
}
```
- ملاحظة: يرجع فقط المنتجات المنشورة (`published = true`)، ولو مفيش منتجات مقترحة يرجع مصفوفة فاضية `[]`.

### Error Responses
- `404 Not Found`: لو المنتج غير موجود أو غير منشور:
```json
{
  "success": false,
  "message": "Product not found"
}
```

---

## 2. تعديلات السلة (Cart Stock Validation)
ينطبق التحقق تلقائياً على:
- `POST /api/user/cart/items` (إضافة منتج للسلة)
- `PUT /api/user/cart/items/:id` (تعديل كمية أو متغيرات منتج في السلة)

### Query Params
| الاسم | النوع | مطلوب؟ | الوصف |
| :--- | :--- | :--- | :--- |
| `lang` | `string` | لا | لتحديد لغة اسم المنتج في رسالة الخطأ |
| `unique_key` | `string` | للزائر | معرف سلة الزائر |

### Body (`POST /api/user/cart/items`)
```json
{
  "product_id": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  "value_ids": ["44444444-4444-4444-4444-444444444444"],
  "quantity": 5,
  "unique_key": "guest-uuid-optional"
}
```

### سلوك التحقق من المخزون (شرح للفرونت)
- لو `product.related_stock === false`: يتم السماح بالإضافة/التعديل بدون تقييد بالمخزون.
- لو `product.related_stock === true`:
  - لو تم إرسال `value_ids`: يتم مطابقة المتغير في `product_values`، وإذا كانت الكمية الإجمالية المطلوبة في السلة > `variant.quantity` يرجع `400`.
  - لو `value_ids` فاضية: إذا كانت الكمية الإجمالية المطلوبة > `product.stock` يرجع `400`.

### Error Response (`400 Bad Request`)
```json
{
  "success": false,
  "message": "Insufficient stock for \"تيشيرت قطن\". Available stock: 3"
}
```

---

## 3. تعديلات إتمام الطلب (Checkout Stock Validation)
- **Method & Endpoint:** `POST /api/user/checkout`

### Query Params
| الاسم | النوع | مطلوب؟ | الوصف |
| :--- | :--- | :--- | :--- |
| `lang` | `string` | لا | لتحديد لغة اسم المنتج في رسالة الخطأ |
| `unique_key` | `string` | للزائر | معرف سلة الزائر |

### شرح التعديل
- قبل إنشاء الطلب أو بدء الدفع الإلكتروني أو طلب الشحن، يتم فحص كل عناصر السلة.
- لو أي منتج في السلة `related_stock === true` والكمية المطلوبة أكبر من المخزون المتوفر (`products.stock` أو `productValues.quantity` للمتغير المختار)، يتم إيقاف العملية وإرجاع خطأ `400 Bad Request`:
```json
{
  "success": false,
  "message": "Insufficient stock for \"تيشيرت قطن\". Available stock: 3"
}
```
