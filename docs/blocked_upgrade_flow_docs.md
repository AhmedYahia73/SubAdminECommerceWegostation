# Package Upgrade & `date_blocked` (402) Flow Documentation

## 1. شرح المشكلة والسبب الجذري (Root Cause)

عندما يصل الـ Tenant إلى حد الطلبات المسموح به في الباقة (`users.orders >= users.orders_to`) ويتم تعيين `users.date_blocked` وتنتهي فترة السماح (`settings.perimission_days`), تصبح قيمة `blocked_to_upgrade = true`.

المشكلة كانت في أن `src/routes/index.ts` يقوم بربط `callbacksRoute` على المسار الجذري `"/"` قبل `userRoute` و `subAdminRoute`:

```ts
route.use("/", callbacksRoute);
route.use("/user", userRoute);
route.use("/sub_admin", subAdminRoute);
```

وداخل `src/routes/callbacks.ts` كان يتم استدعاء `router.use(tenantMiddleware)` بشكل عام على كل الطلبات، مما يجعل `tenantMiddleware` يعمل أولاً داخل `callbacksRoute` بالخصائص التالية:
- `req.baseUrl` يكون `"/api"` وليس `"/api/sub_admin"`
- `req.path` يكون `"/sub_admin/admins/login"` وليس `"/admins/login"`

وبالتالي كان الشرط في `tenantDb.ts` (`req.baseUrl.endsWith("/sub_admin") && normalizedPath === "/admins/login"`) يرجع `false`، فيتم حظر `POST /api/sub_admin/admins/login` و `GET /api/sub_admin/packages` و `POST /api/sub_admin/packages/order` بكود `402 Payment Required` قبل الوصول إلى `subAdminRoute`.

---

## 2. شرح التعديلات (Changes Made)

1. **تقييد `tenantMiddleware` في [callbacks.ts](file:///e:/backend/ECommerce%20WegoStation/SubAdminECommerce/src/routes/callbacks.ts#L13-L17)**:
   - تم استبدال `router.use(tenantMiddleware)` بـ:
     ```ts
     router.use(
       ["/gedia_callback", "/paymob_callback", "/kashier_callback", "/fawry_callback"],
       tenantMiddleware
     );
     ```
   - بهذا يعمل `tenantMiddleware` الخاص بـ `callbacksRoute` فقط على مسارات الـ callbacks الفعلية ولا يعترض `/api/sub_admin/*` أو `/api/user/*` أو `/api/upload/*`.

2. **تحسين مطابقة المسارات المستثناة في [tenantDb.ts](file:///e:/backend/ECommerce%20WegoStation/SubAdminECommerce/src/models/tenantDb.ts#L280-L296)**:
   - تم حساب `fullPath` عبر دمج `req.baseUrl + req.path` وإزالة الـ `/` الزائدة في النهاية.
   - أصبح التحقق من `isAdminLoginEndpoint` و `isPackageUpgradeEndpoint` يدعم `fullPath.endsWith("/sub_admin/admins/login")` و `fullPath.endsWith("/sub_admin/packages")` و `fullPath.endsWith("/sub_admin/packages/order")` بالإضافة إلى التحقق السابق، لضمان عمل الاستثناءات في كل حالات تركيب الـ Router.

---

## 3. السلوك المتوقع عند تفعيل الحظر (`blocked_to_upgrade = true`)

| النطاق | المسار (Endpoint) | الحالة (Status Code) | الشرح |
| :--- | :--- | :---: | :--- |
| **Admin Login** | `POST /api/sub_admin/admins/login` | `200 OK` | متاح لتسجيل الدخول واستلام `token` + `upgrade: true` + `blocked_to_upgrade: true`. |
| **Upgrade Package** | `GET /api/sub_admin/packages` | `200 OK` | متاح لجلب الباقة الأعلى التالية وطرق الدفع المركزية (يتطلب `Bearer token`). |
| **Upgrade Order** | `POST /api/sub_admin/packages/order` | `201 Created` | متاح لإنشاء طلب ترقية الباقة في `user_orders` (يتطلب `Bearer token`). |
| **باقي SubAdmin APIs** | `/api/sub_admin/*` (أي مسار آخر) | `402 Payment Required` | محظور لحين الترقية أو تصفير `date_blocked`. |
| **كل User Storefront APIs** | `/api/user/*` (`src/controllers/user/*`) | `402 Payment Required` | محظور بالكامل ويرجع `402` مع قائمة الباقات المتاحة. |

---

## 4. تفاصيل الـ APIs المتاحة أثناء الحظر

### 4.1 Admin Login
- **Endpoint**: `POST /api/sub_admin/admins/login`
- **Headers**:
  - `Content-Type: application/json`
  - `x-subdomain: <subdomain>` *(أو `x-custom-domain` أو إرسال الـ subdomain في الـ Host)*
- **Params / Query**:
  - `subdomain` *(اختياري في Query إذا لم يُرسل في الـ Header أو Host)*
- **Body (`application/json`)**:
  - `email` *(string, optional)* — البريد الإلكتروني للأدمن
  - `phone` *(string, optional)* — رقم الهاتف للأدمن
  - `identifier` *(string, optional)* — بريد أو هاتف *(مطلوب أحد: `email` أو `phone` أو `identifier`)*
  - `password` *(string, required)* — كلمة المرور
- **Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "data": {
      "message": "Admin login successful",
      "token": "<JWT_ACCESS_TOKEN>",
      "upgrade": true,
      "blocked_to_upgrade": true,
      "admin": {
        "id": "...",
        "name": "...",
        "email": "...",
        "phone": "...",
        "role_id": "...",
        "role_name": "...",
        "status": true
      }
    }
  }
  ```

---

### 4.2 Get Next Upgrade Package
- **Endpoint**: `GET /api/sub_admin/packages`
- **Headers**:
  - `Authorization: Bearer <JWT_ACCESS_TOKEN>`
  - `x-subdomain: <subdomain>` *(أو `x-custom-domain` / Host)*
  - `lang: ar | en` *(اختياري لتحديد لغة اسم الباقة)*
- **Params / Query**:
  - `lang` *(optional, query)* — لغة العرض (`ar` أو `en`)
- **Body**: لا يوجد
- **Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "data": {
      "package": {
        "id": "...",
        "name": "...",
        "names": { "ar": "...", "en": "..." },
        "price": "500.00",
        "orders_from": 100,
        "orders_to": 500,
        "sort": 2
      },
      "payment_methods": [
        {
          "id": "...",
          "name": "...",
          "icon": "...",
          "description": "..."
        }
      ]
    }
  }
  ```

---

### 4.3 Create Package Upgrade Order
- **Endpoint**: `POST /api/sub_admin/packages/order`
- **Headers**:
  - `Authorization: Bearer <JWT_ACCESS_TOKEN>`
  - `Content-Type: multipart/form-data`
  - `x-subdomain: <subdomain>` *(أو `x-custom-domain` / Host)*
- **Params / Query**: لا يوجد
- **Body (`multipart/form-data`)**:
  - `payment_method_id` *(UUID string, optional / nullable)* — معرف وسيلة الدفع المركزية.
    - في حالة إرساله: يجب رفع ملف الإيصال `receipt`، ويتم إنشاء الطلب بحالة `"pending"` و `payment_method = "manuel"`.
  - `payment_method` *(string, optional)* — اسم وسيلة الدفع، **مطلوب** إذا كان `payment_method_id` غير مرسل أو `null` (يُسجل الطلب بحالة `"faild"`).
  - `receipt` *(file أو string URL, optional)* — صورة إيصال الدفع (مطلوبة كملف عند إرسال `payment_method_id`).
- **Response (`201 Created`)**:
  ```json
  {
    "success": true,
    "data": {
      "message": "Package upgrade order created successfully",
      "user_order": {
        "id": "...",
        "package_id": "...",
        "price": "500.00",
        "user_id": "...",
        "payment_method_id": "...",
        "payment_method": "manuel",
        "status": "pending",
        "receipt": "https://..."
      }
    }
  }
  ```

---

## 5. استجابة الحظر (`402 Payment Required`) لباقي المسارات

عند استدعاء أي API في `/api/user/*` أو أي API آخر في `/api/sub_admin/*` أثناء انتهاء فترة السماح (`blocked_to_upgrade = true`)، يرجع السيرفر:
- **Status Code**: `402 Payment Required`
- **Response Body**:
  ```json
  {
    "status": false,
    "success": false,
    "message": "Your package order limit has been reached and the grace period has expired. Please renew or upgrade your package to continue.",
    "upgrade": true,
    "blocked_to_upgrade": true,
    "packages": [
      {
        "id": "...",
        "name": "...",
        "price": "...",
        "orders_from": 0,
        "orders_to": 100,
        "sort": 1
      }
    ]
  }
  ```
