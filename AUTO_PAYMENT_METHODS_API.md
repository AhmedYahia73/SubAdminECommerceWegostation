# Auto Payment Methods (`GET /api/user/payment_methods`) — Frontend Docs

توثيق خاص بإضافة حقل **`auto_payment_methods`** في Endpoint عرض طرق الدفع بالمتجر، وربطه مع الـ Checkout وفصل حالة المحفظة (`wallet_status`) عن حالة الكارت (`status`).

---

## ملخص التعديلات (شرح التعديلات)

1. تحديث `GET /api/user/payment_methods` ليرجع مصفوفة جديدة باسم **`auto_payment_methods`** بجانب **`payment_methods`** (الطرق اليدوية).
2. تجمع `auto_payment_methods` بوابات الدفع الأونلاين المفعّلة فقط في Array واحدة، بحيث يحتوي كل عنصر على 3 مفاتيح أساسية ثابتة:
   - `name`: الاسم مترجم حسب `lang`.
   - `logo`: رابط الصورة (URL).
   - `default_name`: المعرف الثابت الذي يُرسل في `POST /api/user/checkout` داخل حقل `payment_method`، وقيمته واحدة من 5 قيم فقط:
     - `"paymob"` (عند `paymob.status === true`)
     - `"paymob_wallet"` (عند `paymob.wallet_status === true` — يقرأ من `wallet_name` و `wallet_logo`)
     - `"fawry"` (عند `fawry.status === true`)
     - `"gedia"` (عند `gedia.status === true`)
     - `"kashier"` (عند `kashier.status === true`)
3. فصل `wallet_status` عن `status` في بوابة Paymob: يمكن تفعيل أو تعطيل `paymob_wallet` بشكل مستقل تماماً عن تفعيل الدفع بالكارت (`paymob`).

---

## 1. عرض طرق الدفع المتاحة (يدوية + أونلاين)

- **Endpoint:** `GET /api/user/payment_methods`
- **Authentication:** غير مطلوب (Public Storefront)

### Headers

| Header | Required | الوصف |
| :--- | :--- | :--- |
| `x-subdomain` | مشروط | Subdomain التاجر (أو يُستخرج تلقائياً من الـ `Host` / `x-custom-domain`) |
| `lang` | اختياري | `ar` أو `en` (بديل عن query param) |

### Query Params

| Param | Type | Required | الوصف |
| :--- | :--- | :--- | :--- |
| `lang` | `string` | اختياري | كود اللغة المطلوبة لترجمة `name` و `description` (مثل `ar` أو `en`) |

### Body
- لا يوجد (GET Request).

### Response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "payment_methods": [
      {
        "id": "ca64c2c5-cb97-11f1-87dc-c3c8a2d02c6c",
        "name": "التحويل البنكي المباشر",
        "description": "إيداع وتحويل بنكي مع إرفاق صورة الإيصال",
        "icon": "https://wegostores.com/uploads/bank.png"
      }
    ],
    "auto_payment_methods": [
      {
        "name": "باي موب (Paymob)",
        "logo": "https://api-ahmed.wegostores.com/uploads/paymob.png",
        "default_name": "paymob"
      },
      {
        "name": "فودافون كاش",
        "logo": "https://api-ahmed.wegostores.com/uploads/vodafone-cash.png",
        "default_name": "paymob_wallet"
      },
      {
        "name": "شبكة فوري (Fawry)",
        "logo": "https://api-ahmed.wegostores.com/uploads/fawry.png",
        "default_name": "fawry"
      },
      {
        "name": "جيديا (Geidea)",
        "logo": "https://api-ahmed.wegostores.com/uploads/gedia.png",
        "default_name": "gedia"
      },
      {
        "name": "كاشير (Kashier)",
        "logo": "https://api-ahmed.wegostores.com/uploads/kashier.png",
        "default_name": "kashier"
      }
    ]
  }
}
```

### شرح حقول كل عنصر في `auto_payment_methods`

| الحقل | النوع | الوصف |
| :--- | :--- | :--- |
| `name` | `string` | اسم طريقة الدفع مترجم حسب `lang` (وفي حالة `paymob_wallet` يأتي من `wallet_name`) |
| `logo` | `string \| null` | رابط صورة شعار البوابة (وفي حالة `paymob_wallet` يأتي من `wallet_logo`) |
| `default_name` | `"paymob" \| "paymob_wallet" \| "fawry" \| "gedia" \| "kashier"` | القيمة التي يرسلها الفرونت إند في حقل `payment_method` عند استدعاء `POST /api/user/checkout` |

---

## 2. استخدام `auto_payment_methods` في الـ Checkout

- **Endpoint:** `POST /api/user/checkout`
- عند اختيار العميل أي طريقة من `auto_payment_methods`:
  - أرسل `payment_method` بقيمة `item.default_name` (بدون إرسال `payment_method_id` أو `receipt`).
  - لو `item.default_name === "paymob_wallet"`، يُفضّل إظهار حقل رقم المحفظة `wallet_phone` (اختياري، ولو لم يُرسل سيُستخدم رقم هاتف العميل تلقائياً).

### مثال Body عند اختيار طريقة من `auto_payment_methods`

```json
{
  "payment_method": "paymob_wallet",
  "wallet_phone": "01012345678",
  "address_id": "550e8400-e29b-41d4-a716-446655440000",
  "shiping": "boosta",
  "shiping_price": 50
}
```

### Response (`201 Created`)

```json
{
  "success": true,
  "data": {
    "message": "Order placed successfully",
    "payment_url": "https://accept.paymobsolutions.com/...",
    "boosta_delivery": null,
    "order": {
      "id": "ord-uuid",
      "order_number": 110,
      "payment_method": "paymob_wallet",
      "status": "faild",
      "transaction_id": "668347714"
    }
  }
}
```

> **ملاحظة للفرونت إند:**
> - **طرق الدفع اليدوية (`payment_methods`)**: يرسل فيها الفرونت `payment_method_id` + ملف `receipt` (وتبدأ بحالة `pending`).
> - **طرق الدفع الأونلاين (`auto_payment_methods`)**: يرسل فيها الفرونت `payment_method: item.default_name` فقط، ثم يوجّه العميل إلى `payment_url`، وتبدأ حالة الأوردر بـ `faild` حتى يتم تأكيد الدفع عبر الـ Callback وتحويلها إلى `approve`.
