# Sub-Admin Color Attribute & Values API Documentation

> توثيق التعديلات والـ APIs الخاصة بـ **Color Attribute** وقيمه (مع عمود `value` لتخزين كود اللون مثل `#FF0000`) للـ **Sub-Admin**.

---

## 1. الشرح وملخص التعديلات (Summary of Changes)

1. **إضافة عمود `value` (Nullable) في جدول `value`**:
   - ملف الموديل: `src/models/tenant/values.ts`.
   - النوع: `VARCHAR(255) NULL` (اختياري/قابل لأن يكون `null`، ويُستخدم لتخزين كود اللون مثل `#FAEBD7` أو أي قيمة إضافية).
   - تم تحديث `TENANT_TABLE_DEFINITIONS` في:
     - `SuperECommerce/src/services/tenantSchemaService.ts`
     - `TenantECommerce/src/services/tenantSchemaService.ts`

2. **Seed تلقائي لـ Attribute `Color` وقيمه (106 لون)**:
   - ملف الـ Seed: `src/services/defaultColorSeedService.ts` في المشروعين (`SuperECommerce` و `TenantECommerce`).
   - أي **Tenant جديد** يتم إنشاؤه من Super Admin عبر `createTenantSchema(subdomain)` يتم فيه إنشاء Attribute باسم `{"ar": "اللون", "en": "Color"}` وإضافة جميع الألوان الـ 106 تلقائياً (`name: { ar, en }`, `value: code`).
   - أي **Tenant حالي** يتم تحديثه عبر تشغيل `npm run db:migrate:tenants` (`migrateTenantSchema(subdomain)`) ليتم إضافة عمود `value` وإنشاء الـ `Color` attribute وألوانه بشكل آمن (Idempotent) دون تكرار أو فقدان بيانات.

3. **إضافة Endpoints مخصصة للـ `Color` Attribute في الـ Sub-Admin**:
   - الراوتر: `src/routes/sub_admin/attributes.ts` (تحت `/api/sub_admin/attributes`).
   - الكنترولر: `src/controllers/sub_admin/attributes.ts`.
   - الفاليديشن (Zod): `src/validators/sub_admin/attributes.ts`.

---

## 2. Headers المشتركة (Common Headers)

| Header | Required | Value / Description |
| :--- | :---: | :--- |
| `x-subdomain` | **نعم** (أو عبر الـ Host) | اسم الـ Subdomain الخاص بالمتجر (مثال: `ahmed`) |
| `Authorization` | **نعم** | `Bearer <sub_admin_jwt_token>` |
| `Content-Type` | في `POST` / `PUT` | `application/json` |

---

## 3. Endpoints

### 3.1. جلب الـ Color Attribute مع جميع قيمه
- **Method & URL**: `GET /api/sub_admin/attributes/color`
- **Permission**: `attributes` -> `view`
- **Path Params**: لا يوجد
- **Query Params**:
  | Param | Type | Required | Description |
  | :--- | :--- | :---: | :--- |
  | `lang` | `string` | لا | كود اللغة المطلوبة لترجمة `name` (مثال: `ar` أو `en`). عند عدم التمرير أو عدم توفر اللغة يرجع لأول لغة متاحة. |
- **Body**: لا يوجد

#### Response (`200 OK`):
```json
{
  "success": true,
  "data": {
    "attribute": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "اللون",
      "names": {
        "ar": "اللون",
        "en": "Color"
      },
      "createdAt": "2026-12-10T11:00:00.000Z",
      "updatedAt": "2026-12-10T11:00:00.000Z",
      "values": [
        {
          "id": "a1b2c3d4-0000-0000-0000-000000000001",
          "name": "أبيض عتيق",
          "names": {
            "ar": "أبيض عتيق",
            "en": "AntiqueWhite"
          },
          "value": "#FAEBD7",
          "createdAt": "2026-12-10T11:00:00.000Z",
          "updatedAt": "2026-12-10T11:00:00.000Z"
        }
      ]
    }
  }
}
```

#### Error Responses:
- `404 Not Found`: `{ "success": false, "message": "Color attribute not found" }`

---

### 3.2. إضافة قيمة لون جديدة لـ Color Attribute
- **Method & URL**: `POST /api/sub_admin/attributes/color/values`
- **Permission**: `attributes` -> `edit`
- **Path Params / Query Params**: لا يوجد
- **Body (`application/json`)**:
  | Field | Type | Required | Description |
  | :--- | :--- | :---: | :--- |
  | `name` | `Record<string, string>` | **نعم** | كائن اللغات (لغة واحدة على الأقل مطلوبة)، مثال: `{ "ar": "أزرق سماوي", "en": "SkyBlue" }` |
  | `value` | `string \| null` | لا | كود اللون (مثال: `"#87CEEB"`)، ويمكن أن يكون `null` أو غير مرسل |

#### Example Request Body:
```json
{
  "name": {
    "ar": "أزرق ملكي فاتح",
    "en": "LightRoyalBlue"
  },
  "value": "#5B82F6"
}
```

#### Response (`201 Created`):
```json
{
  "success": true,
  "data": {
    "message": "Color value added successfully"
  }
}
```

#### Error Responses:
- `400 Bad Request`: فشل التحقق من `name` أو `value` (Validation error).
- `404 Not Found`: `{ "success": false, "message": "Color attribute not found" }`

---

### 3.3. تعديل قيمة لون تابعة لـ Color Attribute
- **Method & URL**: `PUT /api/sub_admin/attributes/color/values/:valueId`
- **Permission**: `attributes` -> `edit`
- **Path Params**:
  | Param | Type | Required | Description |
  | :--- | :--- | :---: | :--- |
  | `valueId` | `string` (UUID) | **نعم** | معرّف القيمة (`value.id`) المراد تعديلها |
- **Query Params**: لا يوجد
- **Body (`application/json`)**:
  > يجب إرسال حقل واحد على الأقل (`name` أو `value`).

  | Field | Type | Required | Description |
  | :--- | :--- | :---: | :--- |
  | `name` | `Record<string, string>` | لا | كائن اللغات المحدّث |
  | `value` | `string \| null` | لا | كود اللون الجديد (أو `null` لمسح الكود) |

#### Example Request Body:
```json
{
  "name": {
    "ar": "أزرق غامق",
    "en": "DeepBlue"
  },
  "value": "#001F5B"
}
```

#### Response (`200 OK`):
```json
{
  "success": true,
  "data": {
    "message": "Color value updated successfully"
  }
}
```

#### Error Responses:
- `400 Bad Request`: في حالة عدم إرسال أي من `name` أو `value`، أو خطأ في صيغة البيانات.
- `404 Not Found`:
  - `{ "success": false, "message": "Color attribute not found" }`
  - `{ "success": false, "message": "Color value not found" }` (إذا كان `valueId` غير موجود أو غير تابع لـ `Color`).

---

### 3.4. حذف قيمة لون واحدة من Color Attribute
- **Method & URL**: `DELETE /api/sub_admin/attributes/color/values/:valueId`
- **Permission**: `attributes` -> `delete`
- **Path Params**:
  | Param | Type | Required | Description |
  | :--- | :--- | :---: | :--- |
  | `valueId` | `string` (UUID) | **نعم** | معرّف القيمة (`value.id`) المراد حذفها |
- **Query Params / Body**: لا يوجد

#### Response (`200 OK`):
```json
{
  "success": true,
  "data": {
    "message": "Color value deleted successfully"
  }
}
```

#### Error Responses:
- `404 Not Found`: `{ "success": false, "message": "Color value not found" }`

---

### 3.5. حذف مجموعة قيم ألوان (Bulk Delete)
- **Method & URL**:
  - `POST /api/sub_admin/attributes/color/values/bulk-delete`
  - أو `DELETE /api/sub_admin/attributes/color/values/bulk`
- **Permission**: `attributes` -> `delete`
- **Path Params / Query Params**: لا يوجد
- **Body (`application/json`)**:
  | Field | Type | Required | Description |
  | :--- | :--- | :---: | :--- |
  | `ids` | `string[]` | **نعم** | مصفوفة تحتوي على معرّفات قيم الألوان (`value.id`) المراد حذفها |

#### Example Request Body:
```json
{
  "ids": [
    "a1b2c3d4-0000-0000-0000-000000000001",
    "a1b2c3d4-0000-0000-0000-000000000002"
  ]
}
```

#### Response (`200 OK`):
```json
{
  "success": true,
  "data": {
    "message": "2 color value(s) deleted successfully",
    "deletedCount": 2
  }
}
```
> إذا لم تتطابق أي `ids` مع قيم تابعة لـ `Color` يرجع `{ "message": "No matching color values found", "deletedCount": 0 }`.
