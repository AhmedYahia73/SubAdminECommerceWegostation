# Custom Label in Products — User & Public API Docs

Base URL: `https://<subdomain>.wegostores.com/api` (مثال: `https://api-ahmed.wegostores.com/api`)

**ملاحظة مهمة:** في جميع Endpoints الخاصة بـ `user` و `public` التي ترجع بيانات المنتجات، تمت إضافة حقل واحد فقط وهو `custom_label` (قيمته نص اسم الـ Custom Label حسب اللغة المطلوبة `lang`، أو `null` إذا لم يكن هناك Custom Label مرتبط بالمنتج)، دون إضافة أي keys أخرى.

**تمرير اللغة:**
- Query Param: `?lang=en` أو `?lang=ar` (أو Header `lang: en`)
- إذا لم يتم إرسال `lang` أو لم تتوفر الترجمة في اللغة المطلوبة، يتم الرجوع تلقائياً إلى اللغة الافتراضية (`ar`) ثم أول لغة متاحة.

---

## 1. Get Products (Paginated)
جلب قائمة المنتجات المنشورة (اختيارياً مفلترة بـ `category_id`).

- **Endpoint:** `GET /api/user/products`
- **Query Params:**
  - `page` (optional, default: `1`)
  - `limit` (optional, default: `10`)
  - `category_id` (optional, UUID)
  - `lang` (optional, default: `"ar"`)

- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "products": [
      {
        "id": "0d31c725-40a4-4e8b-837e-422857664f85",
        "name": "dfgh",
        "image": "https://...",
        "custom_label": "New Arrival",
        "stock": 10,
        "rate": 0,
        "price": 100,
        "tax": 0,
        "discount": 0,
        "final_price": 100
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
- **الشرح:** كل منتج يرجع معه `custom_label` بقيمة الاسم المترجم حسب `lang` أو `null`.

---

## 2. Get Product By ID
جلب تفاصيل منتج واحد للعميل.

- **Endpoint:** `GET /api/user/products/:id`
- **Path Params:**
  - `id` (required, UUID) — معرف المنتج
- **Query Params:**
  - `lang` (optional, default: `"ar"`)

- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "product": {
      "id": "0d31c725-40a4-4e8b-837e-422857664f85",
      "name": "dfgh",
      "image": "https://...",
      "custom_label": "New Arrival",
      "gallery": [],
      "stock": 10,
      "can_review": false,
      "warrantly_note": null,
      "warranty": null,
      "price": 100,
      "tax": 0,
      "discount": 0,
      "final_price": 100,
      "price_tiers": [],
      "variants": [],
      "attributes": []
    }
  }
}
```
- **الشرح:** يحتوي كائن `product` على حقل `custom_label` مترجماً حسب `lang` (أو `null`).

---

## 3. باقي Endpoints جلب المنتجات في `user`
نفس حقل `custom_label` (نص حسب `lang` أو `null`) يتم إرجاعه داخل كل منتج في جميع الـ Endpoints التالية:

| الوصف | Method & Endpoint | Query / Path Params |
| --- | --- | --- |
| الأكثر مبيعاً (Top 10) | `GET /api/user/products/best-seller` | `lang` (optional) |
| المنتجات المميزة (Featured) | `GET /api/user/products/product-featured` | `page`, `limit`, `lang` (optional) |
| المنتجات عليها خصم | `GET /api/user/products/discounts` | `page`, `limit`, `lang` (optional) |
| منتجات خصم معين | `GET /api/user/products/discounts/:discount_id` | Path: `discount_id` \| Query: `page`, `limit`, `lang` |
| منتجات Flash Discount | `GET /api/user/products/flash-discounts` | `page`, `limit`, `lang` (optional) |
| منتجات Brand معين | `GET /api/user/products/brand/:brand_id` | Path: `brand_id` \| Query: `page`, `limit`, `lang` |
| المنتجات العامة (Public) | `GET /api/public/products` | `lang` (optional) |

- **مثال شكل العنصر في `GET /api/public/products`:**
```json
{
  "success": true,
  "data": {
    "products": [
      {
        "id": "0d31c725-40a4-4e8b-837e-422857664f85",
        "name": "dfgh",
        "custom_label": "New Arrival",
        "stock": 10,
        "price": 100,
        "tax": 0,
        "discount": 0,
        "final_price": 100,
        "attributes": []
      }
    ]
  }
}
```
- **الشرح:** في كل هذه الـ endpoints تم الالتزام بإضافة key واحد فقط (`custom_label`) يحمل اسم الـ Custom Label حسب اللغة المطلوبة.
