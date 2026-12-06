# توثيق تعديلات الـ User APIs (Storefront - Public)

هذا الملف يوثق التعديلات والإضافات الخاصة بواجهات المستخدم (`user`) التي تمت في المشروع، مع تفاصيل الـ API، الـ Headers، الـ Params، الـ Body، الـ Response، وشرح السلوك.

---

## 1. شرح التعديلات الخاصة بـ `user`

### أ) إضافة API عام لجلب الـ Popups الفعّالة (بدون Auth)
- تم إضافة حقل `start_date` (`DATE NULL`) وحقل `end_date` (`DATE NULL`) وحقل `status` (`BOOLEAN DEFAULT TRUE`) إلى جدول `popup`.
- تم إنشاء Endpoint عام بدون تسجيل دخول (No Auth Token Required) يعرض فقط الـ Popups التي تحقق الشروط التالية:
  1. `status = true`.
  2. تاريخ اليوم (`CURDATE` بصيغة `YYYY-MM-DD`) يساوي أو يقع بين `start_date` و`end_date`:
     - `start_date IS NULL OR start_date <= today`
     - `end_date IS NULL OR end_date >= today`
- جميع روابط الصور في حقل `image` يتم إرجاعها كروابط كاملة (Full URLs)، والنصوص (`name`, `description`) يتم إرجاعها مترجمة حسب اللغة المطلوبة.

### ب) تحويل علاقات العميل في قاعدة البيانات إلى `ON DELETE CASCADE`
- **`address.customer_id`** -> تم تحويله من `SET NULL` إلى `CASCADE`.
- **`order_cart.customer_id`** -> تم تحويله من `SET NULL` إلى `CASCADE`.
- **`order_items.product_id`** -> تم تحويله من `RESTRICT` إلى `CASCADE`.
- **الأثر**: عند حذف حساب عميل أو منتج، يتم حذف عناوينه وسلات التسوق الخاصة به تلقائياً دون ترك بيانات معلّقة.

---

## 2. تفاصيل الـ API الجديد

### جلب الـ Popups الفعالة حالياً (`GET /api/user/popups`)

- **Method & URL**: `GET /api/user/popups`
- **Authentication**: **غير مطلوب (Public / Without Auth)**

#### Headers
| Header | Required | Description | Example |
| :--- | :---: | :--- | :--- |
| `x-subdomain` | نعم (أو عبر الدومين) | اسم الـ tenant (الـ subdomain) | `ahmed` |
| `lang` | لا | كود اللغة المطلوبة (أو عبر query `?lang=`) | `ar` أو `en` |

#### Query Params
| Param | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `lang` | `string` | لا | كود اللغة المطلوبة للـ `name` و`description` (يرجع للغة الأولى تلقائياً إذا لم تتوفر الترجمة) |

#### Path Params
لا يوجد.

#### Request Body
لا يوجد.

#### Success Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "popups": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "name": "عرض الصيف",
        "image": [
          "https://ahmed.wego.com/uploads/abc123.png",
          "https://ahmed.wego.com/uploads/def456.png"
        ],
        "link": "https://ahmed.wego.com/offers",
        "description": "خصم 20% على جميع المنتجات",
        "start_date": "2026-12-01",
        "end_date": "2026-12-31",
        "status": true
      }
    ]
  }
}
```

#### Error Response (`400 / 404` في حال عدم وجود الـ Subdomain)
```json
{
  "success": false,
  "error": {
    "code": 404,
    "message": "Subdomain not found",
    "details": "Subdomain not found"
  }
}
```
