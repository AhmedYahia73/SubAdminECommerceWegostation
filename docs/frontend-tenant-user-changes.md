# Tenant User (Storefront) — دليل التعديلات للفرونت إند (Frontend Integration Guide)

## ملخص التعديلات
1. إضافة حقل `whats_app` اختياري في تسجيل العميل (`customerSignup`).
2. دعم `customer_whats_app` الاختياري في الـ Guest Checkout (وإرسال الطلب تلقائياً في الخلفية لـ Meta Webhook عند إتمام الطلب).
3. إضافة حقل `currency` في `GET /api/user/settings` (افتراضياً `"EGP"`).
4. توفير Endpoint عام للمنتجات `GET /api/public/products` بدون Auth وبدون `api_key` وبدون Pagination.

---

## 1. تسجيل عميل جديد (Customer Signup)
- **Endpoint**: `POST /api/user/auth/signup`
- **Headers**:
  - `x-subdomain: <tenant_subdomain>`
  - `Content-Type: application/json` (أو `multipart/form-data`)
- **Body**:
  ```json
  {
    "name": "Ahmed Ali",
    "phone": "01000000000",
    "whats_app": "201000000000",
    "email": "ahmed@example.com",
    "password": "password123"
  }
  ```
- **Response (`201 Created`)**:
  ```json
  {
    "message": "Customer registered successfully",
    "token": "...",
    "customer": {
      "id": "uuid",
      "name": "Ahmed Ali",
      "phone": "01000000000",
      "whats_app": "201000000000",
      "email": "ahmed@example.com",
      "image": null
    }
  }
  ```
- **ملاحظة**: حقل `whats_app` اختياري (غير مطلوب).

---

## 2. إتمام الطلب (Checkout)
- **Endpoint**: `POST /api/user/checkout`
- **Headers**:
  - `x-subdomain: <tenant_subdomain>`
  - `Authorization: Bearer <customer_token>` (للعميل المسجل، وبدون توكن للـ Guest)
- **Body**:
  في حالة الـ Guest Checkout يمكن إرسال `customer_whats_app` اختيارياً بجانب `customer_phone`:
  ```json
  {
    "payment_method": "cash",
    "customer_name": "Ahmed",
    "customer_phone": "01000000000",
    "customer_whats_app": "201000000000",
    "address": { "...": "..." }
  }
  ```
- **ملاحظة**: عند نجاح الطلب، يقوم الباك إند تلقائياً بإرسال إشعار الطلب لـ `https://bcknd.smartego.org/api/webhooks/custom/order` باستخدام `whats_app` (أو `phone` إن لم يوجد `whats_app`) بدون أي خطوة إضافية من الفرونت إند.

---

## 3. إعدادات المتجر للزائر (User Settings)
- **Endpoint**: `GET /api/user/settings`
- **Headers**:
  - `x-subdomain: <tenant_subdomain>`
- **Response (`200 OK`)**:
  يعود حقل `currency` ضمن `settings` (وقيمته `"EGP"` إذا لم تُحدد عملة):
  - **ملاحظة**: `api_key` لا يظهر نهائياً في هذا الـ endpoint.

---

## 4. API المنتجات العام (Public Products)
- **Endpoint**: `GET /api/public/products`
- **Headers**:
  - `x-subdomain: <tenant_subdomain>` (أو عبر الدومين الخاص بالمتجر)
  - **لا يتطلب** `Authorization` ولا `X-API-KEY`.
- **Query Params**:
  - `lang`: `ar` أو `en` (اختياري)
- **Response (`200 OK`)**:
  يرجع جميع المنتجات المنشورة (`published = true`) والتي رصيدها `stock >= 1` **بدون Pagination** وبدون `image`, `gallery`, `rate`, `can_review` (وكذلك استبعاد أي `attributes` / `values` رصيدها `< 1`):
  ```json
  {
    "success": true,
    "data": {
      "products": [
        {
          "id": "uuid",
          "name": "اسم المنتج",
          "stock": 10,
          "price": 100,
          "tax": 0,
          "discount": 0,
          "final_price": 100,
          "attributes": [
            {
              "id": "attr-uuid",
              "name": "الحجم",
              "values": [
                { "id": "val-uuid", "name": "كبير" }
              ]
            }
          ]
        }
      ]
    }
  }
  ```

---

## ملخص ما يحتاجه فرونت إند Tenant User
1. إضافة حقل `whats_app` الاختياري في فورم التسجيل وفورم الـ Guest Checkout (`customer_whats_app`).
2. استخدام `settings.currency` من `GET /api/user/settings` لعرض عملة المتجر (الافتراضي `EGP`).
3. استخدام `GET /api/public/products` في حال الحاجة لقائمة المنتجات الكاملة بدون توكن وبدون Pagination.
