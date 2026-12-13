# SMTP Settings API & Dynamic Email Sending Documentation

توثيق كامل لإعدادات الـ **SMTP** على مستوى كل تينانت (Tenant) في `TenantECommerce`، وكيفية إدارة الإعدادات واختبارها عبر `sub_admin`، وآلية إرسال الإيميلات من قاعدة البيانات بدلاً من `.env`.

---

## 1. نظرة عامة وشرح آلية العمل (Architecture & Behavior)

1. **جدول `smtp` لكل تينانت (Tenant Model)**:
   - تم إنشاء موديل `smtp` في [`src/models/tenant/smtp.ts`](src/models/tenant/smtp.ts) وإضافته إلى `TENANT_TABLE_DEFINITIONS` في [`src/services/tenantSchemaService.ts`](src/services/tenantSchemaService.ts) في المشروعين (`TenantECommerce` و `SuperECommerce`).
   - كل تينانت له سجل واحد (Singleton) يحتوي على إعدادات الـ SMTP الخاصة بمتجره:
     - `mail_host`: عنوان سيرفر الـ SMTP (مثال: `smtp.gmail.com`)
     - `mail_port`: رقم البورت (مثال: `465` للـ SSL أو `587` للـ TLS)
     - `mail_username`: اسم المستخدم / الإيميل المستخدم للمصادقة
     - `mail_password`: كلمة المرور أو App Password
     - `mail_encryption`: نوع التشفير (`ssl` | `tls` | `none`، الافتراضي `ssl`)
     - `mail_from_address`: البريد الظاهر كمرسل (`From`)
     - `mail_from_name`: اسم المرسل الظاهر للمستلم (مثال: `WegoStores`)

2. **إرسال الإيميلات من الموديل بدلاً من `.env`**:
   - جميع دوال إرسال الإيميلات في [`src/utils/sendEmails.ts`](src/utils/sendEmails.ts) (`sendEmail`, `sendPasswordResetCodeEmail`, `sendPackageUpgradeEmail`) أصبحت تقرأ إعدادات الـ SMTP من جدول `smtp` الخاص بالتينانت (`db` أو `subdomain`).
   - **أولوية التنفيذ**:
     1. إذا كان للتينانت إعدادات محفوظة في جدول `smtp` → يتم إنشاء `nodemailer` transporter ديناميكياً من بيانات الموديل.
     2. إذا لم يكن للتينانت إعدادات في جدول `smtp` → يتم استخدام متغيرات البيئة (`.env`: `EMAIL_USER`, `EMAIL_PASS`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_ENCRYPTION`, `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME`) كـ fallback حتى لا تتعطل الإيميلات للعملاء القدامى.
     3. إذا لم تتوفر إعدادات في الموديل ولا في `.env` → يظهر خطأ: `"SMTP settings are not configured for this store"`.
   - **إعدادات التشفير في `nodemailer`**:
     - `ssl`: `secure: true` (مناسب غالباً لبورت `465`)
     - `tls`: `secure: false` مع `requireTLS: true` (مناسب غالباً لبورت `587`)
     - `none`: `secure: false` مع `ignoreTLS: true`

3. **أماكن الاستخدام الحالية**:
   - **استعادة كلمة المرور** ([`src/controllers/auth/login.ts`](src/controllers/auth/login.ts)): يمرر `db` الخاص بالتينانت إلى `sendPasswordResetCodeEmail`.
   - **تنبيه حد الطلبات للباقة** ([`src/services/orderLimitService.ts`](src/services/orderLimitService.ts)): يمرر `subdomain` الخاص بالتينانت إلى `sendPackageUpgradeEmail`.

---

## 2. المتطلبات العامة للـ API (Headers & Auth)

جميع الـ endpoints التالية تتطلب:
- **Base URL**: `https://<subdomain-api-domain>/api/sub_admin/smtp` (مثال: `https://api-ahmed.wegostores.com/api/sub_admin/smtp`)
- **Headers**:
  - `Authorization: Bearer <admin_jwt_token>`
  - `Content-Type: application/json`
  - (اختياري حسب إعداد الدومين) `x-subdomain: <subdomain>`
- **الصلاحيات (Permissions)**:
  - الجلب (`GET`): يتطلب صلاحية `settings` -> `view`
  - الحفظ/التعديل (`POST` / `PUT`) والاختبار (`POST /test`): يتطلب صلاحية `settings` -> `edit`

---

## 3. Endpoints

### A. جلب إعدادات الـ SMTP (Fetch)

- **Method & Path**: `GET /api/sub_admin/smtp`
- **Query / Path Params**: لا يوجد
- **Body**: لا يوجد

#### Response (`200 OK`) — في حالة عدم وجود إعدادات بعد:
```json
{
  "success": true,
  "data": {
    "smtp": null
  }
}
```

#### Response (`200 OK`) — في حالة وجود إعدادات محفوظة:
```json
{
  "success": true,
  "data": {
    "smtp": {
      "id": "67579e47-e714-4e64-8c02-d728650b6bbf",
      "mail_host": "smtp.gmail.com",
      "mail_port": 465,
      "mail_username": "Wegostoresweb@gmail.com",
      "mail_password": "muog wocj qccy qtyr",
      "mail_encryption": "ssl",
      "mail_from_address": "Wegostoresweb@gmail.com",
      "mail_from_name": "WegoStores",
      "createdAt": "2026-12-10T13:28:09.000Z",
      "updatedAt": "2026-12-10T13:28:09.000Z"
    }
  }
}
```

---

### B. إنشاء أو تحديث إعدادات الـ SMTP (Upsert)

- **Method & Path**:
  - `POST /api/sub_admin/smtp`
  - `PUT /api/sub_admin/smtp` (كلاهما ينفذ نفس منطق الـ Upsert: إنشاء إذا لم يوجد سجل، وتحديث إذا وُجد)
- **Query / Path Params**: لا يوجد

#### Request Body:
| الحقل | النوع | مطلوب؟ | الوصف / التحقق (Validation) |
| :--- | :--- | :--- | :--- |
| `mail_host` | `string` | نعم | غير فارغ (مثال: `smtp.gmail.com`) |
| `mail_port` | `number` | نعم | رقم صحيح بين `1` و `65535` (يقبل رقم أو نص رقمي مثل `"465"`) |
| `mail_username` | `string` | نعم | غير فارغ |
| `mail_password` | `string` | نعم | غير فارغ |
| `mail_encryption` | `string` | نعم | أحد القيم: `"ssl"` أو `"tls"` أو `"none"` (case-insensitive) |
| `mail_from_address` | `string` | نعم | بريد إلكتروني صحيح (`email`) |
| `mail_from_name` | `string` | نعم | غير فارغ |

#### مثال Request Body:
```json
{
  "mail_host": "smtp.gmail.com",
  "mail_port": 465,
  "mail_username": "Wegostoresweb@gmail.com",
  "mail_password": "muog wocj qccy qtyr",
  "mail_encryption": "ssl",
  "mail_from_address": "Wegostoresweb@gmail.com",
  "mail_from_name": "WegoStores"
}
```

#### Response عند الإنشاء لأول مرة (`201 Created`):
```json
{
  "success": true,
  "data": {
    "message": "SMTP settings created successfully",
    "smtp": {
      "id": "67579e47-e714-4e64-8c02-d728650b6bbf",
      "mail_host": "smtp.gmail.com",
      "mail_port": 465,
      "mail_username": "Wegostoresweb@gmail.com",
      "mail_password": "muog wocj qccy qtyr",
      "mail_encryption": "ssl",
      "mail_from_address": "Wegostoresweb@gmail.com",
      "mail_from_name": "WegoStores",
      "createdAt": "2026-12-10T13:28:09.000Z",
      "updatedAt": "2026-12-10T13:28:09.000Z"
    }
  }
}
```

#### Response عند التحديث (`200 OK`):
```json
{
  "success": true,
  "data": {
    "message": "SMTP settings updated successfully",
    "smtp": {
      "id": "67579e47-e714-4e64-8c02-d728650b6bbf",
      "mail_host": "smtp.gmail.com",
      "mail_port": 465,
      "mail_username": "Wegostoresweb@gmail.com",
      "mail_password": "muog wocj qccy qtyr",
      "mail_encryption": "ssl",
      "mail_from_address": "Wegostoresweb@gmail.com",
      "mail_from_name": "WegoStores",
      "createdAt": "2026-12-10T13:28:09.000Z",
      "updatedAt": "2026-12-10T13:28:09.000Z"
    }
  }
}
```

---

### C. اختبار إعدادات الـ SMTP وإرسال إيميل تجريبي (Test)

- **Method & Path**: `POST /api/sub_admin/smtp/test`
- **Query / Path Params**: لا يوجد
- **ملاحظة**: يستخدم هذا الـ endpoint الإعدادات المحفوظة في جدول `smtp` الخاص بالتينانت مباشرة (بدون fallback للـ `.env`)، وينفذ `transporter.verify()` ثم يرسل إيميل اختبار.

#### Request Body:
| الحقل | النوع | مطلوب؟ | الوصف / التحقق |
| :--- | :--- | :--- | :--- |
| `email` | `string` | نعم | البريد الإلكتروني المستلم لرسالة الاختبار (`email`) |

#### مثال Request Body:
```json
{
  "email": "ahmedahmadahmid73@gmail.com"
}
```

#### Response عند النجاح (`200 OK`):
```json
{
  "success": true,
  "data": {
    "message": "Test email sent successfully",
    "email": "ahmedahmadahmid73@gmail.com",
    "messageId": "<b8596549-9844-43bd-dcdd-1302d9c7f364@gmail.com>"
  }
}
```

#### أخطاء محتملة (Error Responses):
- **`404 Not Found`** (لو التينانت لسه مسجلش إعدادات SMTP):
  ```json
  {
    "success": false,
    "message": "SMTP settings are not configured yet"
  }
  ```
- **`400 Bad Request`** (لو بيانات الـ SMTP غير صحيحة أو فشل الاتصال بالسيرفر):
  ```json
  {
    "success": false,
    "message": "SMTP test failed: <error details>"
  }
  ```
- **`400 Bad Request`** (Validation error على الحقول المرسلة).

---

## 4. ملاحظات استكشاف الأخطاء (Troubleshooting)

- في حال رجوع `messageId` بنجاح من Gmail (`<...@gmail.com>`) ولكن لم تظهر الرسالة في الـ Inbox، يُنصح بفحص:
  1. مجلد **Spam / Junk** أو **All Mail** في البريد المستلم.
  2. مجلد **Sent** في حساب المرسل (`mail_username`) للتأكد من الإرسال أو وجود رسالة ارتداد (Bounce).
- عند إضافة أو تعديل أي تينانت جديد مستقبلاً، يتم إنشاء جدول `smtp` تلقائياً عبر `createTenantSchema`، وللتينانتس الحاليين يتم إنشاؤه عبر:
  ```bash
  npm run db:migrate:tenants
  ```
