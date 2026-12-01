# User API Documentation (تعديلات الشات الحالي فقط)

هذا الملف يوثّق فقط الإضافات والتعديلات التي تمت على مستوى الـ **User (Storefront)** في هذه الجلسة:
1. إضافة API إرسال رسالة تواصل (**Contact**) بدون Authentication وبحد أقصى 3 رسائل كل 5 دقائق.
2. دعم الحالتين الجديدتين `out_for_deliver` و `delivered` في فلتر استرجاع طلبات العميل (**Orders**).

---

## 1. Contact API (`/api/user/contacts`)

### 1.1 إرسال رسالة تواصل (بدون Auth + Rate Limit)
- **Endpoint**: `POST /api/user/contacts`
- **Auth**: لا يتطلب Token (Public endpoint).
- **Rate Limit**: بحد أقصى **3 رسائل كل 5 دقائق** لكل IP + Subdomain. عند التجاوز يتم إرجاع `429 Too Many Requests`.

#### Headers
| Header | Required | Description |
| :--- | :--- | :--- |
| `x-subdomain` | Yes (or via subdomain host) | اسم الـ tenant (مثلاً `ahmed`) لتحديد قاعدة البيانات الخاصة بالمتجر |
| `Content-Type` | Yes | `application/json` |

#### Body
| Field | Type | Required | Constraints | Description |
| :--- | :--- | :--- | :--- | :--- |
| `f_name` | string | Yes | min 1, max 255 | الاسم الأول |
| `l_name` | string | Yes | min 1, max 255 | الاسم الأخير |
| `phone` | string | Yes | min 1, max 50 | رقم الهاتف |
| `email` | string | Yes | valid email, max 255 | البريد الإلكتروني |
| `title` | string | Yes | min 1, max 255 | عنوان الرسالة |
| `message` | string | Yes | min 1 (text) | نص الرسالة |

```json
{
  "f_name": "Ahmed",
  "l_name": "Ali",
  "phone": "01012345678",
  "email": "ahmed@example.com",
  "title": "استفسار عن منتج",
  "message": "هل المنتج متوفر حالياً؟"
}
```

#### Success Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "message": "Contact message sent successfully",
    "contact": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "f_name": "Ahmed",
      "l_name": "Ali",
      "phone": "01012345678",
      "email": "ahmed@example.com",
      "title": "استفسار عن منتج",
      "message": "هل المنتج متوفر حالياً؟"
    }
  }
}
```

#### Rate Limit Exceeded Response (`429 Too Many Requests`)
```json
{
  "success": false,
  "error": {
    "code": 429,
    "message": "Too many contact messages sent. Please try again after 5 minutes."
  }
}
```

---

## 2. Orders API (`/api/user/orders`) — تعديلات الحالات الجديدة

### 2.1 فلترة طلبات العميل بالحالات الجديدة
- **Endpoint**: `GET /api/user/orders`
- **الوصف**: تم تحديث فلتر `status` ليقبل الحالتين الجديدتين `out_for_deliver` و `delivered`.

#### Headers
| Header | Required | Description |
| :--- | :--- | :--- |
| `x-subdomain` | Yes (or via subdomain host) | اسم الـ tenant |
| `Authorization` | Yes | `Bearer <customer_jwt_token>` (`customerAuth`) |

#### Query Params
| Param | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `status` | enum | No | القيم المتاحة: `pending`, `approve`, `reject`, `canceled`, `returned`, `out_for_deliver`, `delivered` |
| `lang` | string | No | رمز اللغة (مثل `ar` أو `en`) |
| `page` | string (digits) | No | رقم الصفحة |
| `limit` | string (digits) | No | عدد العناصر |
| `date_from` | string (date/ISO) | No | بداية الفترة |
| `date_to` | string (date/ISO) | No | نهاية الفترة |
| `search` | string | No | بحث برقم الطلب أو الاسم أو الهاتف |
| `payment_method` | string | No | فلترة باسم وسيلة الدفع |
| `payment_method_id` | string (UUID) | No | فلترة بمعرف وسيلة الدفع |

---

## ملخص التعديلات التقنية (Files Changed)
- **Contacts (User)**:
  - `src/middlewares/contactRateLimiter.ts`: Middleware لتحديد الإرسال بـ 3 رسائل كل 5 دقائق.
  - `src/validators/user/contacts.ts`: التحقق من حقول `f_name`, `l_name`, `phone`, `email`, `title`, `message`.
  - `src/controllers/user/contacts.ts`: حفظ رسالة التواصل في جدول `contacts`.
  - `src/routes/user/contacts.ts` وربطه في `src/routes/user/index.ts`.
- **Orders (User)**:
  - `src/validators/user/orders.ts`: إضافة `out_for_deliver` و `delivered` في `userOrdersQuerySchema`.
  - `src/controllers/user/orders.ts`: إضافة `out_for_deliver` و `delivered` إلى `VisibleOrderStatus`.
