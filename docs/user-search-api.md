# User Search API Documentation

هذا الملف يوثّق إضافة معامل البحث `search` في الـ Query Params لواجهات عرض المتجر (User Endpoints)، مع توضيح الحقول التي يتم البحث داخلها وشكل الاستجابة (Response) وأمثلة الاستخدام.

---

## شرح آلية البحث (Implementation Overview)

تم استخدام المساعد المشترك `src/utils/search.ts`:
- `extractSearchTerm(req)`: يقرأ `req.query.search` ويعمل له `trim()`.
- `buildJsonSearchCondition(columns, search)`: بحث غير حساس لحالة الأحرف (Case-insensitive) داخل حقول `JSON` متعددة اللغات (`{"ar": "...", "en": "..."}`) باستخدام `JSON_EXTRACT(col, '$.*')` لتجنب مطابقة مفاتيح اللغات مثل `ar` أو `en`.
- `buildTextSearchCondition(columns, search)`: بحث غير حساس لحالة الأحرف داخل الحقول النصية العادية (`VARCHAR` / `TEXT`).
- يتم تمرير شرط البحث إلى كل من استعلام العدّ `count(*)` (لحساب `pagination.total` و `totalPages` بدقة) واستعلام جلب البيانات.

كما تمت إضافة `search: z.string().optional()` في `paginationFields` داخل `src/validators/user/products.ts` ليُقبل ويظهر تلقائياً في Swagger.

---

## Base URL & Headers

- **Base URL Example:** `https://api-ahmed.wegostores.com`
- **Body:** None (جميع الـ Endpoints من نوع `GET`).

| Header | Required | Value |
|---|---|---|
| `x-subdomain` | Conditional | `<tenant_subdomain>` *(مطلوب فقط إذا لم يُرسل الدومين الفرعي في الـ Host)* |

> هذه الـ Endpoints لا تتطلب `Authorization` token.

---

## ملخص سريع

| Method | Endpoint | الحقول التي يبحث فيها `search` |
|---|---|---|
| `GET` | `/api/user/categories` | `category.name` (JSON) |
| `GET` | `/api/user/categories/featured` | `category.name` (JSON) |
| `GET` | `/api/user/brands` | `brand.name` (Text) |
| `GET` | `/api/user/brands/featured` | `brand.name` (Text) |
| `GET` | `/api/user/products` | `products.name`, `products.description` (JSON) + `products.code`, `products.scan_code` (Text) |
| `GET` | `/api/user/products/flash-discounts` | `products.name`, `products.description`, `flash_discount.name` (JSON) + `products.code`, `products.scan_code` (Text) |
| `GET` | `/api/user/products/bundles` | `bundles.name`, `bundles.description` (JSON) |

---

## تفاصيل الـ Endpoints

### 1. Categories
- **Endpoint:** `GET /api/user/categories` *(وأيضاً `GET /api/user/categories/featured`)*
- **Example:**
  ```
  https://api-ahmed.wegostores.com/api/user/categories?lang=ar&page=1&limit=8&search=ملابس
  https://api-ahmed.wegostores.com/api/user/categories?lang=ar&page=1&limit=50&search=ملابس
  ```
- **Query Params:**
  | Param | Type | Required | Default | Description |
  |---|---|---|---|---|
  | `lang` | `string` | No | First active language | لغة العرض (`ar`, `en`, ...) |
  | `page` | `number` | No | `1` | رقم الصفحة |
  | `limit` | `number` | No | `10` | عدد العناصر في الصفحة |
  | `search` | `string` | No | — | بحث في `categories.name` (JSON متعدد اللغات) |
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "categories": [
        {
          "id": "uuid",
          "name": "ملابس",
          "category_id": null,
          "order_number": 1,
          "banner": "https://...",
          "cover_image": "https://..."
        }
      ],
      "pagination": {
        "total": 1,
        "page": 1,
        "limit": 8,
        "totalPages": 1
      }
    }
  }
  ```

---

### 2. Brands
- **Endpoint:** `GET /api/user/brands` *(وأيضاً `GET /api/user/brands/featured`)*
- **Example:**
  ```
  https://api-ahmed.wegostores.com/api/user/brands?lang=ar&page=1&limit=8&search=nike
  ```
- **Query Params:**
  | Param | Type | Required | Default | Description |
  |---|---|---|---|---|
  | `lang` | `string` | No | First active language | لغة العرض (`ar`, `en`, ...) |
  | `page` | `number` | No | `1` | رقم الصفحة |
  | `limit` | `number` | No | `10` | عدد العناصر في الصفحة |
  | `search` | `string` | No | — | بحث في `brands.name` (نص عادي) |
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "brands": [
        {
          "id": "uuid",
          "name": "Nike",
          "logo": "https://..."
        }
      ],
      "pagination": {
        "total": 1,
        "page": 1,
        "limit": 8,
        "totalPages": 1
      }
    }
  }
  ```

---

### 3. Products
- **Endpoint:** `GET /api/user/products`
- **Example:**
  ```
  https://api-ahmed.wegostores.com/api/user/products?lang=ar&page=1&limit=8&search=iphone
  https://api-ahmed.wegostores.com/api/user/products?lang=ar&page=1&limit=12&search=iphone
  ```
- **Query Params:**
  | Param | Type | Required | Default | Description |
  |---|---|---|---|---|
  | `lang` | `string` | No | First active language | لغة العرض (`ar`, `en`, ...) |
  | `page` | `number` | No | `1` | رقم الصفحة |
  | `limit` | `number` | No | `10` | عدد العناصر في الصفحة |
  | `category_id` | `uuid` | No | — | فلترة حسب القسم الرئيسي أو الفرعي |
  | `search` | `string` | No | — | بحث في `name` و `description` (JSON متعدد اللغات) و `code` و `scan_code` |
- **Notes:** يُرجع فقط المنتجات المنشورة (`published = true`) والظاهرة أونلاين (`visibility IN ('online', 'all')`).
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "products": [
        {
          "id": "uuid",
          "name": "آيفون 15",
          "image": "https://...",
          "custom_label": "الأكثر مبيعاً",
          "stock": 10,
          "rate": 4.5,
          "price": 45000,
          "tax": 0,
          "discount": 2000,
          "final_price": 43000
        }
      ],
      "pagination": {
        "total": 1,
        "page": 1,
        "limit": 12,
        "totalPages": 1
      }
    }
  }
  ```
  > الحقل `stock` لا يظهر إذا كانت `stock_status = "hide"`. والحقل `rate` يظهر فقط إذا كانت المراجعات مفعّلة في الإعدادات (`review_active = true`).

---

### 4. Flash Discount Products
- **Endpoint:** `GET /api/user/products/flash-discounts`
- **Example:**
  ```
  https://api-ahmed.wegostores.com/api/user/products/flash-discounts?lang=ar&page=1&limit=8&search=عرض
  ```
- **Query Params:**
  | Param | Type | Required | Default | Description |
  |---|---|---|---|---|
  | `lang` | `string` | No | First active language | لغة العرض (`ar`, `en`, ...) |
  | `page` | `number` | No | `1` | رقم الصفحة |
  | `limit` | `number` | No | `10` | عدد العناصر في الصفحة |
  | `search` | `string` | No | — | بحث في `products.name`, `products.description`, `flash_discount.name` (JSON) و `products.code`, `products.scan_code` |
- **Notes:** يُرجع فقط المنتجات المنشورة (`published = true`) والظاهرة أونلاين (`visibility IN ('online', 'all')`) والمرتبطة بـ Flash Discount نشط حالياً (`status = true` والوقت الحالي بين `start_date` و `end_date`).
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "products": [
        {
          "id": "uuid",
          "name": "سماعة بلوتوث",
          "image": "https://...",
          "custom_label": null,
          "stock": 5,
          "rate": 4.8,
          "price": 1000,
          "tax": 0,
          "discount": 300,
          "final_price": 700
        }
      ],
      "pagination": {
        "total": 1,
        "page": 1,
        "limit": 8,
        "totalPages": 1
      }
    }
  }
  ```

---

### 5. Bundles
- **Endpoint:** `GET /api/user/products/bundles`
- **Example:**
  ```
  https://api-ahmed.wegostores.com/api/user/products/bundles?lang=ar&page=1&limit=50&search=عرض
  ```
- **Query Params:**
  | Param | Type | Required | Default | Description |
  |---|---|---|---|---|
  | `lang` | `string` | No | First active language | لغة العرض (`ar`, `en`, ...) |
  | `page` | `number` | No | `1` | رقم الصفحة |
  | `limit` | `number` | No | `10` | عدد العناصر في الصفحة |
  | `search` | `string` | No | — | بحث في `bundles.name` و `bundles.description` (JSON متعدد اللغات) |
- **Notes:** يُرجع فقط الباقات النشطة (`status = true`) والمتوفرة في المخزون لكل منتجاتها.
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "bundles": [
        {
          "id": "uuid",
          "name": "عرض الصيف",
          "description": "باقة متكاملة بخصم خاص",
          "image": "https://...",
          "price": 350,
          "tax_val": 49,
          "final_price": 399,
          "bundle_items": [
            {
              "product": {
                "id": "uuid",
                "name": "تيشيرت قطن"
              },
              "attributes": [
                {
                  "id": "uuid",
                  "name": "المقاس",
                  "values": [
                    { "id": "uuid", "name": "L" }
                  ]
                }
              ]
            }
          ]
        }
      ],
      "pagination": {
        "total": 1,
        "page": 1,
        "limit": 50,
        "totalPages": 1
      }
    }
  }
  ```

---

## الملفات المعدّلة

- `src/validators/user/products.ts`
- `src/controllers/user/categories.ts`
- `src/controllers/user/brands.ts`
- `src/controllers/user/products.ts`
- `src/controllers/user/bundles.ts`
