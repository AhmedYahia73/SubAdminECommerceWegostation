import { Request, Response } from "express";
import { cities, customerGroups, customers } from "../../models/schema";
import { eq, and, ne, inArray, sql } from "drizzle-orm";
import bcrypt from "bcrypt";
import { BadRequest, ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { uploadImage, updateImage, deleteImage } from "../../services/imageService";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import { buildTextSearchCondition, extractSearchTerm } from "../../utils/search";
import { extractLang, getLocalizedText } from "../../utils/localization";

export async function getCustomerLists(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const [citiesRaw, groupsRaw] = await Promise.all([
    db.select({ id: cities.id, name: cities.name }).from(cities).where(eq(cities.status, true)),
    db.select({ id: customerGroups.id, name: customerGroups.name }).from(customerGroups).where(eq(customerGroups.status, "active")),
  ]);
  const citiesList = citiesRaw.map((c) => ({
    id: c.id,
    name: getLocalizedText(c.name, lang),
  }));
  return SuccessResponse(res, { cities: citiesList, customer_groups: groupsRaw }, 200);
}

export async function getAllCustomers(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { page, limit, offset } = getPaginationParams(req);
  const search = extractSearchTerm(req);
  const whereCondition = buildTextSearchCondition(
    [customers.name, customers.phone, customers.whats_app, customers.email],
    search
  );

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(customers)
    .where(whereCondition);
  const total = Number(countResult?.total || 0);

  const rawList = await db
    .select({
      id: customers.id,
      name: customers.name,
      phone: customers.phone,
      whats_app: customers.whats_app,
      email: customers.email,
      address: customers.address,
      city_id: customers.city_id,
      city_name_raw: cities.name,
      note: customers.note,
      groupId: customers.group_id,
      order_num: customers.order_num,
      order_sum: customers.order_sum,
      allowDue: customers.allow_due,
      allowInstallment: customers.allow_installment,
      image: customers.image,
      createdAt: customers.createdAt,
      updatedAt: customers.updatedAt,
    })
    .from(customers)
    .leftJoin(cities, eq(customers.city_id, cities.id))
    .where(whereCondition)
    .limit(limit)
    .offset(offset);

  const list = rawList.map(({ city_name_raw, ...item }) => ({
    ...item,
    city: item.city_id
      ? { id: item.city_id, name: city_name_raw ? getLocalizedText(city_name_raw, lang) : null }
      : null,
  }));

  return SuccessResponse(
    res,
    {
      customers: list,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

export async function getCustomersSelection(req: Request, res: Response) {
  const db = req.db;
  const list = await db
    .select({
      id: customers.id,
      name: customers.name,
    })
    .from(customers);

  return SuccessResponse(res, { customers: list }, 200);
}

export async function getCustomerById(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { id } = req.params;

  const row = await db
    .select({
      id: customers.id,
      name: customers.name,
      phone: customers.phone,
      whats_app: customers.whats_app,
      email: customers.email,
      address: customers.address,
      city_id: customers.city_id,
      city_name_raw: cities.name,
      note: customers.note,
      groupId: customers.group_id,
      order_num: customers.order_num,
      order_sum: customers.order_sum,
      allowDue: customers.allow_due,
      allowInstallment: customers.allow_installment,
      image: customers.image,
      createdAt: customers.createdAt,
      updatedAt: customers.updatedAt,
    })
    .from(customers)
    .leftJoin(cities, eq(customers.city_id, cities.id))
    .where(eq(customers.id, id))
    .limit(1);

  if (!row[0]) throw new NotFound("Customer not found");

  const { city_name_raw, ...customerData } = row[0];
  return SuccessResponse(
    res,
    {
      customer: {
        ...customerData,
        city: customerData.city_id
          ? { id: customerData.city_id, name: city_name_raw ? getLocalizedText(city_name_raw, lang) : null }
          : null,
      },
    },
    200
  );
}

export async function createCustomer(req: Request, res: Response) {
  const db = req.db;
  const {
    name,
    phone,
    whats_app,
    email,
    address,
    city_id,
    note,
    groupId,
    allowDue,
    allowInstallment,
    image,
    password,
  } = req.body;
  const order_num = req.body.order_num !== undefined ? Number(req.body.order_num) : undefined;
  const order_sum = req.body.order_sum !== undefined ? Number(req.body.order_sum) : undefined;

  if (email) {
    const existingEmail = await db.select({ id: customers.id }).from(customers).where(eq(customers.email, email)).limit(1);
    if (existingEmail[0]) throw new ConflictError("Email already exists");
  }

  const existingPhone = await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, phone)).limit(1);
  if (existingPhone[0]) throw new ConflictError("Phone already exists");

  if (city_id) {
    const [cityExists] = await db.select({ id: cities.id }).from(cities).where(eq(cities.id, city_id)).limit(1);
    if (!cityExists) throw new NotFound("City not found");
  }

  if (groupId) {
    const [g] = await db.select({ id: customerGroups.id }).from(customerGroups).where(eq(customerGroups.id, groupId)).limit(1);
    if (!g) throw new BadRequest("Customer group not found");
  }

  let imageUrl: string | null = null;
  if (image) {
    imageUrl = await uploadImage(req, image, "uploads");
  }

  const hashedPassword = password ? await bcrypt.hash(password, 10) : null;

  await db.insert(customers).values({
    name,
    phone,
    whats_app: typeof whats_app === "string" && whats_app.trim() ? whats_app.trim() : null,
    email: email ?? null,
    address: address ?? null,
    city_id: city_id ?? null,
    note: note ?? null,
    group_id: groupId ?? null,
    order_num: order_num ?? 0,
    order_sum: order_sum ?? 0,
    allow_due: Boolean(allowDue ?? false),
    allow_installment: Boolean(allowInstallment ?? false),
    image: imageUrl,
    password: hashedPassword,
  });

  return SuccessResponse(res, { message: "Customer created successfully" }, 201);
}

export async function updateCustomer(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const {
    name,
    phone,
    whats_app,
    email,
    address,
    city_id,
    note,
    groupId,
    allowDue,
    allowInstallment,
    image,
    password,
  } = req.body;
  const order_num = req.body.order_num !== undefined ? Number(req.body.order_num) : undefined;
  const order_sum = req.body.order_sum !== undefined ? Number(req.body.order_sum) : undefined;

  const existing = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  if (!existing[0]) throw new NotFound("Customer not found");

  if (email && email !== existing[0].email) {
    const emailTaken = await db.select({ id: customers.id }).from(customers).where(and(eq(customers.email, email), ne(customers.id, id))).limit(1);
    if (emailTaken[0]) throw new ConflictError("Email already exists");
  }

  if (phone && phone !== existing[0].phone) {
    const phoneTaken = await db.select({ id: customers.id }).from(customers).where(and(eq(customers.phone, phone), ne(customers.id, id))).limit(1);
    if (phoneTaken[0]) throw new ConflictError("Phone already exists");
  }

  if (city_id !== undefined && city_id !== null) {
    const [cityExists] = await db.select({ id: cities.id }).from(cities).where(eq(cities.id, city_id)).limit(1);
    if (!cityExists) throw new NotFound("City not found");
  }

  if (groupId) {
    const [g] = await db.select({ id: customerGroups.id }).from(customerGroups).where(eq(customerGroups.id, groupId)).limit(1);
    if (!g) throw new BadRequest("Customer group not found");
  }

  const updateData: Partial<typeof customers.$inferInsert> = {};
  if (name !== undefined) updateData.name = name;
  if (phone !== undefined) updateData.phone = phone;
  if (whats_app !== undefined) {
    updateData.whats_app = typeof whats_app === "string" && whats_app.trim() ? whats_app.trim() : null;
  }
  if (email !== undefined) updateData.email = email;
  if (address !== undefined) updateData.address = address;
  if (city_id !== undefined) updateData.city_id = city_id;
  if (note !== undefined) updateData.note = note;
  if (groupId !== undefined) updateData.group_id = groupId;
  if (order_num !== undefined) updateData.order_num = order_num;
  if (order_sum !== undefined) updateData.order_sum = order_sum;
  if (allowDue !== undefined) updateData.allow_due = Boolean(allowDue);
  if (allowInstallment !== undefined) updateData.allow_installment = Boolean(allowInstallment);
  if (password !== undefined) {
    updateData.password = password ? await bcrypt.hash(password, 10) : null;
  }

  if (image !== undefined && image !== existing[0].image) {
    if (image) {
      updateData.image = await updateImage(req, image, "uploads", existing[0].image);
    } else {
      await deleteImage(existing[0].image);
      updateData.image = null;
    }
  }

  if (Object.keys(updateData).length > 0) {
    await db.update(customers).set(updateData).where(eq(customers.id, id));
  }

  return SuccessResponse(res, { message: "Customer updated successfully" }, 200);
}

export async function deleteCustomer(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  const existing = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  if (!existing[0]) throw new NotFound("Customer not found");

  if (existing[0].image) {
    await deleteImage(existing[0].image);
  }

  await db.delete(customers).where(eq(customers.id, id));
  return SuccessResponse(res, { message: "Customer deleted successfully" }, 200);
}

export async function bulkDeleteCustomers(req: Request, res: Response) {
  const db = req.db;
  const { ids } = req.body as { ids: string[] };

  const existing = await db.select().from(customers).where(inArray(customers.id, ids));
  if (existing.length === 0) {
    return SuccessResponse(res, { message: "No matching customers found", deletedCount: 0 }, 200);
  }

  for (const item of existing) {
    if (item.image) {
      await deleteImage(item.image);
    }
  }

  await db.delete(customers).where(inArray(customers.id, ids));
  return SuccessResponse(
    res,
    {
      message: `${existing.length} customer(s) deleted successfully`,
      deletedCount: existing.length,
    },
    200
  );
}
