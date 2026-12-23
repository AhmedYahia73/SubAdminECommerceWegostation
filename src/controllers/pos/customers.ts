import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { desc, eq, like, or, sql } from "drizzle-orm";
import { cities, customerGroups, customers, orders } from "../../models/schema";
import { BadRequest, ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getLocalizedText } from "../../utils/localization";
import { getListPagination, toNum } from "../../services/pos/helpers";

export async function selectPosCustomerGroups(req: Request, res: Response) {
  const rows = await req.db
    .select({ id: customerGroups.id, name: customerGroups.name })
    .from(customerGroups)
    .where(eq(customerGroups.status, "active"))
    .orderBy(customerGroups.name);
  return SuccessResponse(res, rows, 200);
}

export async function getPosCustomerLists(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const citiesRaw = await db
    .select({ id: cities.id, name: cities.name })
    .from(cities)
    .where(eq(cities.status, true));
  return SuccessResponse(
    res,
    {
      cities: citiesRaw.map((c) => ({ id: c.id, name: getLocalizedText(c.name, lang) })),
    },
    200
  );
}

export async function createPosCustomer(req: Request, res: Response) {
  const db = req.db;
  const { name, phone, whats_app, email, address, city_id, groupId, note } = req.body;

  const [phoneTaken] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.phone, phone.trim()))
    .limit(1);
  if (phoneTaken) throw new ConflictError("Phone already exists");

  if (email) {
    const [emailTaken] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.email, email.trim()))
      .limit(1);
    if (emailTaken) throw new ConflictError("Email already exists");
  }

  if (city_id) {
    const [cityExists] = await db
      .select({ id: cities.id })
      .from(cities)
      .where(eq(cities.id, city_id))
      .limit(1);
    if (!cityExists) throw new NotFound("City not found");
  }

  if (groupId) {
    const [groupExists] = await db
      .select({ id: customerGroups.id })
      .from(customerGroups)
      .where(eq(customerGroups.id, groupId))
      .limit(1);
    if (!groupExists) throw new BadRequest("Customer group not found");
  }

  const id = randomUUID();
  await db.insert(customers).values({
    id,
    name: name.trim(),
    phone: phone.trim(),
    whats_app: typeof whats_app === "string" && whats_app.trim() ? whats_app.trim() : null,
    email: email ? email.trim() : null,
    address: address ?? null,
    city_id: city_id ?? null,
    group_id: groupId ?? null,
    note: note ?? null,
    allow_due: false,
    allow_installment: false,
    password: null,
  });

  const [created] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);

  return SuccessResponse(
    res,
    {
      id: created.id,
      name: created.name,
      phone: created.phone,
      whats_app: created.whats_app ?? null,
      email: created.email ?? null,
      address: created.address ?? null,
      city_id: created.city_id ?? null,
      groupId: created.group_id ?? null,
      note: created.note ?? null,
      allowDue: Boolean(created.allow_due),
      allowInstallment: Boolean(created.allow_installment),
    },
    201
  );
}

export async function listPosCustomers(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset, search } = getListPagination(req);
  const whereClause = search
    ? or(
        like(customers.name, `%${search}%`),
        like(customers.phone, `%${search}%`),
        like(customers.whats_app, `%${search}%`)
      )
    : undefined;

  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(customers)
    .where(whereClause);
  const total = Number(countRow?.total || 0);

  const rows = await db
    .select()
    .from(customers)
    .where(whereClause)
    .orderBy(desc(customers.createdAt))
    .limit(limit)
    .offset(offset);

  return SuccessResponse(
    res,
    {
      items: rows.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        whats_app: c.whats_app ?? null,
        email: c.email ?? null,
        address: c.address ?? null,
        city_id: c.city_id ?? null,
        groupId: c.group_id ?? null,
        allowDue: Boolean(c.allow_due),
        allowInstallment: Boolean(c.allow_installment),
        order_num: c.order_num,
        order_sum: c.order_sum,
      })),
      page,
      limit,
      total,
    },
    200
  );
}

export async function getPosCustomerOrders(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const { page, limit, offset } = getListPagination(req);

  const [cust] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.id, id))
    .limit(1);
  if (!cust) throw new NotFound("Customer not found");

  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(orders)
    .where(eq(orders.customer_id, id));
  const total = Number(countRow?.total || 0);

  const rows = await db
    .select()
    .from(orders)
    .where(eq(orders.customer_id, id))
    .orderBy(desc(orders.createdAt))
    .limit(limit)
    .offset(offset);

  return SuccessResponse(
    res,
    {
      orders: rows.map((row) => ({
        id: row.id,
        order_number: row.order_number,
        type: row.type,
        price: toNum(row.price, 0),
        discount: toNum(row.discount, 0),
        tax: toNum(row.tax, 0),
        final_price: toNum(row.final_price, 0),
        interestAmount: toNum(row.interest_amount, 0),
        paidAmount: toNum(row.paid_amount, 0),
        dueAmount: toNum(row.due_amount, 0),
        paymentStatus: row.payment_status,
        payment_method: row.payment_method,
        status: row.status,
        branchId: row.branch_id ?? null,
        branchName: row.branch_name ?? null,
        pointOfSaleId: row.point_of_sale_id ?? null,
        pointOfSaleName: row.point_of_sale_name ?? null,
        cashierName: row.cashier_name ?? null,
        createdAt: row.createdAt,
      })),
      page,
      limit,
      total,
    },
    200
  );
}
