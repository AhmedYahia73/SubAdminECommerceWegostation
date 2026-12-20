# Wegostores API Docs — GitHub Delta (Dec 19–20, 2026)

> هذا الملف يوثّق **كل الـ APIs والتعديلات التي اترفعت على GitHub (commits يوم 19 و20 ديسمبر 2026)** وهي **غير موجودة أو مختلفة** عن الموجود في [wegostores_api_contract_v1_1.md](../wegostores_api_contract_v1_1.md).
> كل الـ paths والـ headers والـ body والـ query params والـ responses هنا مأخوذة مباشرةً من الكود الفعلي.

**Commits Covered:**
- **SubAdminECommerce**: `f680e98` (`v1`), `da0c52a` (`v2`), `6cf7b77` (`v3`), `4cbb91d` (`v5`), `dfd13f0` (`v6`), `5c4a6a2`, `fa96509`, `c675d53`
- **ECommerce (Central)**: `b3db5a5` (`v2`), `d993237`, `cf13629` (مزامنة `tenantSchemaService` و`v1_1Core` / `v1_1Inventory` / `v1_1Pos` / `defaultFinancialAccountSeed`)

---

## 1. فروقات عامة عن `wegostores_api_contract_v1_1.md`

### 1.1 Base Path الفعلي
| Contract v1.1 | الفعلي في الكود |
| --- | --- |
| `/api/store` | **`/api/sub_admin`** (وللـ Storefront: **`/api/user`**) |

### 1.2 Headers المطلوبة لكل Requests
| Header | Required | الوصف |
| --- | --- | --- |
| `Authorization` | نعم (لكل `/api/sub_admin/*`) | `Bearer <JWT_TOKEN>` (أو cookie باسم `token`) |
| `x-subdomain` | نعم (في التطوير / أو من `req.hostname`) | Subdomain الخاص بالمتجر (مثلاً `ahmed`) لتحديد schema التينانت |
| `x-custom-domain` | اختياري | لو التينانت يستخدم Custom Domain |
| `lang` | اختياري | لغة العرض للنصوص متعددة اللغات (مثل `ar`, `en`) |
| `Content-Type` | حسب الـ Endpoint | `application/json` للطلبات العادية، أو `multipart/form-data` للـ endpoints التي ترفع ملفات (`icon`, `docImage`, `receiptImage`, `image`, `gallery`, `logo`) |

### 1.3 شكل الـ Response (Envelope) الفعلي
- **Success:**
  ```json
  { "success": true, "data": { } }
  ```
- **Error (مختلف عن Contract v1.1!):**
  الـ Contract كان يذكر `{ "success": false, "message": "..." }`، لكن **الكود الفعلي يرجّع:**
  ```json
  {
    "success": false,
    "error": {
      "code": 400,
      "message": "Branch is required",
      "details": {}
    }
  }
  ```

### 1.4 CORS Allowed Headers
`Content-Type`, `Authorization`, `X-Requested-With`, `Accept`, `x-subdomain`, `x-custom-domain`, `lang`.

---

## 2. Endpoints جديدة غير موجودة في Contract v1.1

### 2.1 POS Orders (`/api/sub_admin/pos-orders`) — **جديد بالكامل**
الـ Contract كان يشرح `/orders` فقط، لكن الكود فصل طلبات الكاشير (POS) في Route مستقل تماماً:

#### `GET /api/sub_admin/pos-orders`
- **Permission:** `pos_orders` -> `view`
- **Headers:** `Authorization`, `x-subdomain`, `lang` (اختياري)
- **Query Params:**
  | Param | Type | Default | الوصف |
  | --- | --- | --- | --- |
  | `page` | number | `1` | رقم الصفحة |
  | `limit` | number | `10` | عدد العناصر في الصفحة (max 100) |
  | `search` | string | - | يبحث في `order_number` |
  | `dateFrom` | string (`YYYY-MM-DD`) | - | من تاريخ (`createdAt >= start`) |
  | `dateTo` | string (`YYYY-MM-DD`) | - | إلى تاريخ (`createdAt <= end`) |
  | `cashierShiftId` | string | - | تصفية حسب الشيفت الفعلي (`cashier_shift_id`) |
  | `shiftId` | string | - | تصفية حسب نافذة الشيفت (`shift_id`) |
  | `cashierId` | string | - | تصفية حسب الكاشير |
  | `pointOfSaleId` | string | - | تصفية حسب نقطة البيع |
  | `branchId` | string | - | تصفية حسب الفرع |
  | `status` | string | - | حالة الطلب |
- **Response (`200`):**
  ```json
  {
    "success": true,
    "data": {
      "orders": [
        {
          "id": "uuid",
          "order_number": "594652275818",
          "type": "pos",
          "price": 222,
          "discount": 61.75,
          "tax": 25,
          "final_price": 185.25,
          "payment_method": "Cash",
          "payment_method_details": { "id": "uuid", "name": "Cash" },
          "products": [
            {
              "id": "product-uuid",
              "name": "Shirt",
              "price": 222,
              "discount": 61.75,
              "tax": 25,
              "final_price": 185.25,
              "quantity": 1,
              "productValueId": "pv-uuid",
              "attributes": [
                {
                  "id": "attr-uuid",
                  "name": "Size",
                  "nameAr": "المقاس",
                  "value": { "id": "val-uuid", "name": "M", "nameAr": "وسط" }
                }
              ]
            }
          ],
          "reject_reason": null,
          "shiping": null,
          "shiping_price": 0,
          "shiping_status": null,
          "shipping_tracking_number": null,
          "status": "pending",
          "createdAt": "2026-12-19T12:00:00.000Z",
          "updatedAt": "2026-12-19T12:00:00.000Z",
          "branchId": "branch-uuid",
          "branchName": "Nasr City",
          "pointOfSaleId": "pos-uuid",
          "pointOfSaleName": "Counter 1",
          "cashierId": "cashier-uuid",
          "cashierName": "Omar",
          "cashierShiftId": "cs-uuid",
          "shiftId": "shift-uuid",
          "shiftName": "Morning"
        }
      ],
      "page": 1,
      "limit": 10,
      "total": 1
    }
  }
  ```

#### `GET /api/sub_admin/pos-orders/:id`
- **Permission:** `pos_orders` -> `view`
- **Path Params:** `id` (Order ID — يجب أن يكون `type = "pos"` وإلا يرجّع `404`)
- **Response (`200`):** `{ "success": true, "data": { "order": { ... } } }`

---

### 2.2 Permission Selection Update (`GET /api/sub_admin/roles/permissions`)
- تم تعديل `getPermissionsSelection` ليُرجع **`posEnabled`** بجانب `permissions`.
- لا تظهر صلاحيات الـ POS الجديدة (`POS_SUB_ADMIN_PERMISSIONS`) إلا إذا كان `pos_setting.enabled === true`.
- **Response (`200`):**
  ```json
  {
    "success": true,
    "data": {
      "permissions": [
        { "permission": "branches", "actions": ["view", "add", "edit", "delete", "all"] }
      ],
      "posEnabled": true
    }
  }
  ```
- **الصلاحيات الـ 18 الجديدة المضافة في `POS_SUB_ADMIN_PERMISSIONS`:**
  | Module (`permission`) | Actions |
  | --- | --- |
  | `branches` | `view`, `add`, `edit`, `delete`, `all` |
  | `financial_accounts` | `view`, `add`, `edit`, `delete`, `all` |
  | `suppliers` | `view`, `add`, `edit`, `delete`, `all` |
  | `customer_groups` | `view`, `add`, `edit`, `delete`, `all` |
  | `units` | `view`, `add`, `edit`, `delete`, `all` |
  | `warehouses` | `view`, `add`, `edit`, `delete`, `all` |
  | `points_of_sale` | `view`, `add`, `edit`, `delete`, `all` |
  | `shifts` | `view`, `add`, `edit`, `delete`, `all` |
  | `cashiers` | `view`, `add`, `edit`, `delete`, `all` |
  | `cashier_shifts` | `view`, `all` |
  | `expense_categories` | `view`, `add`, `edit`, `delete`, `all` |
  | `expenses` | `view`, `add`, `edit`, `delete`, `all` |
  | `purchases` | `view`, `add`, `edit`, `delete`, `all` |
  | `transfers` | `view`, `add`, `all` |
  | `wasted_products` | `view`, `add`, `edit`, `delete`, `all` |
  | `stocking` | `view`, `add`, `all` |
  | `ledger` | `view`, `all` |
  | `pos_orders` | `view`, `all` |

---

### 2.3 جدول كل الـ Routes الجديدة + الـ `/select` + الصلاحيات + Form-Data

> كل المسارات التالية تحت **`/api/sub_admin`**.
> الـ Routes المعلّمة بـ **POS Gate** تتطلب `pos_setting.enabled === true` وإلا ترجّع `403` برسالة `"POS is not enabled"`.

| Module | Base Route | POS Gate | Endpoints | Form-Data Field |
| --- | --- | --- | --- | --- |
| POS Status | `/pos` | No | `GET /` (`{ enabled: boolean }`) | — |
| Branches | `/branches` | No | `GET /select`, `GET /`, `GET /:id/stock`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` | — |
| Financial Accounts | `/financial-accounts` | No | `GET /select`, `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` | `icon` (single image) |
| Suppliers | `/suppliers` | No | `GET /select`, `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` | — |
| Customer Groups | `/customer-groups` | No | `GET /select`, `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` | — |
| Units | `/units` | No | `GET /select`, `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` | — |
| Warehouses | `/warehouses` | No | `GET /select`, `GET /`, `GET /:id/stock`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` | — |
| Points of Sale | `/points-of-sale` | **Yes** | `GET /select`, `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` | — |
| Shifts | `/shifts` | **Yes** | `GET /select`, `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` | — |
| Cashiers | `/cashiers` | **Yes** | `GET /select`, `GET /`, `GET /:id/shifts`, `POST /:id/logout`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` | `docImage` (max 10 images) |
| Cashier Shifts | `/cashier-shifts` | **Yes** | `GET /` | — |
| Expense Categories | `/expense-categories` | No | `GET /select`, `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` | — |
| Expenses | `/expenses` | No | `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` | — |
| Purchases | `/purchases` | No | `GET /products`, `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` | `receiptImage` (single image) |
| Transfers | `/transfers` | No | `GET /`, `GET /:id`, `POST /` | — |
| Wasted Products | `/wasted-products` | No | `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` | — |
| Stocking | `/stocking` | No | `POST /preview`, `POST /`, `GET /`, `GET /:id` | — |
| Ledger | `/ledger` | No | `GET /` | — |
| POS Orders | `/pos-orders` | No | `GET /`, `GET /:id` | — |

---

## 3. تفاصيل الـ Body / Response / الاختلافات عن Contract v1.1

### 3.1 Settings (`/api/sub_admin/settings`)
- **Endpoints:** `GET /`, `POST /`, `PUT /`
- **حقول جديدة في الـ Request Body (`POST` / `PUT`):**
  | Key | Type | Default | ملاحظة |
  | --- | --- | --- | --- |
  | `stockPurchase` | boolean | `false` | التحكم في سماح التعديل المباشر (`edit`) في الجرد (Stocking). تغييره يتطلب `posEnabled === true` وإلا `403` |
  | `onlineWithPos` | boolean | `false` | ربط طلبات الأونلاين بمخزون أقرب فرع نشط. تغييره يتطلب `posEnabled === true` وإلا `403` |
- **حقل إضافي Read-only في الـ Response (غير مذكور في Contract):**
  - `posEnabled`: `boolean`
  ```json
  {
    "success": true,
    "data": {
      "settings": {
        "stockPurchase": false,
        "onlineWithPos": false,
        "posEnabled": false
      }
    }
  }
  ```

---

### 3.2 Customers (`/api/sub_admin/customers`)
- **Form-Data:** يقبل رفع `image` (اختياري) بجانب باقي الحقول.
- **الحقول المعدّلة والجديدة في `POST /` و`PUT /:id`:**
  | Key | Type | Required on Create | التغيير |
  | --- | --- | --- | --- |
  | `name` | string | yes | موجود |
  | `phone` | string | yes (unique) | موجود |
  | `whats_app` | string \| null | no | موجود (غير مذكور في Contract) |
  | `email` | string \| null | no | **أصبح nullable / optional** |
  | `password` | string \| null (min 6) | no | **أصبح nullable / optional** |
  | `address` | string \| null (max 255) | no | **جديد** |
  | `country` | string \| null (max 100) | no | **جديد** |
  | `city` | string \| null (max 100) | no | **جديد** |
  | `note` | string \| null | no | **جديد** |
  | `groupId` | string \| null | no | **جديد** (يتحقق من وجود الجروب وإلا `400`) |
  | `order_num` | number (int) | no | موجود (غير مذكور في Contract) |
  | `order_sum` | number (int) | no | موجود (غير مذكور في Contract) |
  | `image` | file / string \| null | no | موجود (غير مذكور في Contract) |
- **Response (`GET /` و`GET /:id`):** يحتوي على الحقول الجديدة: `address`, `country`, `city`, `note`, `groupId`.

---

### 3.3 Products (`/api/sub_admin/products`)
- **Form-Data (`POST /` و`PUT /:id`):**
  - `image` (single file, max 1) — مطلوب في Create
  - `gallery` (multiple files, max 10) — اختياري
- **الحقول الجديدة المضافة في `POST /` و`PUT /:id` (بعضها غير مذكور في Contract):**
  | Key | Type | Required | الوصف |
  | --- | --- | --- | --- |
  | `code` | string \| null (max 100) | no | كود المنتج / SKU |
  | `scanCode` | string \| null (max 100) | no | الباركود / Scan Code |
  | `unitId` | uuid \| null | no | معرف الوحدة (`units`) |
  | `hasSerial` | boolean | no (`false`) | لا يمكن تغييره من `true` إلى `false` لو توجد سيريالات في المخزون (`409`) |
  | `alertStock` | number (>= 0) | no (`0`) | حد تنبيه نفاد المخزون |
  | `alertExpiryDateByDays` | int \| null | no (`null`) | عدد الأيام قبل انتهاء الصلاحية للتنبيه |
  | `visibility` | `"all" \| "pos" \| "online"` | no (`"all"`) | مكان ظهور المنتج |
- **حقل جديد داخل كل Variant (`variants[]` -> `product_values`):**
  - `scan_code`: `string | null` (اختياري)
- **الحقول المضافة في `GET /api/sub_admin/products/:id`:**
  - `code`, `scanCode`, `unitId`, `hasSerial`, `alertStock`, `alertExpiryDateByDays`, `visibility`, `branchQuantity[]`, `warehouseStock[]`.

---

### 3.4 Product Branch Prices (`/api/sub_admin/products/:id/branch-prices`)
- **`GET /api/sub_admin/products/:id/branch-prices`**
  - **فرق عن Contract v1.1:** داخل `values[]` يرجّع الكود **`attributes`** بدلاً من `name`:
    ```json
    {
      "success": true,
      "data": [
        {
          "branchId": "b1",
          "branchName": "Nasr City",
          "mainPrice": 200,
          "price": 180,
          "active": true,
          "values": [
            {
              "productValueId": "pv1",
              "price": 190,
              "attributes": [
                {
                  "id": "attr1",
                  "name": "Size",
                  "nameAr": "المقاس",
                  "value": { "id": "val1", "name": "M", "nameAr": "وسط" }
                }
              ]
            }
          ]
        }
      ]
    }
    ```
- **`PUT /api/sub_admin/products/:id/branch-prices`**
  - **Body (strict):**
    ```json
    {
      "branchId": "b1",
      "price": 180,
      "active": true,
      "values": [{ "productValueId": "pv1", "price": 190 }]
    }
    ```

---

### 3.5 Cashiers (`/api/sub_admin/cashiers`)
- **Form-Data (`POST /` و`PUT /:id`):**
  - Field name: `docImage` (حتى 10 صور) أو يمكن إرسال URL/مصفوفة URLs.
- **فرق في Zod Validator عن Contract:**
  - `password`: `min(4)` (وليس `min(6)`).
  - حقل **`status`**: `"active" | "inactive"` متاح (اختياري) في `POST` و`PUT`.
  - `.strict()`: يرفض أي مفتاح غير معرّف (مثل `pointOfSaleId`, `pointOfSaleName`, `cashierShiftId`).
- **Action Endpoints:**
  - `POST /api/sub_admin/cashiers/:id/logout` (بدون body) — Permission: `cashiers:edit`
  - `GET /api/sub_admin/cashiers/:id/shifts` — Permission: `cashier_shifts:view`

---

### 3.6 Financial Accounts (`/api/sub_admin/financial-accounts`)
- **Form-Data (`POST /` و`PUT /:id`):**
  - Field name: `icon` (صورة واحدة) أو URL string.
- **Zod Validator:** `.strict()` (يرفض إرسال `branchIds` بـ `400`).
- **Default Cash Account:** يُنشأ تلقائياً باسم `Cash` / `نقدي` مع `isDefault: true` ولا يمكن حذفه (`409`).

---

### 3.7 Purchases (`/api/sub_admin/purchases`)
- **Form-Data (`POST /` و`PUT /:id`):**
  - Field name: `receiptImage` (صورة واحدة) أو URL string.
  - الحقول النصية مثل `lines` و`payments` يمكن إرسالها كـ JSON string في `multipart/form-data` ويتم تحليلها تلقائياً بـ `parseFormDataJson`.
- **Search Products (`GET /api/sub_admin/purchases/products?search=`):**
  - **فرق عن Contract:** يرجّع **`price`** داخل كل item في `productValues` (`{ productValueId, sku, price, attributes }`).
  - Response: `{ "success": true, "data": [ ... ] }` (حتى 20 عنصر بدون pagination).
- **Delete Response:** `{ "success": true, "data": { "deleted": true } }`.

---

### 3.8 Transfers (`/api/sub_admin/transfers`)
- **فرق عن Contract v1.1:**
  - في `POST /api/sub_admin/transfers`، الـ line يقبل فقط:
    `{ productId, productValueId?, quantity, serials? }` (بدون `attributes` لأن السيرفر يبنيها تلقائياً من `productValueId`).

---

### 3.9 Online Orders (Sub-Admin) — تغيّر في السلوك
- `GET /api/sub_admin/orders`
- `GET /api/sub_admin/orders/:id`
- `GET /api/sub_admin/orders/status-counts`
- **التعديل:** تمت إضافة شرط `eq(orders.type, "online")` بحيث **لا تظهر طلبات POS أبداً** في هذه الـ endpoints القديمة. لعرض طلبات POS استخدم `GET /api/sub_admin/pos-orders`.

---

## 4. تغييرات الـ Storefront APIs (`/api/user/*`)

| Endpoint | التغيير |
| --- | --- |
| `POST /api/user/auth/login` | يرفض تسجيل الدخول إذا كان `customer.password === null` أو `customer.email === null` (`401 Invalid email or password`) |
| `GET /api/user/orders` | يفلتر الآن `type = 'online'` فقط (لا يرجّع طلبات POS للعميل) |
| `GET /api/user/orders/track` | يفلتر الآن `type = 'online'` فقط |
| `GET /api/user/products/*` | كل استعلامات المنتجات (القوائم، البراند، upselling، best sellers، featured، review) أصبحت تفلتر `visibility IN ('online', 'all')` فلا تظهر منتجات `pos` فقط في المتجر الإلكتروني |
| `POST /api/user/checkout/*` | عند تفعيل `onlineWithPos = true` في `settings`، يستخدم `onlineFulfillmentService` لخصم المخزون من أقرب فرع نشط به كمية كافية |
| `customerAuth` middleware | أصبح يتعامل مع `customer.email` كـ nullable (`customer.email ?? undefined`) |

---

## 5. تعديلات الـ Central Repo (`ECommerce`) وتحديث اليوم (`2026-12-20`)

لم تُضَف Endpoints جديدة في مشروع `ECommerce` المركزي؛ كل التعديلات كانت لمزامنة تعريفات جداول التينانت:
- `src/services/tenantSchema/definitions/v1_1Core.ts`
- `src/services/tenantSchema/definitions/v1_1Inventory.ts` (تم تعديل بسيط عليه اليوم في `5c4a6a2`, `fa96509`, `c675d53`)
- `src/services/tenantSchema/definitions/v1_1Pos.ts`
- `src/services/tenantSchema/defaultFinancialAccountSeed.ts`
- `src/services/tenantSchemaService.ts`
- `src/models/tenant/productStock.ts` (تعديل بسيط اليوم في `fa96509` / `c675d53`)
