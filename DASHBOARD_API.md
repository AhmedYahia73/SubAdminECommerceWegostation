# Sub-Admin Dashboard API Documentation

## Endpoint

- **Method:** `GET`
- **URL:** `/api/sub_admin/dashboard`
- **Auth:** Admin only (`checkOnlyAdmin`)

---

## Headers

| Header | Required | Type | Description |
| :--- | :--- | :--- | :--- |
| `Authorization` | Yes (or cookie `token`) | `string` | Bearer JWT token: `Bearer <token>` |
| `x-subdomain` | Yes (unless resolved from hostname) | `string` | Tenant subdomain (e.g. `ahmed`) |
| `lang` | No | `string` | Preferred language for localized fields (e.g. `ar`, `en`). Can also be passed via `?lang=`. Defaults to `ar` / first available language. |

---

## Query Parameters (Params)

| Param | Required | Type | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `from` | No | `string` (ISO date or `YYYY-MM-DD`) | Start of current year (`YYYY-01-01T00:00:00.000Z`) | Start date for filtering statistics. If `YYYY-MM-DD` is passed, starts at `00:00:00.000Z`. |
| `to` | No | `string` (ISO date or `YYYY-MM-DD`) | Current date/time (`now`) | End date for filtering statistics. If `YYYY-MM-DD` is passed, ends at `23:59:59.999Z`. |
| `lang` | No | `string` | `ar` | Language code used to localize product names in `top_products`. |

> **Note:** If `from` is greater than `to`, the API returns `400 Bad Request`.

---

## Request Body

None (`GET` request — no body is required).

---

## Response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "filter": {
      "from": "2026-01-01T00:00:00.000Z",
      "to": "2026-12-01T09:12:00.000Z"
    },
    "orders_by_status": {
      "pending": 12,
      "approve": 45,
      "reject": 3,
      "faild": 2,
      "canceled": 5,
      "returned": 1
    },
    "monthly_revenue": [
      {
        "month": "2026-01",
        "final_price": 15400.5
      },
      {
        "month": "2026-02",
        "final_price": 22100
      }
    ],
    "top_products": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "name": "iPhone 16 Pro",
        "image": "https://example.com/uploads/iphone.png",
        "price": 50000,
        "total_sold": 34,
        "total_revenue": 1700000
      }
    ],
    "top_customers": [
      {
        "id": "660e8400-e29b-41d4-a716-446655440001",
        "name": "Ahmed Ali",
        "phone": "01012345678",
        "email": "ahmed@example.com",
        "image": "https://example.com/uploads/avatar.png",
        "total_orders": 8,
        "total_spent": 42500
      }
    ]
  }
}
```

---

## الشرح (Explanation)

1. **الفلترة بالتاريخ (`from` & `to`)**:
   - يمكن تمرير `from` و `to` في الـ Query Params لتحديد الفترة الزمنية المطلوبة.
   - في حالة عدم إرسال `from` أو `to`، يتم تلقائياً حساب الإحصائيات من **بداية السنة الحالية** (`YYYY-01-01`) وحتى **اليوم الحالي**.

2. **عدد الطلبات لكل حالة (`orders_by_status`)**:
   - يرجع عدد الطلبات لكل حالة من حالات الطلب (`pending`, `approve`, `reject`, `faild`, `canceled`, `returned`) خلال الفترة المحددة.

3. **إجمالي المبيعات الشهرية (`monthly_revenue`)**:
   - يحسب مجموع `final_price` لكل شهر (`YYYY-MM`) للطلبات التي **ليست** `canceled` أو `faild` أو `returned`، مرتبة تصاعدياً حسب الشهر.

4. **أعلى 5 منتجات مبيعاً (`top_products`)**:
   - يرجع أعلى 5 منتجات من حيث إجمالي الكمية المباعة (`total_sold`) خلال الفترة المحددة، مع استبعاد الطلبات الملغاة أو الفاشلة أو المرتجعة (`canceled`, `faild`, `returned`)، مرتبة من الأكثر مبيعاً إلى الأقل، مع ترجمة اسم المنتج حسب `lang`.

5. **العملاء الأكثر شراءً (`top_customers`)**:
   - يعرض أعلى العملاء شراءً (بحد أقصى 10 عملاء) مرتبين من الأعلى إنفاقاً (`total_spent`) ثم عدد الطلبات (`total_orders`) إلى الأقل، بشرط أن تكون حالة الطلب **ليست** `canceled` أو `faild` أو `returned`.
