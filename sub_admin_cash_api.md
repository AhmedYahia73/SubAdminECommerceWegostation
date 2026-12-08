# Sub-Admin Cash Settings API Documentation

> توثيق التعديلات والـ APIs الخاصة بإعدادات الدفع النقدي (**Cash**) للـ **Sub-Admin** (التغييرات غير المرفوعة على GitHub).

---

## 1. شرح التعديلات (Summary of Changes)

1. **إضافة جدول `cash` في قاعدة بيانات الـ Tenant**:
   - ملف الموديل: `src/models/tenant/cash.ts` (وتم تصديره في `src/models/tenant/index.ts`).
   - الحقول:
     - `id`: `CHAR(36)` (UUID تلقائي - Primary Key)
     - `name`: `VARCHAR(255)` (مطلوب - اسم طريقة الدفع النقدي)
     - `status`: `BOOLEAN` (افتراضي `true` - لتفعيل أو تعطيل الدفع النقدي)
     - `logo`: `VARCHAR(500)` (اختياري - رابط اللوجو)
     - `created_at` / `updated_at`: `TIMESTAMP`
   - تم تحديث `TENANT_TABLE_DEFINITIONS` (جدول رقم 45) في:
     - `SubAdminECommerce/src/services/tenantSchemaService.ts`
     - `ECommerce/src/services/tenantSchemaService.ts`
   - > **ملاحظة:** يجب تشغيل `npm run db:migrate:tenants` لتطبيق الجدول الجديد على الـ Tenants الحاليين.

2. **إضافة Endpoints إدارة الـ Cash للـ Sub-Admin**:
   - الراوتر: `src/routes/sub_admin/cash.ts` (مربوط في `src/routes/sub_admin/index.ts` على المسار `/api/sub_admin/cash`).
   - الكنترولر: `src/controllers/cash.ts`.
   - الفاليديشن (Zod): `src/validators/cash.ts`.

3. **مراجعة الكود والإصلاحات المنفذة (Code Review Fixes)**:
   - استخدام `req.db` (قاعدة بيانات الـ Tenant الخاصة بالـ Subdomain) بدلًا من الاتصال العام `db`.
   - إضافة `checkPermission("cash", "view")` و `checkPermission("cash", "edit")` لحماية المسارات.
   - إضافة `.where(eq(cash.id, existing.id))` في استعلام التحديث `updateCash`.
   - دعم رفع اللوجو عبر `multipart/form-data` (ملف `logo`) أو تمريره كـ URL نصي في `body.logo`.
   - دعم تحويل قيم `status` النصية (`"true"`, `"false"`, `"1"`, `"0"`) في Zod عند الإرسال عبر `form-data`.

---

## 2. Headers المشتركة (Common Headers)

| Header | Required | Value / Description |
| :--- | :---: | :--- |
| `x-subdomain` | **نعم** (أو عبر الـ Host) | اسم الـ Subdomain الخاص بالمتجر (مثال: `ahmed`) |
| `Authorization` | **نعم** | `Bearer <sub_admin_jwt_token>` |
| `Content-Type` | حسب الطلب | `multipart/form-data` عند رفع صورة `logo`، أو `application/json` |

---

## 3. Endpoints

### 3.1. جلب إعدادات الـ Cash
- **Method & URL**: `GET /api/sub_admin/cash`
- **Permission**: `cash` -> `view`
- **Params / Query / Body**: لا يوجد

#### Response (200 OK) - في حالة وجود إعدادات:
```json
{
  "success": true,
  "data": {
    "cash": {
      "id": "uuid-here",
      "name": "Cash on Delivery",
      "status": true,
      "logo": "https://ahmed.wego.com/uploads/ahmed/uuid.png",
      "createdAt": "2026-12-08T12:00:00.000Z",
      "updatedAt": "2026-12-08T12:00:00.000Z"
    }
  }
}
```

#### Response (200 OK) - في حالة عدم وجود إعدادات مسجلة:
```json
{
  "success": true,
  "data": {
    "cash": null,
    "message": "No cash settings found"
  }
}
```

---

### 3.2. إنشاء إعدادات الـ Cash
- **Method & URL**: `POST /api/sub_admin/cash`
- **Permission**: `cash` -> `edit`
- **Content-Type**: `multipart/form-data` أو `application/json`
- **ملاحظة**: يعمل فقط إذا لم يكن هناك سجل `cash` موجود مسبقًا؛ إذا وُجد يرجع `400 Bad Request`.

#### Body Parameters
| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `name` | `string` | **نعم** | اسم طريقة الدفع (غير فارغ، مثال: `"Cash on Delivery"`) |
| `status` | `boolean` | لا | حالة التفعيل (الافتراضي `true`، يقبل `true`/`false` أو `"1"`/`"0"`) |
| `logo` | `file` \| `string` | لا | ملف صورة (`multipart/form-data`) أو رابط URL مباشر للصورة |

#### Response (201 Created)
```json
{
  "success": true,
  "data": {
    "message": "Cash settings created successfully"
  }
}
```

#### Error Response (400 Bad Request) - إذا كانت الإعدادات موجودة بالفعل:
```json
{
  "success": false,
  "message": "Cash settings already exist. Use update endpoint instead."
}
```

---

### 3.3. تعديل إعدادات الـ Cash (أو إنشاؤها إن لم توجد)
- **Method & URL**: `PUT /api/sub_admin/cash`
- **Permission**: `cash` -> `edit`
- **Content-Type**: `multipart/form-data` أو `application/json`
- **ملاحظة**: إذا لم يوجد سجل مسبقًا يقوم بإنشائه (يرجع `201`)، وإذا وُجد يقوم بتحديثه وحذف الصورة القديمة عند رفع صورة جديدة (يرجع `200`).

#### Body Parameters
| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `name` | `string` | لا | اسم طريقة الدفع (غير فارغ) |
| `status` | `boolean` | لا | تفعيل أو تعطيل الدفع النقدي (`true` / `false`) |
| `logo` | `file` \| `string` | لا | ملف صورة جديد أو رابط URL (يحذف الصورة القديمة تلقائيًا عند التغيير) |

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "message": "Cash settings updated successfully"
  }
}
```
