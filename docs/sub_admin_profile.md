# Sub-Admin Profile Documentation

## 1. نظرة عامة وشرح التعديلات (Overview & Changes)

تم إضافة نظام عرض وتحديث الملف الشخصي للأدمن (Sub-Admin Profile) مرتبطاً بجدول `admin`:

1. **إنشاء Validator جديد (`src/validators/sub_admin/profile.ts`)**:
   - تعريف `updateAdminProfileSchema` للتحقق من الحقول الاختيارية عند التحديث:
     - `name`: نص غير فارغ (`trim`).
     - `email`: بريد إلكتروني صالح (`trim`).
     - `phone`: نص غير فارغ (`trim`).
     - `password`: اختياري؛ إذا لم يتم إرساله أو تم إرساله فارغاً (`""` أو `null`) يتم تجاهله ولا تتغير كلمة المرور، وإذا تم إرساله يجب ألا يقل عن 6 أحرف.

2. **إنشاء Controller جديد (`src/controllers/sub_admin/profile.ts`)**:
   - `getAdminProfile`: جلب بيانات الأدمن المسجل دخول حالياً من جدول `admin` مع اسم الدور `role_name` من جدول `role` باستخدام `req.user.id` (بدون إرجاع `password`).
   - `updateAdminProfile`:
     - التحقق من عدم تكرار `email` أو `phone` مع أي أدمن آخر (`ne(admins.id, adminId)`).
     - تحديث الحقول المرسلة فقط (`name`, `email`, `phone`).
     - تحديث `password` فقط في حال إرسال قيمة غير فارغة (مع تشفيرها بـ `bcrypt`).
     - إرجاع بيانات الأدمن المحدثة بعد الحفظ (بدون `password`).

3. **إنشاء Route جديد (`src/routes/sub_admin/profile.ts`) وربطه في (`src/routes/sub_admin/index.ts`)**:
   - ربط المسار `/api/sub_admin/profile` مع `checkOnlyAdmin()` و `validate(updateAdminProfileSchema)`.

---

## 2. الشرح التفصيلي للسلوك (Behavior Explanation)

- يعتمد الـ API على `checkOnlyAdmin()` الذي يتحقق من صحة توكن الـ Sub-Admin ووجوده في جدول `admin` وأن حالته `status = true`، ثم يحدد هويته من `req.user.id` دون الحاجة لتمرير `id` في الرابط.
- **كلمة المرور (`password`)**: إذا لم يرسل الأدمن حقل `password` (أو أرسله فارغاً `""` أو `null`)، تبقى كلمة المرور الحالية كما هي دون تغيير.
- **التفرد (`Unique Constraints`)**: يتم التحقق من تفرد كل من `email` و `phone` على مستوى جدول `admin` في قاعدة بيانات المتجر (Tenant) مع استثناء الأدمن الحالي نفسه.

---

## 3. API Endpoints

### A. جلب الملف الشخصي للأدمن (Fetch Sub-Admin Profile)

- **API:** `GET /api/sub_admin/profile`
- **Authentication:** مطلوب (`checkOnlyAdmin()`)

#### Headers
| Header | Required | Value | Description |
| --- | --- | --- | --- |
| `Authorization` | Yes | `Bearer <admin_token>` | توكن الأدمن (Sub-Admin JWT) |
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
    "admin": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "Store Admin",
      "email": "admin@store.com",
      "phone": "01012345678",
      "role_id": "11111111-2222-3333-4444-555555555555",
      "role_name": "admin",
      "status": true,
      "createdAt": "2026-12-01T10:00:00.000Z",
      "updatedAt": "2026-12-03T12:00:00.000Z"
    }
  }
}
```

#### Error Responses
- `401 Unauthorized`: التوكن مفقود أو غير صالح أو الأدمن غير مفعل (`status = false`).
- `404 Not Found`: حساب الأدمن غير موجود (`Admin not found`).

---

### B. تحديث الملف الشخصي للأدمن (Update Sub-Admin Profile)

- **API:** `PUT /api/sub_admin/profile`
- **Authentication:** مطلوب (`checkOnlyAdmin()`)
- **Content-Type:** `application/json`

#### Headers
| Header | Required | Value | Description |
| --- | --- | --- | --- |
| `Authorization` | Yes | `Bearer <admin_token>` | توكن الأدمن (Sub-Admin JWT) |
| `x-subdomain` | Conditional | `<tenant_subdomain>` | اسم الـ subdomain الخاص بالمتجر (أو يُؤخذ من الـ host) |
| `Content-Type` | Yes | `application/json` | نوع البيانات المرسلة |

#### Params
- **Path Params:** لا يوجد.
- **Query Params:** لا يوجد.

#### Request Body
جميع الحقول اختيارية (يتم تحديث الحقول المرسلة فقط):

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | string | No | اسم الأدمن (يجب ألا يكون فارغاً) |
| `email` | string | No | البريد الإلكتروني (فريد `unique` في جدول `admin`) |
| `phone` | string | No | رقم الهاتف (فريد `unique` في جدول `admin`) |
| `password` | string | No | كلمة المرور الجديدة (6 أحرف على الأقل). إذا لم تُرسل أو أُرسلت فارغة لا تتغير |

**مثال Body (بدون تغيير كلمة المرور):**
```json
{
  "name": "Store Owner",
  "email": "owner@store.com",
  "phone": "01098765432"
}
```

**مثال Body (مع تغيير كلمة المرور):**
```json
{
  "name": "Store Owner",
  "password": "newPassword123"
}
```

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Profile updated successfully",
    "admin": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "Store Owner",
      "email": "owner@store.com",
      "phone": "01098765432",
      "role_id": "11111111-2222-3333-4444-555555555555",
      "role_name": "admin",
      "status": true,
      "createdAt": "2026-12-01T10:00:00.000Z",
      "updatedAt": "2026-12-03T16:00:00.000Z"
    }
  }
}
```

#### Error Responses
- `400 Bad Request`: خطأ في صيغة البيانات (مثل بريد إلكتروني غير صالح أو كلمة مرور أقل من 6 أحرف).
- `401 Unauthorized`: التوكن مفقود أو غير صالح أو الأدمن غير مفعل (`status = false`).
- `404 Not Found`: حساب الأدمن غير موجود.
- `409 Conflict`: البريد الإلكتروني أو رقم الهاتف مستخدم بالفعل (`Email already in use by another admin` / `Phone number already in use by another admin`).
