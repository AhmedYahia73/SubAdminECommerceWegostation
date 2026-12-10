# Reports & Dashboard API Updates Documentation

توثيق كامل للتعديلات والإضافات الخاصة بتقارير المبيعات والمخزون وإحصائيات لوحة التحكم (`TenantECommerce`).

- **Base URL:** `https://api-ahmed.wegostores.com/api/sub_admin` (أو `/api/sub_admin` على الدومين الخاص بكل Tenant)
- **Authentication:** `Authorization: Bearer <admin_token>`
- **Request Body:** جميع الـ Endpoints المذكورة أدناه من نوع `GET` ولا تتطلب Request Body.

---

## 1. Overall Sales Report (`total_refund` Update)

- **Endpoint:** `GET /api/sub_admin/reports/sales`
- **Permission:** `reports` (`view`)

### Query Parameters
| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `lang` | string | No | رمز اللغة (اختياري) |
| `from` | string (Date / ISO) | No | بداية نطاق التاريخ (مثال: `2026-01-01`) |
| `to` | string (Date / ISO) | No | نهاية نطاق التاريخ (مثال: `2026-12-31`) |

### Response Example
```json
{
  "success": true,
  "data": {
    "sales": {
      "sum_price": 64252,
      "sum_discount": 6524,
      "sum_tax": 1416.02,
      "sum_shiping_price": 750,
      "sum_final_price": 60045,
      "total_refund": 209
    }
  }
}
```

### شرح المنطق (Logic)
- يتم حساب إجماليات المبيعات (`sum_price`, `sum_discount`, `sum_tax`, `sum_shiping_price`, `sum_final_price`) من جدول `orders` مع استبعاد الحالات `["canceled", "faild", "returned"]` وتطبيق فلتر التاريخ (`orders.createdAt`) إن وُجد.
- يتم حساب `total_refund` عبر `COALESCE(SUM(refunds.final_price), 0)` من جدول `refunds` بالتوازي، مع تطبيق نفس فلتر التاريخ (`from` / `to`) على `refunds.createdAt`.

### شرح التعديل في الكود
- **Controller:** `src/controllers/sub_admin/reports.ts` (`getSalesReport`)
  - تعميم دالة `resolveOptionalDateConditions` لتقبل عمود التاريخ (`orders.createdAt` أو `refunds.createdAt`).
  - تشغيل استعلام `refunds` بالتوازي مع استعلام `orders` عبر `Promise.all` وإرجاع `total_refund` داخل كائن `sales`.

---

## 2. Product Stock Report (Low to High)

- **Endpoint:** `GET /api/sub_admin/reports/product_stock`
- **Permission:** `reports` (`view`)

### Query Parameters
| Parameter | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `lang` | string | **Yes** | - | رمز اللغة المطلوبة (`ar`, `en`, ...) |
| `category_id` | string (UUID) | No | - | فلترة المنتجات حسب القسم |
| `product_id` | string (UUID) | No | - | فلترة حسب منتج معين |
| `page` | numeric string | No | `1` | رقم الصفحة (Pagination) |
| `limit` | numeric string | No | `10` | عدد العناصر في الصفحة |

### Response Example (منتج بدون `productValues` + منتج بـ `productValues`)
```json
{
  "success": true,
  "data": {
    "products_stock": [
      {
        "id": "90000000-0000-0000-0000-000000000005",
        "product_id": "90000000-0000-0000-0000-000000000005",
        "name": "سماعات سوني اللاسلكية WH-1000XM5 عازلة للضوضاء",
        "stock": 0
      },
      {
        "id": "3427ed28-cb97-11f1-87dc-c3c8a2d02c6c",
        "product_id": "90000000-0000-0000-0000-000000000001",
        "name": "آبل آيفون 15 برو ماكس (Apple iPhone 15 Pro Max) - أبيض تيتانيوم - 1 تيرابايت",
        "stock": 8
      }
    ],
    "pagination": {
      "total": 110,
      "page": 1,
      "limit": 10,
      "totalPages": 11
    }
  }
}
```

### شرح المنطق (Logic)
- يتم جلب المنتجات المطابقة لفلاتر `category_id` و `product_id`، ثم جلب صفوف `product_values` المرتبطة بها.
- إذا كان للمنتج صفوف في `product_values`:
  - يظهر كل Variant كعنصر مستقل بمخزونه من `product_values.quantity` ويكون `id` هو `product_values.id` و `product_id` هو `products.id`.
  - يتكون `name` من اسم المنتج المترجم متبوعاً بأسماء القيم المترجمة من جدول `values` مفصولة بـ `" - "` مثل: `product.name - value1.name - value2.name`.
- إذا لم يكن للمنتج `product_values`:
  - يظهر المنتج مباشرة بمخزونه من `products.stock` ويكون `name` هو `product.name` المترجم حسب `lang`.
- يتم ترتيب جميع العناصر تصاعدياً حسب `stock` (من الأقل إلى الأعلى) ثم تطبيق الـ Pagination.

### شرح التعديل في الكود
- **Controller:** `src/controllers/sub_admin/reports.ts` (`getProductStockReport`)
- **Validator:** `src/validators/sub_admin/reports.ts` (`getProductStockReportQuerySchema`)
- **Route:** `src/routes/sub_admin/reports.ts` (`GET /product_stock`)

---

## 3. Product Stock Filter Lists

- **Endpoint:** `GET /api/sub_admin/reports/product_stock/lists`
- **Permission:** `reports` (`view`)

### Query Parameters
| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `lang` | string | **Yes** | رمز اللغة المطلوبة (`ar`, `en`, ...) |
| `category_id` | string (UUID) | No | اختياري: لتصفية قائمة `products` حسب القسم المختار |

### Response Example
```json
{
  "success": true,
  "data": {
    "categories": [
      {
        "id": "80000000-0000-0000-0000-000000000002",
        "name": "الأزياء والملابس"
      }
    ],
    "products": [
      {
        "id": "90000000-0000-0000-0000-000000000001",
        "name": "آبل آيفون 15 برو ماكس (Apple iPhone 15 Pro Max)"
      }
    ]
  }
}
```

### شرح المنطق (Logic)
- يوفر القوائم غير المقسمة (unpaginated) اللازمة لفلاتر تقرير المخزون (`categories` و `products`) بحيث يرجع كل عنصر بـ `{ id, name }` مترجم حسب `lang` (مع fallback لأول لغة متاحة).

### شرح التعديل في الكود
- **Controller:** `src/controllers/sub_admin/reports.ts` (`getProductStockLists`)
- **Validator:** `src/validators/sub_admin/reports.ts` (`getProductStockListsQuerySchema`)
- **Route:** `src/routes/sub_admin/reports.ts` (`GET /product_stock/lists`)

---

## 4. Dashboard Stats (`counts` Update)

- **Endpoint:** `GET /api/sub_admin/dashboard`
- **Permission:** `dashboard` (`view`)

### Query Parameters
| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `lang` | string | No | رمز اللغة المطلوبة لأسماء المنتجات |
| `from` | string (Date / ISO) | No | بداية نطاق التاريخ للطلبات (افتراضياً بداية السنة الحالية) |
| `to` | string (Date / ISO) | No | نهاية نطاق التاريخ للطلبات (افتراضياً الآن) |

### Response Example (الجزء المضاف)
```json
{
  "success": true,
  "data": {
    "filter": {
      "from": "2026-01-01T00:00:00.000Z",
      "to": "2026-12-10T14:27:40.000Z"
    },
    "counts": {
      "categories": 15,
      "products": 20,
      "brands": 10
    },
    "orders_by_status": { "...": "..." },
    "monthly_revenue": [ "..." ],
    "top_products": [ "..." ],
    "top_customers": [ "..." ]
  }
}
```

### شرح المنطق (Logic)
- يتم تنفيذ 3 استعلامات `COUNT(*)` بالتوازي على جداول `categories` و `products` و `brands` لإرجاع الإجمالي الكلي لكل منها داخل كائن `counts`.

### شرح التعديل في الكود
- **Controller:** `src/controllers/sub_admin/dashboard.ts` (`getDashboardStats`)
  - استيراد `brands` و `categories` من `../../models/schema`.
  - إضافة استعلامات العد وإرجاعها ضمن `counts`.

---

## 5. Payment Method Sales Report (Auto & Manual Grouping)

- **Endpoint:** `GET /api/sub_admin/reports/payment_method_sales`
- **Permission:** `reports` (`view`)

### Query Parameters
| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `lang` | string | **Yes** | رمز اللغة المطلوبة لأسماء طرق الدفع المسجلة في `payment_methods` |
| `from` | string (Date / ISO) | No | بداية نطاق التاريخ |
| `to` | string (Date / ISO) | No | نهاية نطاق التاريخ |

### Response Example
```json
{
  "success": true,
  "data": {
    "payment_method_sales": [
      { "payment_method_name": "manuel", "sum_final_price": 56916 },
      { "payment_method_name": "cash", "sum_final_price": 2529 },
      { "payment_method_name": "kashier", "sum_final_price": 300 },
      { "payment_method_name": "gedia", "sum_final_price": 100 },
      { "payment_method_name": "paymob", "sum_final_price": 100 },
      { "payment_method_name": "vodafone_cash", "sum_final_price": 100 }
    ]
  }
}
```

### شرح المنطق (Logic)
- يتم ربط `orders` مع `payment_methods` عبر `leftJoin`:
  - إذا كان `orders.payment_method_id` موجوداً وله اسم في `payment_methods.name`، يتم استخدام الاسم المترجم حسب `lang`.
  - إذا كان `orders.payment_method_id` فارغاً (مثل طرق الدفع الأوتوماتيك أو الدفع اليدوي المسجل بالاسم فقط)، يتم اعتماد `orders.payment_method`.
- يتم تطبيع الاسم عند التجميع باستخدام `trim().toLowerCase()` كمفتاح للتجميع حتى يتم دمج الأسماء المتشابهة (بغض النظر عن حالة الأحرف أو المسافات) وحساب مجموع `final_price` لكل طريقة دفع، مع ترتيب النتائج تنازلياً حسب إجمالي المبيعات.

### شرح التعديل في الكود
- **Controller:** `src/controllers/sub_admin/reports.ts` (`getPaymentMethodSalesReport`)

---

## ملخص الملفات المعدلة
1. `src/controllers/sub_admin/reports.ts`
2. `src/validators/sub_admin/reports.ts`
3. `src/routes/sub_admin/reports.ts`
4. `src/controllers/sub_admin/dashboard.ts`
