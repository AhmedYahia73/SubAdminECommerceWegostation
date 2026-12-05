# Tenant SubAdmin — دليل التعديلات للفرونت إند (Frontend Integration Guide)

## ملخص التعديلات
1. إضافة `api_key` (للقراءة فقط، يظهر في `getSettings` فقط) و `currency` (افتراضياً `"EGP"`) في إعدادات المتجر (`settings`).
2. إضافة حقل `whats_app` (اختياري) في إدارة العملاء (`customers`).
3. إضافة حالة الطلب الجديدة `confirmed` مع Endpoint مخصص `GET /api/sub_admin/orders/confirmed` وظهورها في إحصائيات الحالات (`counts`).

---

## 1. إعدادات المتجر (Settings)

### أ. جلب الإعدادات (يظهر `api_key` هنا فقط)
- **Endpoint**: `GET /api/sub_admin/settings`
- **Headers**:
  - `Authorization: Bearer <sub_admin_token>`
  - `x-subdomain: <tenant_subdomain>`
- **Response (`200 OK`)**:
  ```json
  {
    "settings": {
      "id": "uuid",
      "whatsapp": "201000000000",
      "instagram": null,
      "tiktok": null,
      "facebook": null,
      "brand_name": { "ar": "متجري", "en": "My Store" },
      "localized_brand_name": "My Store",
      "logo": "https://...",
      "lat": null,
      "lng": null,
      "address": null,
      "review_active": false,
      "api_key": "ws_1738d91a-473d-47b0-8503-394bdb01e36d_0165894d78b4aff2a7626610fd19545d",
      "currency": "EGP",
      "map_url": null
    }
  }
  ```
- **ملاحظة**: `api_key` للقراءة فقط (Read-Only) ولا يمكن تعديله؛ اعرضه مع زر نسخ (Copy) ليربطه التاجر مع منصة ميتا.

### ب. إنشاء أو تحديث الإعدادات
- **Endpoint**: `POST /api/sub_admin/settings` (أو `PUT` حسب الـ route المعتمد)
- **Headers**:
  - `Authorization: Bearer <sub_admin_token>`
  - `x-subdomain: <tenant_subdomain>`
- **Body**:
  يمكن إرسال `currency` اختيارياً (وإذا أُرسلت فارغة أو `null` تُحفظ `"EGP"` تلقائياً):
  ```json
  {
    "currency": "EGP"
  }
  ```
- **ملاحظة**: أي قيمة تُرسل في `api_key` يتم تجاهلها، والرد هنا **لا يحتوي** على `api_key`.

---

## 2. إدارة العملاء (Customers — حقل `whats_app`)

- **Endpoints**:
  - `GET /api/sub_admin/customers`
  - `GET /api/sub_admin/customers/{id}`
  - `POST /api/sub_admin/customers`
  - `PUT /api/sub_admin/customers/{id}`
- **Headers**:
  - `Authorization: Bearer <sub_admin_token>`
  - `x-subdomain: <tenant_subdomain>`
- **Body (في Create / Update)**:
  ```json
  {
    "name": "Ahmed Ali",
    "phone": "01000000000",
    "whats_app": "201000000000",
    "email": "ahmed@example.com",
    "password": "password123"
  }
  ```
- **ملاحظة**: `whats_app` اختياري (nullable). في `GET` يعود الحقل `whats_app` ضمن كل عميل.

---

## 3. الطلبات (Orders — حالة `confirmed`)

### أ. جلب الطلبات المؤكدة
- **Endpoint**: `GET /api/sub_admin/orders/confirmed`
- **Headers**:
  - `Authorization: Bearer <sub_admin_token>`
  - `x-subdomain: <tenant_subdomain>`
- **Query Params**:
  - `lang` (مطلوب): `ar` أو `en`
  - `page`, `limit`, `date_from`, `date_to`, `search`, `customer_id`, `payment_method`, `payment_method_id` (اختيارية)
- **Response (`200 OK`)**:
  نفس شكل `GET /api/sub_admin/orders/delivered` تماماً (`orders` + `pagination`).

### ب. فلترة الطلبات وتعداد الحالات
- `GET /api/sub_admin/orders?lang=ar&status=confirmed` يدعم الآن `confirmed`.
- `GET /api/sub_admin/orders/counts` يرجع الآن مفتاح `confirmed` داخل `counts`.
- `PATCH /api/sub_admin/orders/{id}/status` يقبل `"status": "confirmed"`.

---

## ملخص ما يحتاجه فرونت إند Tenant SubAdmin
1. عرض `api_key` (Read-Only + زر نسخ) وحقل تعديل `currency` (افتراضي `EGP`) في صفحة إعدادات المتجر.
2. إضافة حقل `whats_app` الاختياري في نموذج وجدول العملاء.
3. إضافة تبويب/فلتر "الطلبات المؤكدة (`confirmed`)" في صفحة الطلبات وربطه بـ `/api/sub_admin/orders/confirmed` وعرض عداده من `/counts`.
