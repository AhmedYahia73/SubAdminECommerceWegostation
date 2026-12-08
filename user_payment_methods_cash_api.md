# User Payment Methods (Cash Support) API Documentation

> توثيق التعديلات والـ API الخاصة بعرض طرق الدفع للـ **User (Storefront)** بعد إضافة دعم الـ **Cash** (التغييرات غير المرفوعة على GitHub).

---

## 1. شرح التعديلات (Summary of Changes)

- **الملف المعدل**: `src/controllers/user/lookups.ts` (`getUserPaymentMethods`)
- **الراوتر**: `src/routes/user/paymentMethods.ts` (مربوط في `src/routes/user/index.ts` على المسار `/api/user/payment_methods`)
- **تفاصيل التعديل**:
  - تم إضافة جدول `cash` إلى الاستعلام المتوازي داخل `getUserPaymentMethods` بجانب بوابات الدفع التلقائية (`paymob`, `fawry`, `gedia`, `kashier`).
  - تم إضافة `"cash"` إلى النوع `AutoPaymentDefaultName`.
  - **سلوك الـ `cash` في الاستجابة (`auto_payment_methods`)**:
    1. إذا كان هناك سجل في جدول `cash` وحالته `status = true`: يظهر في `auto_payment_methods` بالاسم واللوجو المسجلين في إعدادات المتجر مع `default_name: "cash"`.
    2. إذا كان هناك سجل في جدول `cash` وحالته `status = false`: **لا يظهر** في `auto_payment_methods` (معطل من الـ Sub-Admin).
    3. إذا **لم يوجد** أي سجل في جدول `cash` بعد: يتم إرجاع قيمة افتراضية تلقائيًا:
       `{ "name": "cash", "logo": null, "default_name": "cash" }`.

---

## 2. Endpoint: جلب طرق الدفع المتاحة للمستخدم

- **Method & URL**: `GET /api/user/payment_methods`
- **Authentication**: غير مطلوب (Public Storefront Endpoint)

### Headers
| Header | Required | Value / Description |
| :--- | :---: | :--- |
| `x-subdomain` | **نعم** (أو عبر الـ Host) | اسم الـ Subdomain الخاص بالمتجر (مثال: `ahmed`) |

### Query Parameters
| Param | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `lang` | `string` | لا | كود اللغة المطلوبة (مثال: `ar` أو `en`) لترجمة أسماء طرق الدفع متعددة اللغات |

### Body
- لا يوجد (GET Request).

---

## 3. Example Response (200 OK)

```json
{
  "success": true,
  "data": {
    "payment_methods": [
      {
        "id": "uuid-manual-method",
        "name": "تحويل بنكي",
        "description": "التحويل على الحساب البنكي",
        "icon": "https://ahmed.wego.com/uploads/ahmed/bank.png"
      }
    ],
    "auto_payment_methods": [
      {
        "name": "Paymob",
        "logo": "https://ahmed.wego.com/uploads/ahmed/paymob.png",
        "default_name": "paymob"
      },
      {
        "name": "Cash on Delivery",
        "logo": "https://ahmed.wego.com/uploads/ahmed/cash.png",
        "default_name": "cash"
      }
    ]
  }
}
```

### ملاحظات للـ Frontend:
- `payment_methods`: طرق الدفع اليدوية المضافة من جدول `payment_methods` (`status = true`).
- `auto_payment_methods`: بوابات الدفع التلقائية المفعلة + الدفع النقدي (`default_name: "cash"`).
- حقل `name` في عنصر `cash` هو نص مباشر (`string`) وليس كائن لغات، ويتم إرجاعه كما هو مسجل في جدول `cash` (أو `"cash"` افتراضيًا إذا لم يتم إعداده).
