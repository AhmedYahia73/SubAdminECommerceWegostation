# Sub-Admin API Documentation & Changes (`categories` & `brands`)

## شرح التعديلات (Changelog)

تمت إضافة حقل `featured` من نوع `boolean` وبقيمة افتراضية `false` في قاعدة البيانات (Tenant Schema) لجدولي `category` و`brand`، وتحديث الـ Validators والـ Controllers الخاصة بهما بحيث يكون الحقل **مطلوباً (`required`)** ومن نوع **`boolean`** عند الإنشاء والتعديل، مع إرجاعه كـ `boolean` عند الجلب:

1. **Models (`SubAdminECommerce`)**:
   - `src/models/tenant/categories.ts`: إضافة العمود `featured: boolean("featured").default(false).notNull()`.
   - `src/models/tenant/brands.ts`: إضافة العمود `featured: boolean("featured").default(false).notNull()`.
2. **Tenant Schema Sync (`TENANT_TABLE_DEFINITIONS`)**:
   - تحديث `src/services/tenantSchemaService.ts` في مشروعي `SubAdminECommerce` و`ECommerce` بإضافة `featured BOOLEAN NOT NULL DEFAULT FALSE` لجدولي `category` و`brand` (لضمان إنشائه في أي Tenant جديد وإضافته للـ Tenants الحاليين عبر `npm run db:migrate:tenants`).
3. **Validators**:
   - `src/validators/sub_admin/common.ts`: إضافة `booleanSchema` لتحويل القيم النصية القادمة من `multipart/form-data` (`"true"`, `"false"`, `"1"`, `"0"`) إلى `boolean` والتحقق من أنه مطلوب.
   - `src/validators/sub_admin/categories.ts`: إضافة `featured: booleanSchema` (مطلوب) في `createCategorySchema` و`updateCategorySchema`.
   - `src/validators/sub_admin/brands.ts`: إضافة `featured: booleanSchema` (مطلوب) في `createBrandSchema` و`updateBrandSchema`.
4. **Controllers**:
   - `src/controllers/sub_admin/categories.ts`: تحديث `getCategoryById`, `createCategory`, `updateCategory`.
   - `src/controllers/sub_admin/brands.ts`: تحديث `getBrandById`, `createBrand`, `updateBrand`.

---

## Headers المشتركة لجميع Endpoints الخاصة بـ `sub_admin`

| Header | Required | Description |
| :--- | :---: | :--- |
| `Authorization` | Yes | `Bearer <admin_jwt_token>` |
| `x-subdomain` | Yes* | اسم الـ subdomain الخاص بالـ Tenant (مثل `ahmed`) — أو يُستخرج تلقائياً من الـ `Host` |
| `Content-Type` | Yes | `multipart/form-data` (عند رفع صور) أو `application/json` (عند إرسال روابط صور جاهزة) |

---

## 1. Categories APIs (`/api/sub_admin/categories`)

### 1.1 Get Category By ID
- **Endpoint**: `GET /api/sub_admin/categories/:id`
- **الشرح**: جلب بيانات فئة واحدة باستخدام الـ `id` مع إرجاع الاسم متعدد اللغات (`name`)، والاسم المترجم (`localized_name`)، وحالة `featured`.

#### Params
| Param | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `id` | `string (UUID)` | Yes | معرّف الفئة |

#### Query Params
| Query | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `lang` | `string` | No | كود اللغة المطلوبة للـ `localized_name` (مثل `ar` أو `en`) |

#### Body
لا يوجد.

#### Response (`200 OK`)
```json
{
  "category": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": {
      "ar": "إلكترونيات",
      "en": "Electronics"
    },
    "localized_name": "إلكترونيات",
    "category_id": null,
    "order_number": 1,
    "featured": true,
    "banner": "https://example.com/uploads/banner.png",
    "icon": "https://example.com/uploads/icon.png",
    "cover_image": "https://example.com/uploads/cover.png",
    "createdAt": "2026-12-03T10:00:00.000Z",
    "updatedAt": "2026-12-03T10:00:00.000Z"
  }
}
```

---

### 1.2 Create Category
- **Endpoint**: `POST /api/sub_admin/categories`
- **الشرح**: إنشاء فئة جديدة. حقل `featured` أصبح **إجبارياً (`required`)** ويجب أن يكون `boolean` (أو `"true"`/`"false"`/`"1"`/`"0"` في `form-data`).

#### Params
لا يوجد.

#### Body (`multipart/form-data` أو `application/json`)
| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `name` | `object (JSON)` | Yes | أسماء الفئة باللغات (أول لغة مطلوبة، مثل `{"ar": "ملابس", "en": "Clothes"}`) |
| `featured` | `boolean` | **Yes** | هل الفئة مميزة؟ (`true` / `false`) |
| `category_id` | `string (UUID) \| null` | No | معرّف الفئة الأب (في حالة الفئة الفرعية) |
| `order_number` | `number (int)` | No | ترتيب الظهور (الافتراضي `0`) |
| `banner` | `file \| string \| null` | No | صورة البانر (ملف أو URL) |
| `icon` | `file \| string \| null` | No | أيقونة الفئة (ملف أو URL) |
| `cover_image` | `file \| string \| null` | No | صورة الغلاف (ملف أو URL) |

#### Response (`201 Created`)
```json
{
  "message": "Category created successfully"
}
```

---

### 1.3 Update Category
- **Endpoint**: `PUT /api/sub_admin/categories/:id`
- **الشرح**: تعديل بيانات فئة حالية. حقل `featured` **مطلوب (`required`)** ويجب إرساله كـ `boolean`.

#### Params
| Param | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `id` | `string (UUID)` | Yes | معرّف الفئة |

#### Body (`multipart/form-data` أو `application/json`)
| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `featured` | `boolean` | **Yes** | هل الفئة مميزة؟ (`true` / `false`) |
| `name` | `object (JSON)` | No | أسماء الفئة باللغات |
| `category_id` | `string (UUID) \| null` | No | معرّف الفئة الأب |
| `order_number` | `number (int)` | No | ترتيب الظهور |
| `banner` | `file \| string \| null` | No | صورة البانر الجديدة (أو `null`/`""` لحذفها) |
| `icon` | `file \| string \| null` | No | الأيقونة الجديدة (أو `null`/`""` لحذفها) |
| `cover_image` | `file \| string \| null` | No | صورة الغلاف الجديدة (أو `null`/`""` لحذفها) |

#### Response (`200 OK`)
```json
{
  "message": "Category updated successfully"
}
```

---

## 2. Brands APIs (`/api/sub_admin/brands`)

### 2.1 Get Brand By ID
- **Endpoint**: `GET /api/sub_admin/brands/:id`
- **الشرح**: جلب بيانات علامة تجارية واحدة باستخدام الـ `id` متضمنةً حقل `featured` كـ `boolean`.

#### Params
| Param | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `id` | `string (UUID)` | Yes | معرّف العلامة التجارية |

#### Body
لا يوجد.

#### Response (`200 OK`)
```json
{
  "brand": {
    "id": "550e8400-e29b-41d4-a716-446655440001",
    "name": "Nike",
    "logo": "https://example.com/uploads/nike-logo.png",
    "featured": false,
    "createdAt": "2026-12-03T10:00:00.000Z",
    "updatedAt": "2026-12-03T10:00:00.000Z"
  }
}
```

---

### 2.2 Create Brand
- **Endpoint**: `POST /api/sub_admin/brands`
- **الشرح**: إنشاء علامة تجارية جديدة. حقل `featured` **مطلوب (`required`)** ومن نوع `boolean`.

#### Params
لا يوجد.

#### Body (`multipart/form-data` أو `application/json`)
| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `name` | `string` | Yes | اسم العلامة التجارية |
| `logo` | `file \| string` | Yes | شعار العلامة التجارية (ملف أو URL) |
| `featured` | `boolean` | **Yes** | هل العلامة التجارية مميزة؟ (`true` / `false`) |

#### Response (`201 Created`)
```json
{
  "message": "Brand created successfully"
}
```

---

### 2.3 Update Brand
- **Endpoint**: `PUT /api/sub_admin/brands/:id`
- **الشرح**: تعديل بيانات علامة تجارية حالية. حقل `featured` **مطلوب (`required`)** ومن نوع `boolean`.

#### Params
| Param | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `id` | `string (UUID)` | Yes | معرّف العلامة التجارية |

#### Body (`multipart/form-data` أو `application/json`)
| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `featured` | `boolean` | **Yes** | هل العلامة التجارية مميزة؟ (`true` / `false`) |
| `name` | `string` | No | اسم العلامة التجارية |
| `logo` | `file \| string` | No | الشعار الجديد |

#### Response (`200 OK`)
```json
{
  "message": "Brand updated successfully"
}
```
