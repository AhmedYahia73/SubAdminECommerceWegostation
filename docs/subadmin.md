# Sub-Admin API Documentation (تعديلات الشات الحالي فقط)

هذا الملف يوثّق فقط الإضافات والتعديلات التي تمت على مستوى الـ **Sub-Admin** في هذه الجلسة:
1. إضافة موديول **Contacts** (عرض مع Pagination بدون `message`، عرض التفاصيل بالـ `id` مع `message`، والحذف).
2. إضافة حالتين جديدتين للطلبات (**Orders**): `out_for_deliver` و `delivered`.

---

## Headers المشتركة لجميع Endpoints الـ Sub-Admin

| Header | Required | Description |
| :--- | :--- | :--- |
| `x-subdomain` | Yes (or via subdomain host) | اسم الـ tenant (مثلاً `ahmed`) لتحديد قاعدة البيانات الخاصة بالمتجر |
| `Authorization` | Yes | `Bearer <admin_jwt_token>` (يتم التحقق عبر `checkOnlyAdmin()`) |
| `Content-Type` | When sending JSON body | `application/json` |

---

## 1. Contacts APIs (`/api/sub_admin/contacts`)

### 1.1 جلب رسائل التواصل مع Pagination (بدون `message`)
- **Endpoint**: `GET /api/sub_admin/contacts`
- **الوصف**: يعرض رسائل التواصل مرتبة من الأحدث إلى الأقدم مع `pagination`، ولا يُرجع حقل `message` لتخفيف حجم الاستجابة.

#### Query Params
| Param | Type | Required | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `page` | string (digits) | No | `1` | رقم الصفحة |
| `limit` | string (digits) | No | `10` | عدد العناصر في الصفحة |

#### Success Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "contacts": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "f_name": "Ahmed",
        "l_name": "Ali",
        "phone": "01012345678",
        "email": "ahmed@example.com",
        "title": "استفسار عن طلب",
        "createdAt": "2026-12-01T09:00:00.000Z",
        "updatedAt": "2026-12-01T09:00:00.000Z"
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

### 1.2 جلب رسالة تواصل واحدة بالـ ID (شاملة `message`)
- **Endpoint**: `GET /api/sub_admin/contacts/:id`
- **الوصف**: يعرض جميع بيانات الرسالة بما فيها حقل `message`.

#### Path Params
| Param | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `id` | string (UUID) | Yes | معرف الرسالة |

#### Success Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "contact": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "f_name": "Ahmed",
      "l_name": "Ali",
      "phone": "01012345678",
      "email": "ahmed@example.com",
      "title": "استفسار عن طلب",
      "message": "تفاصيل الرسالة كاملة هنا...",
      "createdAt": "2026-12-01T09:00:00.000Z",
      "updatedAt": "2026-12-01T09:00:00.000Z"
    }
  }
}
```

#### Error Response (`404 Not Found`)
```json
{
  "success": false,
  "error": {
    "code": 404,
    "message": "Contact not found"
  }
}
```

---

### 1.3 حذف رسالة تواصل بالـ ID
- **Endpoint**: `DELETE /api/sub_admin/contacts/:id`
- **الوصف**: يحذف رسالة واحدة محددة بالـ `id`.

#### Path Params
| Param | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `id` | string (UUID) | Yes | معرف الرسالة |

#### Success Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Contact deleted successfully"
  }
}
```

---

### 1.4 حذف مجموعة رسائل أو جميع الرسائل
- **Endpoint**: `DELETE /api/sub_admin/contacts`
- **الوصف**: إذا تم إرسال `ids` في الـ Body يحذف الرسائل المحددة فقط، وإذا لم يُرسل يحذف جميع رسائل التواصل.

#### Body (Optional)
```json
{
  "ids": [
    "550e8400-e29b-41d4-a716-446655440000"
  ]
}
```

#### Success Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "1 contact(s) deleted successfully",
    "deletedCount": 1
  }
}
```

---

## 2. Orders APIs (`/api/sub_admin/orders`) — تعديلات الحالات الجديدة

تمت إضافة الحالتين:
- `out_for_deliver`
- `delivered`

### 2.1 تغيير حالة الطلب (Change Order Status)
- **Endpoint**: `PATCH /api/sub_admin/orders/:id/status`
- **الوصف**: تغيير حالة الطلب مع دعم الحالتين الجديدتين `out_for_deliver` و `delivered`.

#### Path Params
| Param | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `id` | string (UUID) | Yes | معرف الطلب |

#### Body
| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `status` | enum | Yes | القيم المتاحة: `pending`, `approve`, `reject`, `faild`, `canceled`, `returned`, `out_for_deliver`, `delivered` |
| `reject_reason` | string \| null | Conditional | مطلوب فقط إذا كانت `status` تساوي `canceled` أو `reject` |

```json
{
  "status": "out_for_deliver"
}
```

#### Success Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Order status updated successfully",
    "status": "out_for_deliver",
    "reject_reason": null
  }
}
```

---

### 2.2 فلترة الطلبات بالحالات الجديدة
- **Endpoint 1**: `GET /api/sub_admin/orders?lang=ar&status=out_for_deliver` (أو `status=delivered`)
- **Endpoint 2**: `GET /api/sub_admin/orders/out_for_deliver`
- **Endpoint 3**: `GET /api/sub_admin/orders/delivered`

#### Query Params
| Param | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `lang` | string | Yes | رمز اللغة (مثل `ar` أو `en`) |
| `page` | string (digits) | No | رقم الصفحة |
| `limit` | string (digits) | No | عدد العناصر |
| `date_from` | string (date/ISO) | No | بداية الفترة |
| `date_to` | string (date/ISO) | No | نهاية الفترة |
| `search` | string | No | بحث بالاسم أو الهاتف أو رقم الطلب |
| `customer_id` | string (UUID) | No | فلترة بعميل محدد |
| `payment_method` | string | No | فلترة باسم وسيلة الدفع |
| `payment_method_id` | string (UUID) | No | فلترة بمعرف وسيلة الدفع |

---

### 2.3 تحديث إحصائيات الطلبات والـ Dashboard
- **`GET /api/sub_admin/orders/counts`**: أصبح كائن `counts` يتضمن `out_for_deliver` و `delivered`.
- **`GET /api/sub_admin/dashboard`**: أصبح كائن `ordersByStatus` يتضمن `out_for_deliver` و `delivered`.

---

## ملخص التعديلات التقنية (Files Changed)
- **Model & Schema**:
  - إنشاء `src/models/tenant/contacts.ts` وتصديره في `src/models/tenant/index.ts`.
  - تحديث `src/models/tenant/orders.ts` لإضافة `out_for_deliver` و `delivered` إلى `mysqlEnum`.
  - تحديث `src/services/tenantSchemaService.ts` في مشروعي `SubAdminECommerce` و `ECommerce` لإضافة جدول `contacts` وتحديث `ENUM` عمود `status` في `orders`.
- **Contacts (Sub-Admin)**:
  - `src/validators/sub_admin/contacts.ts`
  - `src/controllers/sub_admin/contacts.ts`
  - `src/routes/sub_admin/contacts.ts` وربطه في `src/routes/sub_admin/index.ts`.
- **Orders & Dashboard (Sub-Admin)**:
  - `src/validators/sub_admin/orders.ts`
  - `src/controllers/sub_admin/orders.ts`
  - `src/routes/sub_admin/orders.ts`
  - `src/controllers/sub_admin/dashboard.ts`
