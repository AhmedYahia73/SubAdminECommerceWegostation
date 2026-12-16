# Sub-Admin Search API Documentation

هذا الملف يوثّق إضافة معامل البحث `search` في الـ Query Params لجميع شاشات العرض (List Endpoints) في لوحة تحكم الـ Sub-Admin، مع شرح آلية العمل والملفات المعدّلة.

---

## شرح التعديل (Implementation Overview)

### 1. المساعد المشترك (`src/utils/search.ts`)
تم إنشاء ملف مساعد موحّد لتجنب تكرار منطق البحث عبر الـ Controllers:
- `extractSearchTerm(req)`: يقرأ `req.query.search` ويعمل له `trim()`.
- `buildJsonSearchCondition(columns, search)`: يبني شرط بحث غير حساس لحالة الأحرف (Case-insensitive) للحقول متعددة اللغات المخزنة كـ `JSON` سواء كانت:
  - **JSON Object** مثل `{"ar": "...", "en": "..."}` (يستخرج القيم فقط عبر `JSON_EXTRACT(col, '$.*')` حتى لا يطابق مفاتيح اللغات مثل `ar` أو `en`).
  - **JSON Array** مثل `["...", "..."]` (يرجع لـ `CAST(col AS CHAR)` عبر `COALESCE`).
  ```sql
  LOWER(COALESCE(CAST(JSON_EXTRACT(col, '$.*') AS CHAR), CAST(col AS CHAR))) LIKE '%term%'
  ```
- `buildTextSearchCondition(columns, search)`: يبني شرط بحث غير حساس لحالة الأحرف للحقول النصية العادية (`VARCHAR` / `TEXT`):
  ```sql
  LOWER(COALESCE(col, '')) LIKE '%term%'
  ```

### 2. تطبيق الشرط على الـ Pagination
في كل `getAll*` Controller، يتم تمرير `whereCondition` إلى:
1. استعلام العدّ `SELECT count(*) ... WHERE ...` لحساب `pagination.total` و `totalPages` بدقة.
2. استعلام جلب البيانات `SELECT ... WHERE ... LIMIT ... OFFSET ...`.

---

## Headers المشتركة لجميع الـ Endpoints

| Header | Required | Value |
|---|---|---|
| `Authorization` | Yes | `Bearer <sub_admin_token>` |
| `x-subdomain` | Conditional | `<tenant_subdomain>` *(مطلوب إذا لم يُرسل الدومين الفرعي في الـ Host)* |

## Body
- **None** (جميع هذه الـ Endpoints من نوع `GET`).

---

## قائمة الـ Endpoints المدعومة

### 1. Products
- **Endpoint:** `GET /api/sub_admin/products`
- **Query Params:**
  - `page` (`number`, optional, default: `1`)
  - `limit` (`number`, optional, default: `10`)
  - `lang` (`string`, optional): مثال `en`, `ar`
  - `category_id` (`uuid`, optional): يطابق `products.category_id` أو `products.sub_category_id`
  - `search` (`string`, optional): يبحث في `products.name` و `products.description` (JSON متعدد اللغات)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "products": [
        {
          "id": "uuid",
          "name": "iPhone 15",
          "names": { "ar": "آيفون 15", "en": "iPhone 15" },
          "description": "...",
          "descriptions": { "ar": "...", "en": "..." },
          "category": { "id": "uuid", "name": "Electronics" },
          "sub_category": { "id": "uuid" },
          "brand": { "id": "uuid", "name": "Apple" },
          "price": "45000.00",
          "stock": 10
        }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 2. Categories
- **Endpoint:** `GET /api/sub_admin/categories`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `categories.name` - JSON متعدد اللغات)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "categories": [
        {
          "id": "uuid",
          "name": "Electronics",
          "names": { "ar": "إلكترونيات", "en": "Electronics" },
          "category_id": null,
          "order_number": 0,
          "featured": false
        }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 3. Brands
- **Endpoint:** `GET /api/sub_admin/brands`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `brands.name` - نص عادي)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "brands": [
        {
          "id": "uuid",
          "name": "Apple",
          "logo": "https://...",
          "featured": true
        }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 4. Attributes
- **Endpoint:** `GET /api/sub_admin/attributes`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `attributes.name` - JSON متعدد اللغات)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "attributes": [
        {
          "id": "uuid",
          "name": "Color",
          "names": { "ar": "اللون", "en": "Color" },
          "values": [{ "id": "uuid", "name": "Red", "names": { "ar": "أحمر", "en": "Red" }, "value": "#FF0000" }]
        }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 5. Size Charts
- **Endpoint:** `GET /api/sub_admin/size_charts`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `sizeCharts.name` و `sizeCharts.description` - JSON متعدد اللغات)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "size_charts": [
        {
          "id": "uuid",
          "name": "Men T-Shirts",
          "names": { "ar": "تيشيرتات رجالي", "en": "Men T-Shirts" },
          "description": "...",
          "descriptions": { "ar": "...", "en": "..." },
          "images": []
        }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 6. Custom Labels
- **Endpoint:** `GET /api/sub_admin/custom_labels`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `customLabels.name` - JSON متعدد اللغات)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "custom_labels": [
        {
          "id": "uuid",
          "name": "Best Seller",
          "names": { "ar": "الأكثر مبيعاً", "en": "Best Seller" },
          "status": true
        }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 7. Warranties
- **Endpoint:** `GET /api/sub_admin/warranties`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `warranties.text` - JSON متعدد اللغات)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "warranties": [
        {
          "id": "uuid",
          "text": "1 Year Warranty",
          "texts": { "ar": "ضمان سنة", "en": "1 Year Warranty" }
        }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 8. Orders *(مدعوم مسبقاً)*
- **Endpoint:** `GET /api/sub_admin/orders`
- **Query Params:** `page`, `limit`, `lang` (**required**), `status`, `date_from`, `date_to`, `customer_id`, `payment_method`, `payment_method_id`, `search` (يبحث في `orders.customer_name`, `orders.customer_phone`, `customers.name`, `customers.phone`, `orders.order_number`, `orders.id`).
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "orders": [ { "id": "uuid", "order_number": "ORD-0001", "status": "pending", "final_price": 500 } ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 9. Customers
- **Endpoint:** `GET /api/sub_admin/customers`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `customers.name`, `customers.phone`, `customers.whats_app`, `customers.email`)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "customers": [
        {
          "id": "uuid",
          "name": "Ahmed Ali",
          "phone": "01000000000",
          "whats_app": "01000000000",
          "email": "ahmed@example.com",
          "order_num": 3,
          "order_sum": "1500.00"
        }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 10. Taxes
- **Endpoint:** `GET /api/sub_admin/taxes`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `taxes.name` - JSON متعدد اللغات)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "taxes": [
        { "id": "uuid", "name": "VAT 14%", "names": { "ar": "ضريبة 14%", "en": "VAT 14%" }, "status": true }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 11. Bundles
- **Endpoint:** `GET /api/sub_admin/bundles`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `bundles.name` و `bundles.description` - JSON متعدد اللغات)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "bundles": [
        { "id": "uuid", "name": "Summer Pack", "description": "...", "price": "350.00", "status": true }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 12. Discounts
- **Endpoint:** `GET /api/sub_admin/discounts`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `discounts.name` - JSON متعدد اللغات)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "discounts": [
        { "id": "uuid", "name": "Winter Sale", "names": { "ar": "تخفيضات الشتاء", "en": "Winter Sale" }, "status": true }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 13. Flash Discounts
- **Endpoint:** `GET /api/sub_admin/flash_discounts`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `flashDiscounts.name` - JSON متعدد اللغات)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "flash_discounts": [
        { "id": "uuid", "name": "Flash 24h", "names": { "ar": "عرض 24 ساعة", "en": "Flash 24h" }, "status": true }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 14. Cities
- **Endpoint:** `GET /api/sub_admin/cities`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `cities.name` - JSON متعدد اللغات)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "cities": [
        { "id": "uuid", "name": ["القاهرة", "Cairo"], "status": true }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 15. Zones
- **Endpoint:** `GET /api/sub_admin/zones`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `zones.name` و `cities.name` - JSON متعدد اللغات)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "zones": [
        {
          "id": "uuid",
          "name": { "ar": "مدينة نصر", "en": "Nasr City" },
          "city_id": "uuid",
          "city_name": "Cairo",
          "price": 50,
          "status": true
        }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 16. Payment Methods
- **Endpoint:** `GET /api/sub_admin/payment_methods`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `paymentMethods.name` و `paymentMethods.description` - JSON متعدد اللغات)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "payment_methods": [
        {
          "id": "uuid",
          "name": { "ar": "انستاباي", "en": "InstaPay" },
          "description": { "ar": "...", "en": "..." },
          "status": true
        }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 17. Admins
- **Endpoint:** `GET /api/sub_admin/admins`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `admins.name`, `admins.email`, `admins.phone`, `roles.name`)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "admins": [
        {
          "id": "uuid",
          "name": "Ahmed",
          "email": "ahmed@example.com",
          "phone": "01000000000",
          "role_id": "uuid",
          "role_name": "Manager",
          "status": true
        }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 18. Roles
- **Endpoint:** `GET /api/sub_admin/roles`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `roles.name` - نص عادي)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "roles": [
        {
          "id": "uuid",
          "name": "admin",
          "permissions": [ { "id": "uuid", "permission": "products", "actions": ["view", "add", "edit", "delete"] } ]
        }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```

---

### 19. Languages
- **Endpoint:** `GET /api/sub_admin/languages`
- **Query Params:** `page`, `limit`, `lang`, `search` (يبحث في `languages.name` - نص عادي)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "languages": [
        { "id": "uuid", "name": "en", "status": true }
      ],
      "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
    }
  }
  ```
