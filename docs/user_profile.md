# User (Customer) Profile Documentation

## 1. نظرة عامة وشرح التعديلات (Overview & Changes)

تم إضافة نظام عرض وتحديث الملف الشخصي للعميل (Customer Profile) في واجهة المستخدم (`user`) مرتبطاً بجدول `customer`:

1. **إنشاء Validator جديد (`src/validators/user/profile.ts`)**:
   - تعريف `updateCustomerProfileSchema` للتحقق من الحقول الاختيارية عند التحديث:
     - `name`: نص غير فارغ (`trim`).
     - `phone`: نص غير فارغ (`trim`).
     - `email`: بريد إلكتروني صالح (`trim`).
     - `password`: اختياري؛ إذا لم يتم إرساله أو تم إرساله فارغاً (`""` أو `null`) يتم تجاهله ولا تتغير كلمة المرور، وإذا تم إرساله يجب ألا يقل عن 6 أحرف.
     - `image`: اختياري وقابل لأن يكون `null` (يدعم رفع ملف عبر `multipart/form-data` أو رابط URL، أو إرسال `null` / `""` لحذف الصورة).

2. **إنشاء Controller جديد (`src/controllers/user/profile.ts`)**:
   - `getCustomerProfile`: جلب بيانات العميل المسجل دخول حالياً من جدول `customer` باستخدام `req.user.id` (بدون إرجاع `password`).
   - `updateCustomerProfile`:
     - التحقق من عدم تكرار `email` أو `phone` مع أي عميل آخر (`ne(customers.id, customerId)`).
     - تحديث `password` فقط في حال إرسال قيمة غير فارغة (مع تشفيرها بـ `bcrypt`).
     - معالجة الصورة (`image`):
       - عند رفع صورة جديدة أو تغيير الرابط: يتم حذف الصورة القديمة من السيرفر أولاً (`deleteImage`) ثم حفظ الصورة الجديدة (`uploadImage`).
       - عند إرسال `image: null` أو `image: ""`: يتم حذف الصورة القديمة من السيرفر وتعيين `image = null` في قاعدة البيانات بدون رفع صورة جديدة.
       - عند حدوث أي خطأ أثناء التحديث بعد رفع ملف جديد عبر Multer، يتم حذف الملف المؤقت المرفوع تلقائياً لمنع تراكم الملفات.

3. **إنشاء Route جديد (`src/routes/user/profile.ts`) وربطه في (`src/routes/user/index.ts`)**:
   - ربط المسار `/api/user/profile` مع `customerAuth` و `uploadSingleImage("image")` و `validate(updateCustomerProfileSchema)`.

---

## 2. الشرح التفصيلي للسلوك (Behavior Explanation)

- يعتمد الـ API على التوكن الخاص بالعميل (`customerAuth`) لتحديد هويته تلقائياً، لذا لا يحتاج إلى تمرير `id` في الرابط.
- **كلمة المرور (`password`)**: إذا لم يرسل العميل حقل `password` (أو أرسله فارغاً `""` أو `null`)، تبقى كلمة المرور الحالية كما هي دون تغيير.
- **الصورة (`image`)**:
  - لتحديث الصورة: أرسل ملفاً في حقل `image` عبر `multipart/form-data` (أو رابطاً جديداً)، وسيقوم السيرفر بحذف الصورة القديمة أولاً ثم حفظ الجديدة.
  - لحذف الصورة نهائياً بدون رفع صورة جديدة: أرسل `image: null` (في JSON أو `"null"` في `form-data`) أو `image: ""`، وسيقوم السيرفر بحذف الملف من مجلد `uploads/` وتعيين القيمة `null`.
  - للإبقاء على الصورة الحالية بدون تغيير: لا ترسل حقل `image` في الطلب.

---

## 3. API Endpoints

### A. جلب الملف الشخصي للعميل (Fetch User Profile)

- **API:** `GET /api/user/profile`
- **Authentication:** مطلوب (`customerAuth`)

#### Headers
| Header | Required | Value | Description |
| --- | --- | --- | --- |
| `Authorization` | Yes | `Bearer <customer_token>` | توكن العميل (JWT) |
| `x-subdomain` | Conditional | `<tenant_subdomain>` | اسم الـ subdomain الخاص بالمتجر (أو يُؤخذ من الـ host) |

#### Params
- **Path Params:** لا يوجد.
- **Query Params:** لا يوجد.

#### Request Body
- لا يوجد.

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "customer": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "Ahmed Ali",
      "phone": "01012345678",
      "email": "ahmed@example.com",
      "order_num": 3,
      "order_sum": 1500,
      "image": "http://localhost:3001/uploads/9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d.png",
      "createdAt": "2026-12-01T10:00:00.000Z",
      "updatedAt": "2026-12-03T12:00:00.000Z"
    }
  }
}
```

#### Error Responses
- `401 Unauthorized`: التوكن مفقود أو غير صالح أو العميل غير موجود.
- `404 Not Found`: حساب العميل غير موجود (`Customer not found`).

---

### B. تحديث الملف الشخصي للعميل (Update User Profile)

- **API:** `PUT /api/user/profile`
- **Authentication:** مطلوب (`customerAuth`)
- **Content-Type:** `multipart/form-data` (عند رفع ملف صورة) أو `application/json`

#### Headers
| Header | Required | Value | Description |
| --- | --- | --- | --- |
| `Authorization` | Yes | `Bearer <customer_token>` | توكن العميل (JWT) |
| `x-subdomain` | Conditional | `<tenant_subdomain>` | اسم الـ subdomain الخاص بالمتجر (أو يُؤخذ من الـ host) |
| `Content-Type` | Yes | `multipart/form-data` أو `application/json` | نوع البيانات المرسلة |

#### Params
- **Path Params:** لا يوجد.
- **Query Params:** لا يوجد.

#### Request Body
جميع الحقول اختيارية (يتم تحديث الحقول المرسلة فقط):

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | string | No | اسم العميل (يجب ألا يكون فارغاً) |
| `phone` | string | No | رقم الهاتف (فريد `unique` على مستوى المتجر) |
| `email` | string | No | البريد الإلكتروني (فريد `unique` على مستوى المتجر) |
| `password` | string | No | كلمة المرور الجديدة (6 أحرف على الأقل). إذا لم تُرسل أو أُرسلت فارغة لا تتغير |
| `image` | File / string / null | No | ملف صورة عبر `form-data`، أو رابط URL، أو `null` / `""` لحذف الصورة الحالية بدون بديل |

**مثال Body (JSON - تحديث بيانات مع حذف الصورة وبدون تغيير كلمة المرور):**
```json
{
  "name": "Ahmed Mohamed",
  "phone": "01098765432",
  "email": "ahmed.new@example.com",
  "image": null
}
```

**مثال Body (`multipart/form-data` - رفع صورة جديدة):**
- `name`: `Ahmed Mohamed`
- `image`: `<file: avatar.png>`

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Profile updated successfully",
    "customer": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "Ahmed Mohamed",
      "phone": "01098765432",
      "email": "ahmed.new@example.com",
      "order_num": 3,
      "order_sum": 1500,
      "image": "http://localhost:3001/uploads/new-uuid.png",
      "createdAt": "2026-12-01T10:00:00.000Z",
      "updatedAt": "2026-12-03T16:00:00.000Z"
    }
  }
}
```

#### Error Responses
- `400 Bad Request`: خطأ في صيغة البيانات (مثل بريد إلكتروني غير صالح أو كلمة مرور أقل من 6 أحرف).
- `401 Unauthorized`: التوكن مفقود أو غير صالح.
- `404 Not Found`: حساب العميل غير موجود.
- `409 Conflict`: البريد الإلكتروني أو رقم الهاتف مستخدم بالفعل (`Email already exists` / `Phone already exists`).
