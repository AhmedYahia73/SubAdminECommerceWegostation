# توثيق Sub-Admin APIs والتعديلات (Orders Rating + Custom Domains)

هذا الملف يوثّق جميع التعديلات و الـ APIs الخاصة بـ `sub_admin` التي تم تنفيذها في هذه المحادثة.

---

# القسم الأول: تقييمات الطلبات (Orders Rating)

## 1. شرح التعديل على قاعدة البيانات والمشروع
- **جدول `orders` (Tenant Schema)** في `src/models/tenant/orders.ts`:
  - إضافة عمود `rate`: نوع `DECIMAL(3, 2)` (Nullable) لتخزين تقييم الطلب.
  - إضافة عمود `comment`: نوع `TEXT` (Nullable) لتخزين تعليق العميل على الطلب.
- **مزامنة الـ Schema للـ Multi-Tenancy**:
  - تحديث `TENANT_TABLE_DEFINITIONS` في `SubAdminECommerce/src/services/tenantSchemaService.ts` و `ECommerce/src/services/tenantSchemaService.ts` لضمان إنشاء العمودين لأي Tenant جديد، ودعم الترحيل للـ Tenants الحالية عبر `npm run db:migrate:tenants`.
- **الـ Controller و الـ Route**:
  - إضافة `getRatedOrders` في `src/controllers/sub_admin/orders.ts` عبر `fetchOrdersWithFilters(req, res, undefined, true)`.
  - تسجيل `GET /rated` في `src/routes/sub_admin/orders.ts` قبل مسار `/:id`.

## 2. API عرض الطلبات المُقيّمة (`Get Rated Orders`)
يعرض الطلبات التي تحتوي على تقييم (`rate IS NOT NULL`) باستثناء الطلبات ذات الحالة `faild`، مرتبة تنازلياً حسب `createdAt`، بنفس بنية `getAllOrders` مع إضافة `rate` و `comment`، وبنظام Pagination (حد افتراضي 10 عناصر).

### Endpoint
```
GET /api/sub_admin/orders/rated
```

### Headers
| Header | Required | Description |
| :--- | :---: | :--- |
| `Authorization` | **Yes** | `Bearer <sub_admin_access_token>` |
| `x-subdomain` | Yes* | الـ Subdomain الخاص بالمتجر (أو يُستخرج تلقائياً من الـ `Host` أو `Custom Domain`) |

### Path Params
لا يوجد.

### Query Params
| Param | Type | Required | Default | Description |
| :--- | :--- | :---: | :---: | :--- |
| `lang` | `string` | **Yes** | - | كود اللغة المطلوبة (مثل `ar` أو `en`) |
| `page` | `integer` (digits) | No | `1` | رقم الصفحة |
| `limit` | `integer` (digits) | No | `10` | عدد العناصر في الصفحة |
| `status` | `enum` | No | - | `pending`, `approve`, `reject`, `canceled`, `returned`, `out_for_deliver`, `delivered` |
| `date_from` | `string` (date) | No | - | فلترة من تاريخ معين |
| `date_to` | `string` (date) | No | - | فلترة إلى تاريخ معين |
| `search` | `string` | No | - | بحث برقم الطلب أو اسم/هاتف العميل |
| `customer_id` | `UUID` | No | - | فلترة بمعرّف العميل |
| `payment_method` | `string` | No | - | فلترة بنوع الدفع |
| `payment_method_id` | `UUID` | No | - | فلترة بمعرّف وسيلة الدفع |

### Request Body
لا يوجد (`GET`).

### Success Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "orders": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "order_number": 1042,
        "price": 500,
        "discount": 50,
        "tax": 0,
        "final_price": 500,
        "shiping_price": 50,
        "payment_method": "manuel",
        "transaction_id": null,
        "payment_method_details": {
          "id": "660e8400-e29b-41d4-a716-446655440001",
          "name": "الدفع عند الاستلام"
        },
        "receipt": null,
        "customer_id": "770e8400-e29b-41d4-a716-446655440002",
        "customer_name": "Ahmed Ali",
        "customer_phone": "01000000000",
        "status": "delivered",
        "reject_reason": null,
        "is_guest": false,
        "shiping": null,
        "shiping_status": null,
        "shipping_tracking_number": null,
        "rate": 5,
        "comment": "توصيل سريع وجودة ممتازة",
        "createdAt": "2026-12-01T10:00:00.000Z",
        "updatedAt": "2026-12-01T11:30:00.000Z"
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

# القسم الثاني: النطاقات المخصصة (Custom Domains)

## 1. شرح التعديل على قاعدة البيانات والبنية التحتية
- **جدول `users` المركزي (Central DB)** في `SubAdminECommerce/src/models/central/users.ts` و `ECommerce/src/models/central/users.ts`:
  - `custom_domain`: `VARCHAR(255) UNIQUE NULL` لتخزين الدومين المخصص للتاجر.
  - `custom_domain_status`: `ENUM('pending_dns', 'active', 'failed', 'disabled') NULL`.
  - `custom_domain_ssl`: `BOOLEAN NOT NULL DEFAULT 0`.
  - `custom_domain_created_at`: `TIMESTAMP NULL`.
  - `custom_domain_verified_at`: `TIMESTAMP NULL`.
  - تم تحديث `setup.ts` و `syncCentralSchema.ts` في المشروعين لإضافة هذه الأعمدة عند تشغيل `npm run db:migrate`.
- **خدمات Plesk والخلفية**:
  - `src/services/pleskService.ts`: ينشئ/يحدّث الـ Website في Plesk تحت الـ webspace `wegostores.com` ويوجه الـ `-www-root` إلى `httpdocs/public` (`/var/www/vhosts/wegostores.com/httpdocs/public`)، ويعطل Node.js (Passenger) للدومين الثابت، ويتحقق من الـ DNS ويصدر SSL عبر `sslit`.
  - `src/services/customDomainBackgroundService.ts`: يتابع انتشار الـ DNS في الخلفية ويصدر شهادة SSL تلقائياً فور التوجيه، ويبدأ عند تشغيل السيرفر في `src/server.ts`.
- **التعرف التلقائي على التاجر (`Tenant Resolution`)**:
  - تحديث `src/models/tenantDb.ts` (`findTenantByCustomDomain` و `resolveTenantFromRequest`) و `src/utils/socket.ts` بحيث أي طلب قادم من `custom_domain` (عبر `Host` أو `Origin` أو `Referer` أو `x-custom-domain` أو `x-subdomain`) يتم ربطه تلقائياً بقاعدة بيانات التاجر صاحب الدومين.
- **الـ Validator، الـ Controller، والـ Routes**:
  - `src/validators/sub_admin/customDomains.ts`
  - `src/controllers/sub_admin/customDomains.ts`
  - `src/routes/sub_admin/customDomains.ts` (مربوط على `/api/sub_admin/custom_domains` ومحمية كلها بـ `checkOnlyAdmin()`).

---

## 2. APIs الـ Custom Domains

### المشترك في كل الـ Endpoints
#### Headers
| Header | Required | Description |
| :--- | :---: | :--- |
| `Authorization` | **Yes** | `Bearer <sub_admin_access_token>` |
| `x-subdomain` | Yes* | الـ Subdomain الخاص بالمتجر (أو يُستخرج من `Host` / `Custom Domain`) |
| `Content-Type` | `application/json` | مطلوب في طلبات `POST` |

---

### 2.1 جلب إعدادات الـ DNS للسيرفر (`Get Server DNS Info`)
يعرض عنوان IP السيرفر وسجلات الـ DNS المطلوبة (`A` و `CNAME`) التي يجب على التاجر إضافتها في لوحة تحكم الدومين.

- **Endpoint**: `GET /api/sub_admin/custom_domains/server-info`
- **Params / Query / Body**: لا يوجد.
- **Success Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "serverIp": "192.0.2.10",
    "cnameTarget": "wegostores.com",
    "wwwRoot": "httpdocs/public",
    "dnsRecords": [
      {
        "type": "A",
        "host": "@",
        "value": "192.0.2.10",
        "description": "Points the root domain (e.g. yourdomain.com) to the server IP"
      },
      {
        "type": "CNAME",
        "host": "www",
        "value": "wegostores.com",
        "description": "Points the www subdomain (e.g. www.yourdomain.com) to wegostores.com"
      }
    ],
    "instructions": {
      "ar": "...",
      "en": "..."
    }
  }
}
```

---

### 2.2 عرض الدومين المخصص للتاجر (`List Custom Domains`)
يعرض بيانات الدومين المخصص المسجل للتاجر الحالي.

- **Endpoint**: `GET /api/sub_admin/custom_domains`
- **Params / Query / Body**: لا يوجد.
- **Success Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "total": 1,
    "domains": [
      {
        "id": "tenant-uuid",
        "name": "Ahmed Store",
        "subdomain": "ahmed",
        "custom_domain": "myshop.com",
        "custom_domain_status": "active",
        "custom_domain_ssl": true,
        "custom_domain_created_at": "2026-12-01T11:20:00.000Z",
        "custom_domain_verified_at": "2026-12-01T11:21:00.000Z"
      }
    ]
  }
}
```

---

### 2.3 ربط دومين مخصص (`Assign Custom Domain`)
يربط دومين مخصص بالتاجر الحالي، ينشئ الموقع في Plesk على `httpdocs/public`، يحفظ الدومين في `central.users`، يفحص الـ DNS، ويصدر SSL فوراً أو يشغّل مراقبة في الخلفية.

- **Endpoint**: `POST /api/sub_admin/custom_domains`
- **Path / Query Params**: لا يوجد.
- **Request Body (`JSON`)**:
| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `custom_domain` | `string` | **Yes** | اسم الدومين (مثل `myshop.com` أو `www.myshop.com`). يُمنع استخدام `wegostores.com` أو أي subdomain تابع له. |

```json
{
  "custom_domain": "myshop.com"
}
```

- **Success Response (`201 Created`)**:
```json
{
  "success": true,
  "data": {
    "message": "Custom domain assigned and Plesk website created. Please update your domain DNS records as indicated.",
    "tenant_id": "tenant-uuid",
    "subdomain": "ahmed",
    "target_url": "https://ahmed.wegostores.com",
    "custom_domain": "myshop.com",
    "status": "pending_dns",
    "plesk_result": { "...": "..." },
    "dns_status": {
      "pointed": false,
      "currentIps": [],
      "expectedIp": "192.0.2.10"
    },
    "ssl_result": null,
    "dns_instructions": [
      { "type": "A", "host": "@", "value": "192.0.2.10", "description": "..." },
      { "type": "CNAME", "host": "www", "value": "wegostores.com", "description": "..." }
    ]
  }
}
```
- **Error Responses**:
  - `400 Bad Request`: صيغة الدومين غير صالحة أو الدومين محجوز.
  - `409 Conflict`: الدومين مرتبط بالفعل بتاجر آخر.
  - `500 Internal Server Error`: فشل إنشاء الموقع في Plesk.

---

### 2.4 حذف الدومين المخصص (`Remove Custom Domain`)
يحذف الدومين من `central.users` (ويضبط `custom_domain_status = "disabled"`) ويحذف الموقع من Plesk.

- **Endpoint**: `DELETE /api/sub_admin/custom_domains/:id`
- **Path Params**:
| Param | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `id` | `UUID` | **Yes** | معرّف التاجر (`tenant_id` / `user.id`) |

- **Body / Query**: لا يوجد.
- **Success Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "message": "Custom domain \"myshop.com\" removed successfully",
    "domain": "myshop.com",
    "plesk_result": { "success": true }
  }
}
```
- **Error Responses**:
  - `403 Forbidden`: إذا كان `:id` لا يطابق التاجر الحالي.
  - `400 Bad Request`: إذا لم يكن للتاجر دومين مخصص.

---

### 2.5 فحص انتشار الـ DNS (`Verify Custom Domain DNS`)
يفحص الـ DNS للدومين المخصص، وإذا كان موجّهاً للسيرفر يفعّل الحالة (`active`) ويثبت شهادة SSL تلقائياً إن لم تكن مثبتة.

- **Endpoint**: `POST /api/sub_admin/custom_domains/:id/verify-dns`
- **Path Params**:
| Param | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `id` | `UUID` | **Yes** | معرّف التاجر (`tenant_id`) |

- **Body / Query**: لا يوجد.
- **Success Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "message": "DNS verified successfully! Domain is active.",
    "domain": "myshop.com",
    "pointed": true,
    "current_ips": ["192.0.2.10"],
    "expected_ip": "192.0.2.10",
    "status": "active",
    "ssl_installed": true,
    "ssl_result": { "...": "..." }
  }
}
```

---

### 2.6 إصدار شهادة SSL (`Install Custom Domain SSL`)
يصدر شهادة SSL عبر Plesk SSL It! للدومين المخصص بشرط أن يكون الـ DNS موجهاً للسيرفر بالفعل.

- **Endpoint**: `POST /api/sub_admin/custom_domains/:id/ssl`
- **Path Params**:
| Param | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `id` | `UUID` | **Yes** | معرّف التاجر (`tenant_id`) |

- **Body / Query**: لا يوجد.
- **Success Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "message": "SSL certificate installed successfully for myshop.com",
    "domain": "myshop.com",
    "ssl_result": { "...": "..." }
  }
}
```
- **Error Responses**:
  - `400 Bad Request`: إذا لم يكن الـ DNS موجهاً للسيرفر بعد.
  - `404 Not Found`: إذا لم يوجد دومين مخصص للتاجر.
