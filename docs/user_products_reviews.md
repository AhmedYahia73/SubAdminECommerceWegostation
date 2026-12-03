# User (Storefront) Products & Reviews Documentation

## 1. نظرة عامة وشرح التعديلات (Overview & Changes)

تمت إضافة نظام تقييمات العملاء للمنتجات في واجهة المستخدم (Storefront):

1. **إنشاء جدول / موديل جديد `customer_review` (`src/models/tenant/customerReviews.ts`)**:
   - `id`: UUID Primary Key.
   - `product_id`: علاقة Foreign Key مع جدول `product` (`ON DELETE CASCADE`).
   - `customer_id`: علاقة Foreign Key مع جدول `customer` (`ON DELETE CASCADE`).
   - `rate`: قيمة رقمية `DECIMAL(3, 2)` من `1` إلى `5`.
   - `created_at` و `updated_at`.
   - تمت إضافته في `src/models/tenant/index.ts` وفي `TENANT_TABLE_DEFINITIONS` في كلٍ من `SubAdminECommerce` و `ECommerce`.

2. **حساب متوسط التقييم `rate` في منتجات المستخدم (`src/controllers/user/products.ts`)**:
   - عند تفعيل `settings.review_active === true`، يتم إرجاع حقل `rate` مع كل منتج في:
     - `GET /api/user/products`
     - `GET /api/user/products/best-seller`
     - `GET /api/user/products/product-featured`
     - `GET /api/user/products/discounts`
     - `GET /api/user/products/flash-discounts`
     - `GET /api/user/products/brand/:brand_id`
     - `GET /api/user/products/:id`
   - يتم حساب `rate` عبر: `SUM(customer_review.rate) / COUNT(customer_review.id)` لكل منتج (مقرباً لرقمين عشريين، وإذا لم توجد تقييمات يكون `0`).
   - إذا كانت `settings.review_active === false` لا يظهر حقل `rate`.

3. **إضافة حقل `can_review` في تفاصيل المنتج `getUserProductById`**:
   - تم تفعيل `optionalAuth` على `GET /api/user/products/:id`.
   - يكون `can_review: true` فقط إذا تحققت جميع الشروط التالية:
     1. العميل مسجل دخول بتوكن صالح (`Authorization: Bearer <token>`).
     2. إعداد المتجر `settings.review_active === true`.
     3. لا يوجد تقييم سابق من نفس العميل لهذا المنتج في `customer_review`.
     4. العميل لديه طلب (Order) بحالة `delivered` يحتوي على هذا المنتج في `order_items`.
   - في أي حالة أخرى يكون `can_review: false`.

4. **إضافة API إرسال تقييم المنتج (`POST /api/user/products/review`)**:
   - محمي بـ `customerAuth` (يستخرج `customer_id` من التوكن).
   - يتحقق من نفس الشروط الأربعة قبل حفظ التقييم في `customer_review`.

5. **تحديث إعدادات المتجر للمستخدم (`GET /api/user/settings`)**:
   - تم إرجاع `review_active` ضمن كائن `settings` في `getUserSettings`.

---

## 2. API Endpoints

### A. عرض تفاصيل المنتج (`GET /api/user/products/:id`)

- **Endpoint:** `GET /api/user/products/:id`
- **Authentication:** اختياري (`optionalAuth`) — إرسال التوكن يحدد قيمة `can_review` بدقة.

#### Headers
| Header | Required | Value | Description |
| --- | --- | --- | --- |
| `x-subdomain` | Conditional | `<tenant_subdomain>` | اسم الـ subdomain الخاص بالمتجر |
| `Authorization` | No (Optional) | `Bearer <customer_token>` | توكن العميل لحساب `can_review` |

#### Path Params
| Param | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | string (UUID) | Yes | معرف المنتج `product_id` |

#### Query Params
| Param | Type | Required | Description |
| --- | --- | --- | --- |
| `lang` | string | No | كود اللغة المطلوبة (مثل `ar` أو `en`) |

#### Response (`200 OK`) — عندما `settings.review_active === true`
```json
{
  "success": true,
  "data": {
    "product": {
      "id": "11111111-2222-3333-4444-555555555555",
      "name": "حذاء رياضي",
      "image": "http://localhost:3000/uploads/shoe.png",
      "gallery": [
        "http://localhost:3000/uploads/shoe-1.png"
      ],
      "stock": 20,
      "rate": 4.5,
      "can_review": true,
      "price": 500,
      "final_price": 450,
      "attributes": [
        {
          "id": "attr-uuid",
          "name": "المقاس",
          "values": [
            {
              "id": "val-uuid",
              "name": "42"
            }
          ]
        }
      ]
    }
  }
}
```

---

### B. قوائم المنتجات (Products Lists)

تشمل:
- `GET /api/user/products`
- `GET /api/user/products/best-seller`
- `GET /api/user/products/product-featured`
- `GET /api/user/products/discounts`
- `GET /api/user/products/flash-discounts`
- `GET /api/user/products/brand/:brand_id`

عندما تكون `settings.review_active === true`، يضاف حقل `rate` لكل عنصر داخل `products`:
```json
{
  "success": true,
  "data": {
    "products": [
      {
        "id": "11111111-2222-3333-4444-555555555555",
        "name": "حذاء رياضي",
        "image": "http://localhost:3000/uploads/shoe.png",
        "stock": 20,
        "rate": 4.5,
        "price": 500,
        "final_price": 450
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

### C. إضافة تقييم لمنتج (`POST /api/user/products/review`)

- **Endpoint:** `POST /api/user/products/review`
- **Authentication:** مطلوب (`customerAuth`) — يتم أخذ `customer_id` تلقائياً من التوكن.

#### Headers
| Header | Required | Value | Description |
| --- | --- | --- | --- |
| `Authorization` | Yes | `Bearer <customer_token>` | توكن العميل |
| `x-subdomain` | Conditional | `<tenant_subdomain>` | اسم الـ subdomain الخاص بالمتجر |
| `Content-Type` | Yes | `application/json` | نوع البيانات |

#### Request Body
| Field | Type | Required | Validation | Description |
| --- | --- | --- | --- | --- |
| `product_id` | string (UUID) | Yes | UUID صالح | معرف المنتج المراد تقييمه |
| `rate` | number | Yes | من `1` إلى `5` | التقييم الرقمي للمنتج |

#### Example Request Body
```json
{
  "product_id": "11111111-2222-3333-4444-555555555555",
  "rate": 5
}
```

#### Success Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "message": "Review submitted successfully",
    "review": {
      "id": "99999999-8888-7777-6666-555555555555",
      "product_id": "11111111-2222-3333-4444-555555555555",
      "customer_id": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
      "rate": "5.00",
      "createdAt": "2026-12-03T13:30:00.000Z",
      "updatedAt": "2026-12-03T13:30:00.000Z"
    }
  }
}
```

#### Error Responses
| Status | Message | السبب |
| --- | --- | --- |
| `401 Unauthorized` | `Authentication token is required` | لم يتم إرسال توكن العميل |
| `400 Bad Request` | `Product reviews are currently disabled` | `settings.review_active` قيمتها `false` |
| `404 Not Found` | `Product not found` | المنتج غير موجود أو غير منشور (`published = false`) |
| `400 Bad Request` | `You have already reviewed this product` | العميل قام بتقييم هذا المنتج مسبقاً |
| `400 Bad Request` | `You can only review products from delivered orders` | العميل ليس لديه طلب بحالة `delivered` يحتوي على هذا المنتج |
