# توثيق APIs المتجر (User / Storefront) — Popups & Discounted Products

> **Base URL Prefix:** `/api/user`  
> **Tenant Header:** `x-subdomain: <tenant_subdomain>` (أو من الـ Host مثل `ahmed.wego.com`)

---

## ملخص التعديلات (What Changed)

1. **تحديث استجابة `GET /api/user/popups`:**
   - إضافة الحقول الجديدة: `type`, `product_id`, `category_id`, `discount_id` مباشرة في الـ response **بدون `leftJoin`** (للحفاظ على سرعة استجابة الواجهة الأمامية).
2. **تحديث `GET /api/user/products/discounts` (`getUserDiscountedProducts`):**
   - استبعاد المنتجات التي ينطبق عليها **Flash Discount نشط حالياً** (نفس شروط `getUserFlashDiscountProducts`: `flash_discount_id IS NOT NULL` و `status = true` و `start_date <= now <= end_date`)، حتى لا يتكرر عرض نفس المنتج في قسم العروض العادية وقسم الـ Flash Deals في نفس الوقت.
3. **إضافة API جديد `GET /api/user/products/discounts/:discount_id` (`getUserProductsByDiscount`):**
   - محاكٍ تماماً لـ `getUserDiscountedProducts`، لكنه يرجع المنتجات المرتبطة بـ `discount_id` محدد فقط.

---

## 1. جلب الـ Popups النشطة (`getActivePopups`)

### الفائدة
عرض الـ Popups النشطة للعميل على المتجر (حسب `status = true` والتاريخ الحالي بين `start_date` و `end_date`) وتحديد الوجهة عند الضغط عليها بناءً على `type`:
- `link`: يفتح الرابط `link`
- `product`: يوجّه العميل لصفحة المنتج باستخدام `product_id`
- `category`: يوجّه العميل لصفحة التصنيف باستخدام `category_id`
- `discount`: يوجّه العميل لصفحة منتجات الخصم باستخدام `discount_id` (عبر `GET /api/user/products/discounts/:discount_id`)
- `without`: عرض الصورة/الرسالة فقط بدون توجيه عند الضغط

### Endpoint
`GET /api/user/popups`

### Query Parameters
| Parameter | Type | Required | Description |
|---|---|---|---|
| `lang` | `string` | No | كود اللغة المطلوبة (مثال: `ar`, `en`). الافتراضي أول لغة مفعلة. |

### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "popups": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "name": "خصم الصيف",
        "image": [
          "https://ahmed.wego.com/uploads/popup-1.png"
        ],
        "type": "discount",
        "link": null,
        "product_id": null,
        "category_id": null,
        "discount_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        "description": "خصومات تصل إلى 30%",
        "start_date": "2026-06-01",
        "end_date": "2026-06-30",
        "status": true
      }
    ]
  }
}
```

---

## 2. جلب المنتجات التي عليها خصم نشط (`getUserDiscountedProducts`)

### الفائدة والتعديل
- يعرض المنتجات المنشورة (`published = true`) التي لها `discount_id` وحالة الخصم `discount.status = true`.
- **التعديل الجديد:** يستبعد أي منتج عليه **Flash Discount نشط حالياً** (`flash_discount_id` غير فارغ، `status = true`، والتاريخ الحالي بين `start_date` و `end_date`).

### Endpoint
`GET /api/user/products/discounts`

### Query Parameters
| Parameter | Type | Required | Default | Description |
|---|---|---|---|---|
| `page` | `number` | No | `1` | رقم الصفحة |
| `limit` | `number` | No | `10` | عدد العناصر في الصفحة |
| `lang` | `string` | No | أول لغة مفعلة | كود اللغة |

### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "products": [
      {
        "id": "11111111-1111-1111-1111-111111111111",
        "name": "تيشيرت قطن",
        "image": "https://ahmed.wego.com/uploads/shirt.png",
        "price": 500,
        "final_price": 400,
        "discount": 100,
        "tax": 0,
        "stock": 25,
        "stock_status": "show",
        "specific_stock": null
      }
    ],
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

## 3. جلب منتجات خصم محدد (`getUserProductsByDiscount`)

### الفائدة (لماذا تم إضافته؟)
عندما يكون نوع الـ Popup هو `discount` (`popup.type === "discount"`) ويضغط المستخدم على الـ Popup، يأخذ الـ Frontend قيمة `popup.discount_id` ويوجهه إلى صفحة منتجات هذا الخصم، والتي تستدعي هذا الـ API لجلب المنتجات المشمولة داخل هذا الخصم تحديداً.

كما يطبّق نفس شروط `getUserDiscountedProducts`:
- المنتج منشور (`published = true`).
- الخصم مفعّل (`discount.status = true`).
- يستبعد المنتجات التي عليها Flash Discount نشط حالياً.

### Endpoint
`GET /api/user/products/discounts/:discount_id`

### Path Parameters
| Parameter | Type | Required | Description |
|---|---|---|---|
| `discount_id` | `string (UUID)` | Yes | معرّف الخصم (الموجود في `popup.discount_id`) |

### Query Parameters
| Parameter | Type | Required | Default | Description |
|---|---|---|---|---|
| `page` | `number` | No | `1` | رقم الصفحة |
| `limit` | `number` | No | `10` | عدد العناصر في الصفحة |
| `lang` | `string` | No | أول لغة مفعلة | كود اللغة |

### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "products": [
      {
        "id": "11111111-1111-1111-1111-111111111111",
        "name": "تيشيرت قطن",
        "image": "https://ahmed.wego.com/uploads/shirt.png",
        "price": 500,
        "final_price": 400,
        "discount": 100,
        "tax": 0,
        "stock": 25,
        "stock_status": "show",
        "specific_stock": null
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

### Error Responses
- `400 Bad Request`: إذا كان `discount_id` ليس UUID صحيح.

---

## 4. كيف يتعامل الـ Frontend مع Popup عند الضغط عليه؟

```text
if (popup.type === "link")     -> افتح popup.link
if (popup.type === "product")  -> وجّه لصفحة المنتج: /products/${popup.product_id}
if (popup.type === "category") -> وجّه لصفحة التصنيف: /categories/${popup.category_id}
if (popup.type === "discount") -> وجّه لصفحة الخصم واستدعِ: GET /api/user/products/discounts/${popup.discount_id}
if (popup.type === "without")  -> لا يوجد إجراء عند الضغط
```
