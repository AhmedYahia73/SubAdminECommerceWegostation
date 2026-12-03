# User (Storefront) API Documentation

Base Prefix: `/api/user`

## Common Headers
| Header | Required | Description |
| :--- | :---: | :--- |
| `x-subdomain` | Yes (or subdomain in host) | معرف المتجر (Tenant Subdomain)، مثل `ahmed` |
| `Accept-Language` | Optional | لغة العرض المطلوبة (يمكن أيضاً تمرير `?lang=ar` في الـ Query) |

*(ملاحظة: مسارات `categories` و `brands` العامة في واجهة المتجر لا تتطلب Token مصادقة).*

---

## 1. Categories (`/api/user/categories`)

### 1.1 Get All Categories (Paginated)
- **Method & Path**: `GET /api/user/categories`
- **Headers**: `x-subdomain`
- **Query Params**:
  - `page` (optional, default: `1`)
  - `limit` (optional, default: `10`)
  - `lang` (optional, e.g. `ar`, `en`)
- **الشرح**: جلب كل الأقسام مرتبة تصاعدياً حسب `order_number` مع دعم الـ pagination وترجمة حقل `name` حسب اللغة المطلوبة.
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "categories": [
      {
        "id": "uuid",
        "name": "إلكترونيات",
        "category_id": null,
        "order_number": 1,
        "banner": "https://.../uploads/banner.png",
        "cover_image": "https://.../uploads/cover.png"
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

### 1.2 Get Featured Categories (Paginated)
- **Method & Path**: `GET /api/user/categories/featured`
- **Headers**: `x-subdomain`
- **Query Params**:
  - `page` (optional, default: `1`)
  - `limit` (optional, default: `10`)
  - `lang` (optional, e.g. `ar`, `en`)
- **الشرح**: جلب الأقسام المميزة فقط (`where featured = true`) مرتبة تصاعدياً حسب `order_number` مع دعم الـ pagination بنفس بنية استجابة `getUserCategories`.
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "categories": [
      {
        "id": "uuid",
        "name": "إلكترونيات",
        "category_id": null,
        "order_number": 1,
        "banner": "https://.../uploads/banner.png",
        "cover_image": "https://.../uploads/cover.png"
      }
    ],
    "pagination": {
      "total": 4,
      "page": 1,
      "limit": 10,
      "totalPages": 1
    }
  }
}
```

---

## 2. Brands (`/api/user/brands`)

### 2.1 Get All Brands (Paginated)
- **Method & Path**: `GET /api/user/brands`
- **Headers**: `x-subdomain`
- **Query Params**:
  - `page` (optional, default: `1`)
  - `limit` (optional, default: `10`)
- **الشرح**: جلب كل العلامات التجارية (Brands) مع دعم الـ pagination.
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "brands": [
      {
        "id": "uuid",
        "name": "Samsung",
        "logo": "https://.../uploads/samsung.png"
      }
    ],
    "pagination": {
      "total": 20,
      "page": 1,
      "limit": 10,
      "totalPages": 2
    }
  }
}
```

### 2.2 Get Featured Brands (Paginated)
- **Method & Path**: `GET /api/user/brands/featured`
- **Headers**: `x-subdomain`
- **Query Params**:
  - `page` (optional, default: `1`)
  - `limit` (optional, default: `10`)
- **الشرح**: جلب العلامات التجارية المميزة فقط (`where featured = true`) مع دعم الـ pagination بنفس بنية استجابة `getUserBrands`.
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "brands": [
      {
        "id": "uuid",
        "name": "Apple",
        "logo": "https://.../uploads/apple.png"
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

## شرح التعديلات الأخيرة
1. **إضافة `GET /api/user/categories/featured`**:
   - إضافة دالة `getUserFeaturedCategories` في `src/controllers/user/categories.ts` مع إعادة استخدام منطق الجلب والترجمة والـ pagination عبر `fetchUserCategories(req, res, true)` للفلترة بـ `featured = true`.
   - ربط المسار `/featured` في `src/routes/user/categories.ts` مع `userPaginationQuerySchema`.
2. **إضافة `GET /api/user/brands/featured`**:
   - إضافة دالة `getUserFeaturedBrands` في `src/controllers/user/brands.ts` عبر `fetchUserBrands(req, res, true)` للفلترة بـ `featured = true` مع الـ pagination.
   - ربط المسار `/featured` في `src/routes/user/brands.ts` مع `userPaginationQuerySchema`.
3. **إزالة حقل `icon` من استجابة `categories`**:
   - إزالة `icon` من `select` ومن الكائن المُرجع في `src/controllers/user/categories.ts` تبعاً لإزالة العمود من جدول `category`.
