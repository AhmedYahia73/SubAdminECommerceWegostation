# توثيق تعديلات Branches & Suppliers & Points of Sale & Customers

توثيق كامل لكل التعديلات والـ APIs التي تم تنفيذها في هذه المحادثة، شامل الـ **Headers**, **Params**, **Body**, **Response**, والشرح.

---

## Headers المشتركة لكل الـ Endpoints

| Header | Required | الوصف | مثال |
| --- | --- | --- | --- |
| `Authorization` | نعم | توكن المصادقة (Bearer JWT) | `Bearer <token>` |
| `x-subdomain` | نعم (أو عبر الـ hostname) | اسم الـ tenant schema | `ahmed` |
| `Content-Type` | في POST/PUT | نوع البيانات (`application/json` أو `multipart/form-data` في `customers` عند رفع صورة) | `application/json` |

**Base URL:** `/api/sub_admin`

> **ملاحظة حول اللغة (`?lang=`):** في الـ endpoints التي ترجع بيانات مترجمة (مثل `cities.name`)، يتم تمرير `?lang=ar` أو `?lang=en`. إذا لم تكن اللغة المطلوبة موجودة يرجع النظام تلقائياً إلى أول لغة متاحة.

---

## ملخص سريع للتعديلات

| الموديول | نوع التعديل | التفاصيل |
| --- | --- | --- |
| **Branches** | إضافة حقل | إضافة `name_ar` في الداتابيز و`nameAr` في الـ API (إلزامي عند الإنشاء، واختياري عند التعديل، ومدعوم في البحث والـ select). |
| **Suppliers** | حذف + استبدال + Endpoint جديد | حذف `country`، واستبدال `city` بـ `city_id` (مرتبط بجدول `city`)، وإضافة `GET /lists`. |
| **Points of Sale** | إضافة حقول | إضافة `printer_name` و`printer_ip` في الداتابيز و`printerName` و`printerIp` في الـ API (إلزاميان عند الإنشاء، واختياريان عند التعديل). |
| **Customers** | حذف + استبدال + Relation + Endpoint جديد | حذف `country`، واستبدال `city` بـ `city_id` (مرتبط بجدول `city`)، وإرجاع `city: { id, name }` مترجم، وإضافة `GET /lists`. |

---

## 1. Branches (`/api/sub_admin/branches`)

### التعديل المنفذ
- إضافة عمود `name_ar` (`VARCHAR(255) NOT NULL`) في جدول `branch`.
- إضافة `nameAr` في الـ Body والـ Response والـ `select`.
- توسيع البحث (`search`) ليشمل `name` و`name_ar`.

### 1.1 List Branches
`GET /api/sub_admin/branches`

**Query Params:**
| Param | Type | Required | Default | الوصف |
| --- | --- | --- | --- | --- |
| `page` | number | لا | `1` | رقم الصفحة |
| `limit` | number | لا | `10` | عدد العناصر في الصفحة |
| `search` | string | لا | - | بحث في `name` أو `name_ar` |

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "uuid",
        "name": "Main Branch",
        "nameAr": "الفرع الرئيسي",
        "status": "active",
        "lat": 30.0444,
        "lng": 31.2357,
        "stock": 0,
        "showedStock": 0,
        "hideStock": 0,
        "financialAccountIds": ["uuid"],
        "financialAccounts": [
          {
            "id": "uuid",
            "name": "Cash",
            "nameAr": "نقدي",
            "isDefault": true,
            "status": "active"
          }
        ],
        "createdAt": "2026-12-22T07:00:00.000Z",
        "updatedAt": "2026-12-22T07:00:00.000Z"
      }
    ],
    "page": 1,
    "limit": 10,
    "total": 1
  }
}
```

### 1.2 Select Branches
`GET /api/sub_admin/branches/select`

يرجع الفروع النشطة (`status = "active"`) فقط.

**Response `200`:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "name": "Main Branch",
      "nameAr": "الفرع الرئيسي"
    }
  ]
}
```

### 1.3 Get Branch By ID
`GET /api/sub_admin/branches/:id`

**Path Params:**
| Param | Type | Required | الوصف |
| --- | --- | --- | --- |
| `id` | string (UUID) | نعم | معرّف الفرع |

**Response `200`:** نفس شكل عنصر واحد من `items` في `GET /branches` (متضمن `nameAr`).

### 1.4 Create Branch
`POST /api/sub_admin/branches`

**Body:**
| Field | Type | Required | الوصف |
| --- | --- | --- | --- |
| `name` | string (1..255) | نعم | اسم الفرع بالإنجليزية |
| `nameAr` | string (1..255) | نعم | اسم الفرع بالعربية (**جديد**) |
| `financialAccountIds` | string[] | نعم | الحسابات المالية المرتبطة بالفرع (يُضاف حساب الكاش الافتراضي تلقائياً) |
| `status` | `"active" \| "inactive"` | نعم | حالة الفرع |
| `lat` | number \| null | لا | خط العرض (يجب إرساله مع `lng` أو عدم إرسال الاثنين) |
| `lng` | number \| null | لا | خط الطول (يجب إرساله مع `lat` أو عدم إرسال الاثنين) |

**Example Body:**
```json
{
  "name": "Nasr City Branch",
  "nameAr": "فرع مدينة نصر",
  "financialAccountIds": [],
  "status": "active",
  "lat": 30.0561,
  "lng": 31.3301
}
```

**Response `201`:** نفس شكل عنصر الفرع متضمن `nameAr`.

### 1.5 Update Branch
`PUT /api/sub_admin/branches/:id`

**Path Params:** `id` (string, required)

**Body:** نفس حقول الإنشاء لكن كلها اختيارية (`optional`).

**Example Body:**
```json
{
  "nameAr": "فرع مدينة نصر الجديد"
}
```

**Response `200`:** بيانات الفرع بعد التحديث متضمنة `nameAr`.

### 1.6 Delete Branch
`DELETE /api/sub_admin/branches/:id`

**Path Params:** `id` (string, required)

**Response `200`:**
```json
{
  "success": true,
  "data": { "deleted": true }
}
```

---

## 2. Suppliers (`/api/sub_admin/suppliers`)

### التعديل المنفذ
- حذف عمود وحقل `country` نهائياً.
- استبدال `city` بـ `city_id` (`CHAR(36) NULL`, FK إلى `city.id` بـ `ON DELETE SET NULL`).
- التحقق من وجود المدينة في جدول `city` عند إرسال `city_id` في الإنشاء أو التعديل (يرجع `404 City not found` إن لم تكن موجودة).
- إضافة endpoint `GET /lists` لإرجاع قائمة المدن النشطة مترجمة.

### 2.1 Get Supplier Lists (جديد)
`GET /api/sub_admin/suppliers/lists`

**Query Params:**
| Param | Type | Required | الوصف |
| --- | --- | --- | --- |
| `lang` | string | لا | كود اللغة لترجمة اسم المدينة (مثال: `ar` أو `en`) |

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "cities": [
      {
        "id": "city-uuid",
        "name": "القاهرة"
      }
    ]
  }
}
```

### 2.2 List Suppliers
`GET /api/sub_admin/suppliers`

**Query Params:**
| Param | Type | Required | Default | الوصف |
| --- | --- | --- | --- | --- |
| `page` | number | لا | `1` | رقم الصفحة |
| `limit` | number | لا | `10` | عدد العناصر |
| `search` | string | لا | - | بحث في `name` أو `phone` |

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "uuid",
        "name": "Ahmed Supplier",
        "phone": "01000000000",
        "companyName": "Wego Supply",
        "email": "supplier@example.com",
        "address": "10 Main St",
        "city_id": "city-uuid",
        "debit": 0,
        "credit": 500,
        "balance": 500,
        "createdAt": "2026-12-22T07:00:00.000Z",
        "updatedAt": "2026-12-22T07:00:00.000Z"
      }
    ],
    "page": 1,
    "limit": 10,
    "total": 1
  }
}
```

### 2.3 Select Suppliers
`GET /api/sub_admin/suppliers/select`

**Response `200`:**
```json
{
  "success": true,
  "data": [
    { "id": "uuid", "name": "Ahmed Supplier" }
  ]
}
```

### 2.4 Get Supplier By ID
`GET /api/sub_admin/suppliers/:id`

**Path Params:** `id` (string, required)

**Response `200`:** نفس شكل عنصر واحد من `items` في `GET /suppliers` (بدون `country`، ومع `city_id`).

### 2.5 Create Supplier
`POST /api/sub_admin/suppliers`

**Body:**
| Field | Type | Required | الوصف |
| --- | --- | --- | --- |
| `name` | string (1..255) | نعم | اسم المورد |
| `phone` | string (1..50) | نعم | رقم الهاتف |
| `companyName` | string (max 255) \| null | لا | اسم الشركة |
| `email` | string (email, max 255) \| null | لا | البريد الإلكتروني |
| `address` | string (max 255) \| null | لا | العنوان |
| `city_id` | string (1..36) \| null | لا | معرّف المدينة (**بديل `city`**) |
| `debit` | number (>= 0) | لا | الرصيد المدين (الافتراضي `0`) |
| `credit` | number (>= 0) | لا | الرصيد الدائن (الافتراضي `0`) |

> تم حذف `country` و`city` — أي محاولة لإرسالهما سيتم رفضها لأن الـ schema تستخدم `.strict()`.

**Example Body:**
```json
{
  "name": "Ahmed Supplier",
  "phone": "01000000000",
  "companyName": "Wego Supply",
  "email": "supplier@example.com",
  "address": "10 Main St",
  "city_id": "city-uuid",
  "debit": 0,
  "credit": 500
}
```

**Response `201`:** بيانات المورد المنشأ.

### 2.6 Update Supplier
`PUT /api/sub_admin/suppliers/:id`

**Path Params:** `id` (string, required)

**Body:** نفس حقول الإنشاء (ما عدا `debit` و`credit`) لكن كلها اختيارية. إرسال `city_id: null` يمسح ربط المدينة.

**Example Body:**
```json
{
  "city_id": "new-city-uuid"
}
```

**Response `200`:** بيانات المورد بعد التحديث.

### 2.7 Delete Supplier
`DELETE /api/sub_admin/suppliers/:id`

**Path Params:** `id` (string, required)

**Response `200`:**
```json
{
  "success": true,
  "data": { "deleted": true }
}
```

---

## 3. Points of Sale (`/api/sub_admin/points-of-sale`)

### التعديل المنفذ
- إضافة عمودي `printer_name` و`printer_ip` (`VARCHAR(255) NOT NULL`) في جدول `point_of_sale`.
- إضافة `printerName` و`printerIp` كحقول مطلوبة عند الإنشاء، واختيارية عند التعديل، وظاهرة في الـ Response.

> تتطلب جميع مسارات `points-of-sale` تفعيل POS (`requirePosEnabled`).

### 3.1 List Points of Sale
`GET /api/sub_admin/points-of-sale`

**Query Params:**
| Param | Type | Required | Default | الوصف |
| --- | --- | --- | --- | --- |
| `page` | number | لا | `1` | رقم الصفحة |
| `limit` | number | لا | `10` | عدد العناصر |
| `search` | string | لا | - | بحث في `name` أو `name_ar` |

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "uuid",
        "name": "POS 1",
        "nameAr": "نقطة بيع 1",
        "branchId": "branch-uuid",
        "branchName": "Main Branch",
        "printType": "network",
        "printerHost": "9100",
        "printerName": "Epson TM-T20",
        "printerIp": "192.168.1.50",
        "status": "active",
        "financialAccountIds": ["uuid"],
        "financialAccounts": [
          { "id": "uuid", "name": "Cash", "nameAr": "نقدي", "isDefault": true }
        ],
        "openShiftId": null,
        "openCashiers": [],
        "createdAt": "2026-12-22T07:00:00.000Z",
        "updatedAt": "2026-12-22T07:00:00.000Z"
      }
    ],
    "page": 1,
    "limit": 10,
    "total": 1
  }
}
```

### 3.2 Select Points of Sale
`GET /api/sub_admin/points-of-sale/select`

**Response `200`:**
```json
{
  "success": true,
  "data": [
    { "id": "uuid", "name": "POS 1", "nameAr": "نقطة بيع 1" }
  ]
}
```

### 3.3 Get Point of Sale By ID
`GET /api/sub_admin/points-of-sale/:id`

**Path Params:** `id` (string, required)

**Response `200`:** نفس شكل عنصر واحد من `items` في `GET /points-of-sale` (متضمن `printerName` و`printerIp`).

### 3.4 Create Point of Sale
`POST /api/sub_admin/points-of-sale`

**Body:**
| Field | Type | Required | الوصف |
| --- | --- | --- | --- |
| `name` | string (1..255) | نعم | اسم نقطة البيع بالإنجليزية |
| `nameAr` | string (1..255) | نعم | اسم نقطة البيع بالعربية |
| `branchId` | string | نعم | معرّف الفرع (يجب أن يكون `active`) |
| `printType` | `"usb" \| "network"` | نعم | نوع الطابعة |
| `printerHost` | string (max 255) \| null | شرطي | مطلوب إذا `printType = "network"`، ويجب أن يكون `null` أو غير مرسل إذا `usb` |
| `printerName` | string (1..255) | **نعم (جديد)** | اسم الطابعة |
| `printerIp` | string (1..255) | **نعم (جديد)** | IP الطابعة |
| `status` | `"active" \| "inactive"` | نعم | حالة نقطة البيع |
| `financialAccountIds` | string[] (min 1) | نعم | الحسابات المالية المرتبطة بالفرع |

**Example Body:**
```json
{
  "name": "POS 1",
  "nameAr": "نقطة بيع 1",
  "branchId": "branch-uuid",
  "printType": "network",
  "printerHost": "9100",
  "printerName": "Epson TM-T20",
  "printerIp": "192.168.1.50",
  "status": "active",
  "financialAccountIds": ["account-uuid"]
}
```

**Response `201`:** بيانات نقطة البيع المنشأة متضمنة `printerName` و`printerIp`.

### 3.5 Update Point of Sale
`PUT /api/sub_admin/points-of-sale/:id`

**Path Params:** `id` (string, required)

**Body:** نفس حقول الإنشاء لكن كلها اختيارية (`optional`).

**Example Body:**
```json
{
  "printerName": "Epson TM-T88",
  "printerIp": "192.168.1.55"
}
```

**Response `200`:** بيانات نقطة البيع بعد التحديث.

### 3.6 Delete Point of Sale
`DELETE /api/sub_admin/points-of-sale/:id`

**Path Params:** `id` (string, required)

**Response `200`:**
```json
{
  "success": true,
  "data": { "deleted": true }
}
```

---

## 4. Customers (`/api/sub_admin/customers`)

### التعديل المنفذ
- حذف عمود وحقل `country` نهائياً.
- استبدال `city` بـ `city_id` (`CHAR(36) NULL`, FK إلى `city.id` بـ `ON DELETE SET NULL`).
- التحقق من وجود المدينة في جدول `city` عند إرسال `city_id` في الإنشاء أو التعديل (يرجع `404 City not found` إن لم تكن موجودة).
- عمل `LEFT JOIN` مع جدول `city` في `getAllCustomers` و`getCustomerById` لإرجاع `city: { id, name }` مترجم حسب `?lang=...` (أو `null`).
- إضافة endpoint `GET /lists` لإرجاع قوائم `cities` و`customer_groups`.

### 4.1 Get Customer Lists (جديد)
`GET /api/sub_admin/customers/lists`

**Query Params:**
| Param | Type | Required | الوصف |
| --- | --- | --- | --- |
| `lang` | string | لا | كود اللغة لترجمة أسماء المدن |

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "cities": [
      { "id": "city-uuid", "name": "القاهرة" }
    ],
    "customer_groups": [
      { "id": "group-uuid", "name": "VIP" }
    ]
  }
}
```

### 4.2 List Customers
`GET /api/sub_admin/customers`

**Query Params:**
| Param | Type | Required | Default | الوصف |
| --- | --- | --- | --- | --- |
| `page` | number | لا | `1` | رقم الصفحة |
| `limit` | number | لا | `10` | عدد العناصر |
| `search` | string | لا | - | بحث في `name` أو `phone` أو `whats_app` أو `email` |
| `lang` | string | لا | - | لغة عرض `city.name` |

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "customers": [
      {
        "id": "uuid",
        "name": "Mohamed Ali",
        "phone": "01012345678",
        "whats_app": "01012345678",
        "email": "mohamed@example.com",
        "address": "15 Tahrir St",
        "city_id": "city-uuid",
        "city": {
          "id": "city-uuid",
          "name": "القاهرة"
        },
        "note": null,
        "groupId": "group-uuid",
        "order_num": 3,
        "order_sum": 1500,
        "image": null,
        "createdAt": "2026-12-22T07:00:00.000Z",
        "updatedAt": "2026-12-22T07:00:00.000Z"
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

### 4.3 Select Customers
`GET /api/sub_admin/customers/select`

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "customers": [
      { "id": "uuid", "name": "Mohamed Ali" }
    ]
  }
}
```

### 4.4 Get Customer By ID
`GET /api/sub_admin/customers/:id`

**Path Params:**
| Param | Type | Required | الوصف |
| --- | --- | --- | --- |
| `id` | string (UUID) | نعم | معرّف العميل |

**Query Params:**
| Param | Type | Required | الوصف |
| --- | --- | --- | --- |
| `lang` | string | لا | لغة عرض `city.name` |

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "customer": {
      "id": "uuid",
      "name": "Mohamed Ali",
      "phone": "01012345678",
      "whats_app": "01012345678",
      "email": "mohamed@example.com",
      "address": "15 Tahrir St",
      "city_id": "city-uuid",
      "city": {
        "id": "city-uuid",
        "name": "القاهرة"
      },
      "note": null,
      "groupId": "group-uuid",
      "order_num": 3,
      "order_sum": 1500,
      "image": null,
      "createdAt": "2026-12-22T07:00:00.000Z",
      "updatedAt": "2026-12-22T07:00:00.000Z"
    }
  }
}
```

### 4.5 Create Customer
`POST /api/sub_admin/customers`

يدعم `application/json` أو `multipart/form-data` (عند رفع صورة في حقل `image`).

**Body:**
| Field | Type | Required | الوصف |
| --- | --- | --- | --- |
| `name` | string | نعم | اسم العميل |
| `phone` | string | نعم | رقم الهاتف (فريد) |
| `whats_app` | string \| null | لا | رقم الواتساب |
| `email` | string (email) \| null | لا | البريد الإلكتروني (فريد) |
| `address` | string (max 255) \| null | لا | العنوان |
| `city_id` | string (1..36) \| null | لا | معرّف المدينة (**بديل `city`**) |
| `note` | string \| null | لا | ملاحظات |
| `groupId` | string \| null | لا | معرّف مجموعة العميل |
| `order_num` | number (int) | لا | عدد الطلبات |
| `order_sum` | number (int) | لا | إجمالي قيمة الطلبات |
| `image` | file / string URL \| null | لا | صورة العميل (بدون Base64) |
| `password` | string (min 6) \| null | لا | كلمة المرور |

**Example Body:**
```json
{
  "name": "Mohamed Ali",
  "phone": "01012345678",
  "whats_app": "01012345678",
  "email": "mohamed@example.com",
  "address": "15 Tahrir St",
  "city_id": "city-uuid",
  "groupId": "group-uuid"
}
```

**Response `201`:**
```json
{
  "success": true,
  "data": {
    "message": "Customer created successfully"
  }
}
```

### 4.6 Update Customer
`PUT /api/sub_admin/customers/:id`

**Path Params:** `id` (string UUID, required)

**Body:** نفس حقول الإنشاء لكن كلها اختيارية. إرسال `city_id: null` يمسح ربط المدينة.

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "message": "Customer updated successfully"
  }
}
```

### 4.7 Delete / Bulk Delete Customers
- `DELETE /api/sub_admin/customers/:id` — حذف عميل واحد.
- `POST /api/sub_admin/customers/bulk-delete` أو `DELETE /api/sub_admin/customers/bulk` — Body: `{ "ids": ["uuid1", "uuid2"] }`.

---

## 5. ملاحظات الداتابيز والـ Migration

1. تم تحديث تعريفات الجداول للـ tenants الجدد في **كلا المشروعين** (`SubAdminECommerce` و`ECommerce`):
   - `src/services/tenantSchema/definitions/v1_1Core.ts` (`branch`, `supplier`).
   - `src/services/tenantSchema/definitions/v1_1Pos.ts` (`point_of_sale`).
   - `src/services/tenantSchemaService.ts` (`customer`).
2. لتحديث قواعد بيانات الـ tenants الحالية بعد تشغيل MySQL، نفّذ:
   ```bash
   npm run db:migrate:tenants
   ```
3. لأن سكربت الـ migration يضيف الأعمدة الناقصة فقط ولا يحذف الأعمدة القديمة، يمكن تنفيذ التالي على كل tenant schema قديم لإزالة `country` و`city`:
   ```sql
   ALTER TABLE `supplier` DROP COLUMN `country`, DROP COLUMN `city`;
   ALTER TABLE `customer` DROP COLUMN `country`, DROP COLUMN `city`;
   ```
