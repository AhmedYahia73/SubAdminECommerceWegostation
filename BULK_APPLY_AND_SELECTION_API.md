# Bulk Apply & Selection APIs Documentation

توثيق كامل للـ APIs الخاصة بتطبيق الخصومات (`Discounts`)، الخصومات السريعة (`Flash Discounts`)، والضرائب (`Taxes`) على عدة منتجات أو عدة كاتيجوريز، بالإضافة إلى APIs عرض القوائم (`id`, `name` حسب اللغة).

---

## Common Headers (الـ Headers المشتركة لكل الـ APIs)

| Header | Required | Example | الوصف |
| :--- | :--- | :--- | :--- |
| `Authorization` | Yes | `Bearer <admin_jwt_token>` | توكن الأدمن (`checkOnlyAdmin`) |
| `x-subdomain` | Conditional | `ahmed` | اسم الـ subdomain الخاص بالمتجر (أو يُستخرج تلقائيًا من الـ `Host`) |
| `Content-Type` | For `POST` | `application/json` | نوع الـ Body في طلبات `POST` |
| `lang` | Optional | `ar` / `en` | لغة الاسم المرجع في APIs الـ `select` (بديل أو مكمّل لـ `?lang=`) |

---

## 1. Bulk Apply APIs (تطبيق على منتجات أو كاتيجوريز)

### 1.1 Discounts

#### 1) Apply Discount to Multiple Products
تطبيق خصم معين (`discount_id`) على مجموعة منتجات مختارة (`product_ids`).

- **Method & URL**: `POST /api/sub_admin/discounts/apply-products`
- **Path / Query Params**: لا يوجد
- **Headers**: `Authorization`, `x-subdomain`, `Content-Type: application/json`
- **Request Body**:
```json
{
  "discount_id": "550e8400-e29b-41d4-a716-446655440000",
  "product_ids": [
    "11111111-1111-4111-8111-111111111111",
    "22222222-2222-4222-8222-222222222222"
  ]
}
```
  - `discount_id` (`string`, UUID, **required**): معرف الخصم.
  - `product_ids` (`string[]`, UUIDs, **required**, `min: 1`): مصفوفة معرفات المنتجات.
- **Success Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "updatedCount": 2,
    "message": "Discount applied to 2 product(s) successfully"
  }
}
```
- **Errors**:
  - `400`: خطأ في صيغة الـ UUID أو المصفوفة فارغة.
  - `401`: توكن غير صالح أو غير موجود.
  - `404`: `Discount not found` أو `No matching products found`.

---

#### 2) Apply Discount to Multiple Categories
تطبيق خصم معين (`discount_id`) على كل المنتجات الموجودة داخل الكاتيجوريز المختارة (`category_ids`)، ويشمل تلقائيًا الـ Subcategories التابعة لها (سواء كان الربط عبر `category_id` أو `sub_category_id`).

- **Method & URL**: `POST /api/sub_admin/discounts/apply-categories`
- **Path / Query Params**: لا يوجد
- **Headers**: `Authorization`, `x-subdomain`, `Content-Type: application/json`
- **Request Body**:
```json
{
  "discount_id": "550e8400-e29b-41d4-a716-446655440000",
  "category_ids": [
    "33333333-3333-4333-8333-333333333333",
    "44444444-4444-4444-8444-444444444444"
  ]
}
```
  - `discount_id` (`string`, UUID, **required**): معرف الخصم.
  - `category_ids` (`string[]`, UUIDs, **required**, `min: 1`): مصفوفة معرفات الكاتيجوريز.
- **Success Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "updatedCount": 15,
    "message": "Discount applied to 15 product(s) in the selected categories successfully"
  }
}
```
  - *(إذا كانت الكاتيجوريز موجودة لكن لا تحتوي على منتجات، يرجع `updatedCount: 0`)*:
```json
{
  "success": true,
  "data": {
    "updatedCount": 0,
    "message": "No products found in the selected categories"
  }
}
```
- **Errors**:
  - `400`: خطأ في صيغة الـ UUID أو المصفوفة فارغة.
  - `401`: توكن غير صالح أو غير موجود.
  - `404`: `Discount not found` أو `No matching categories found`.

---

### 1.2 Flash Discounts

#### 3) Apply Flash Discount to Multiple Products
تطبيق خصم سريع (`flash_discount_id`) على مجموعة منتجات مختارة (`product_ids`).

- **Method & URL**: `POST /api/sub_admin/flash_discounts/apply-products`
- **Path / Query Params**: لا يوجد
- **Headers**: `Authorization`, `x-subdomain`, `Content-Type: application/json`
- **Request Body**:
```json
{
  "flash_discount_id": "550e8400-e29b-41d4-a716-446655440000",
  "product_ids": [
    "11111111-1111-4111-8111-111111111111"
  ]
}
```
  - `flash_discount_id` (`string`, UUID, **required**): معرف الـ Flash Discount.
  - `product_ids` (`string[]`, UUIDs, **required**, `min: 1`): مصفوفة معرفات المنتجات.
- **Success Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "updatedCount": 1,
    "message": "Flash discount applied to 1 product(s) successfully"
  }
}
```
- **Errors**: `400`, `401`, `404` (`Flash discount not found` أو `No matching products found`).

---

#### 4) Apply Flash Discount to Multiple Categories
تطبيق خصم سريع (`flash_discount_id`) على كل المنتجات داخل الكاتيجوريز المختارة (`category_ids`) والـ Subcategories التابعة لها.

- **Method & URL**: `POST /api/sub_admin/flash_discounts/apply-categories`
- **Path / Query Params**: لا يوجد
- **Headers**: `Authorization`, `x-subdomain`, `Content-Type: application/json`
- **Request Body**:
```json
{
  "flash_discount_id": "550e8400-e29b-41d4-a716-446655440000",
  "category_ids": [
    "33333333-3333-4333-8333-333333333333"
  ]
}
```
  - `flash_discount_id` (`string`, UUID, **required**): معرف الـ Flash Discount.
  - `category_ids` (`string[]`, UUIDs, **required**, `min: 1`): مصفوفة معرفات الكاتيجوريز.
- **Success Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "updatedCount": 8,
    "message": "Flash discount applied to 8 product(s) in the selected categories successfully"
  }
}
```
- **Errors**: `400`, `401`, `404` (`Flash discount not found` أو `No matching categories found`).

---

### 1.3 Taxes

#### 5) Apply Tax to Multiple Products
تطبيق ضريبة معينة (`tax_id`) على مجموعة منتجات مختارة (`product_ids`).

- **Method & URL**: `POST /api/sub_admin/taxes/apply-products`
- **Path / Query Params**: لا يوجد
- **Headers**: `Authorization`, `x-subdomain`, `Content-Type: application/json`
- **Request Body**:
```json
{
  "tax_id": "550e8400-e29b-41d4-a716-446655440000",
  "product_ids": [
    "11111111-1111-4111-8111-111111111111",
    "22222222-2222-4222-8222-222222222222"
  ]
}
```
  - `tax_id` (`string`, UUID, **required**): معرف الضريبة.
  - `product_ids` (`string[]`, UUIDs, **required**, `min: 1`): مصفوفة معرفات المنتجات.
- **Success Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "updatedCount": 2,
    "message": "Tax applied to 2 product(s) successfully"
  }
}
```
- **Errors**: `400`, `401`, `404` (`Tax not found` أو `No matching products found`).

---

#### 6) Apply Tax to Multiple Categories
تطبيق ضريبة معينة (`tax_id`) على كل المنتجات داخل الكاتيجوريز المختارة (`category_ids`) والـ Subcategories التابعة لها.

- **Method & URL**: `POST /api/sub_admin/taxes/apply-categories`
- **Path / Query Params**: لا يوجد
- **Headers**: `Authorization`, `x-subdomain`, `Content-Type: application/json`
- **Request Body**:
```json
{
  "tax_id": "550e8400-e29b-41d4-a716-446655440000",
  "category_ids": [
    "33333333-3333-4333-8333-333333333333"
  ]
}
```
  - `tax_id` (`string`, UUID, **required**): معرف الضريبة.
  - `category_ids` (`string[]`, UUIDs, **required**, `min: 1`): مصفوفة معرفات الكاتيجوريز.
- **Success Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "updatedCount": 12,
    "message": "Tax applied to 12 product(s) in the selected categories successfully"
  }
}
```
- **Errors**: `400`, `401`, `404` (`Tax not found` أو `No matching categories found`).

---

## 2. Selection List APIs (`id`, `name` حسب `lang`)

كل الـ APIs التالية تُرجع القوائم بدون Pagination لاستخدامها في الـ Dropdowns / Multi-Select، وتستقبل اللغة عبر:
- **Query Param**: `?lang=ar` أو `?lang=en` (اختياري، والافتراضي `ar` ثم أول لغة متاحة).
- **أو Header**: `lang: en`
- **Body**: لا يوجد

### 2.1 Get Products Selection
يعرض كل المنتجات المنشورة (`published = true`) بصيغة `{ id, name }`.

- **Method & URL**: `GET /api/sub_admin/products/select?lang=ar`
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "products": [
      { "id": "11111111-1111-4111-8111-111111111111", "name": "تيشيرت قطن" }
    ]
  }
}
```

### 2.2 Get Categories Selection
يعرض كل الكاتيجوريز بصيغة `{ id, name }`.

- **Method & URL**: `GET /api/sub_admin/categories/select?lang=ar`
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "categories": [
      { "id": "33333333-3333-4333-8333-333333333333", "name": "ملابس" }
    ]
  }
}
```

### 2.3 Get Taxes Selection
يعرض الضرائب المفعلة (`status = true`) بصيغة `{ id, name }`.

- **Method & URL**: `GET /api/sub_admin/taxes/select?lang=ar`
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "taxes": [
      { "id": "550e8400-e29b-41d4-a716-446655440000", "name": "ضريبة القيمة المضافة" }
    ]
  }
}
```

### 2.4 Get Flash Discounts Selection
يعرض الخصومات السريعة المفعلة (`status = true`) بصيغة `{ id, name }`.

- **Method & URL**: `GET /api/sub_admin/flash_discounts/select?lang=ar`
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "flashDiscounts": [
      { "id": "550e8400-e29b-41d4-a716-446655440000", "name": "عرض الجمعة" }
    ]
  }
}
```

### 2.5 Get Discounts Selection
يعرض الخصومات المفعلة (`status = true`) بصيغة `{ id, name }`.

- **Method & URL**: `GET /api/sub_admin/discounts/select?lang=ar`
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "discounts": [
      { "id": "550e8400-e29b-41d4-a716-446655440000", "name": "خصم الصيف" }
    ]
  }
}
```
