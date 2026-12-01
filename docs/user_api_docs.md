# توثيق User APIs والتعديلات (Orders Rating + Custom Domain Support)

هذا الملف يوثّق جميع التعديلات و الـ APIs الخاصة بالعميل (`user`) التي تم تنفيذها في هذه المحادثة.

---

# القسم الأول: تقييم الطلبات (Orders Rating)

## 1. شرح التعديل
- **إضافة API تقييم الطلب** (`POST /api/user/orders/rate`):
  - إضافة `rateCustomerOrderSchema` في `src/validators/user/orders.ts`.
  - إضافة دالة `rateCustomerOrder` في `src/controllers/user/orders.ts`.
  - ربط المسار `POST /rate` في `src/routes/user/orders.ts` (محمي بـ `customerAuth`).
- **تحديث `getCustomerOrders`** (`GET /api/user/orders`):
  - إضافة الحقل `rate` (`number | null`) لكل طلب في الاستجابة.
- **تحديث `getCustomerOrderById`** (`GET /api/user/orders/:id`):
  - إضافة الحقلين `rate` (`number | null`) و `comment` (`string | null`) داخل كائن `order` في الاستجابة.

---

## 2. API تقييم الطلب (`Rate Order`)
يُتيح للعميل المسجّل تقييم طلبه وإضافة تعليق اختياري.  
**شروط التنفيذ**:
1. الطلب يجب أن يخص العميل المسجّل (`customer_id === req.user.id`) وألا تكون حالته `faild`.
2. حالة الطلب يجب أن تكون `delivered` فقط؛ وإلا يرجع خطأ `400 Bad Request`.

### Endpoint
```
POST /api/user/orders/rate
```

### Headers
| Header | Required | Description |
| :--- | :---: | :--- |
| `Authorization` | **Yes** | `Bearer <customer_access_token>` |
| `Content-Type` | **Yes** | `application/json` |
| `x-subdomain` | Yes* | الـ Subdomain الخاص بالمتجر (أو يُستخرج تلقائياً من الـ `Host` / `Origin` / `Custom Domain`) |

### Path Params & Query Params
لا يوجد.

### Request Body (`JSON`)
| Field | Type | Required | Validation | Description |
| :--- | :--- | :---: | :--- | :--- |
| `order_id` | `string` (UUID) | **Yes** | UUID صحيح | معرّف الطلب المراد تقييمه |
| `rate` | `number` | **Yes** | من `1` إلى `5` | التقييم من 1 إلى 5 |
| `comment` | `string \| null` | No | `trim()`, optional/nullable | تعليق العميل على الطلب (اختياري) |

#### Example Body
```json
{
  "order_id": "550e8400-e29b-41d4-a716-446655440000",
  "rate": 5,
  "comment": "المنتج ممتاز والتوصيل في الموعد"
}
```

### Success Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Order rated successfully",
    "order": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "rate": 5,
      "comment": "المنتج ممتاز والتوصيل في الموعد"
    }
  }
}
```

### Error Responses
- **`400 Bad Request`**:
  - فشل التحقق من البيانات (مثل `rate` أقل من 1 أو أكبر من 5 أو `order_id` غير صالح).
  - إذا كانت حالة الطلب ليست `delivered`: `"Only delivered orders can be rated"`.
- **`401 Unauthorized`**: إذا كان التوكن مفقوداً أو غير صالح.
- **`404 Not Found`**: إذا لم يُعثر على الطلب أو كان لا يخص العميل الحالي (`"Order not found"`).

---

## 3. التعديلات على `getCustomerOrders`

### Endpoint
```
GET /api/user/orders
```

### Headers
| Header | Required | Description |
| :--- | :---: | :--- |
| `Authorization` | **Yes** | `Bearer <customer_access_token>` |
| `x-subdomain` | Yes* | الـ Subdomain أو يُستخرج تلقائياً من الـ `Host` / `Custom Domain` |

### Query Params
`lang`, `page`, `limit`, `status`, `date_from`, `date_to`, `search`, `payment_method`, `payment_method_id` (كما هي، مع إضافة `rate` في الاستجابة).

### التعديل في الاستجابة (`200 OK`)
```json
{
  "success": true,
  "data": {
    "orders": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "order_number": 1042,
        "status": "delivered",
        "rate": 5,
        "...": "باقي الحقول كما هي"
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

## 4. التعديلات على `getCustomerOrderById`

### Endpoint
```
GET /api/user/orders/:id
```

### Headers
| Header | Required | Description |
| :--- | :---: | :--- |
| `Authorization` | **Yes** | `Bearer <customer_access_token>` |
| `x-subdomain` | Yes* | الـ Subdomain أو يُستخرج تلقائياً من الـ `Host` / `Custom Domain` |

### Path Params
| Param | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `id` | `string` (UUID) | **Yes** | معرّف الطلب |

### Query Params
| Param | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `lang` | `string` | No | كود اللغة المطلوبة |

### التعديل في الاستجابة (`200 OK`)
```json
{
  "success": true,
  "data": {
    "order": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "order_number": 1042,
      "status": "delivered",
      "rate": 5,
      "comment": "المنتج ممتاز والتوصيل في الموعد",
      "...": "باقي الحقول كما هي"
    }
  }
}
```

---

# القسم الثاني: جلب بيانات المتجر عبر الـ Custom Domain

## شرح التعديل
عند فتح العميل للمتجر عبر نطاق مخصص (مثل `https://myshop.com` أو `https://www.myshop.com`)، يقوم `tenantMiddleware` في `src/models/tenantDb.ts` تلقائياً بالتعرف على التاجر صاحب الدومين من جدول `central.users.custom_domain` وربط `req.db` بقاعدة بياناته، مما يضمن جلب بيانات هذا المتجر فقط في جميع APIs الـ `user` (المنتجات، الأقسام، السلة، الطلبات، إلخ) بدون الحاجة لإرسال `x-subdomain` يدوياً من المتصفح.

### مصادر التعرف المدعومة بالترتيب:
1. Header: `x-subdomain` أو `x-custom-domain` (أو Query: `?subdomain=...`).
2. `x-forwarded-host` / `Host` header (يطابق `custom_domain` أو يستخرج الـ `subdomain`).
3. `Origin` / `Referer` header (عند إرسال طلبات CORS من واجهة المتجر على الدومين المخصص إلى API مشترك).
