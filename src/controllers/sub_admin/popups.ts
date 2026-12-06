import { Request, Response } from "express";
import { popups, products, categories, discounts } from "../../models/schema";
import { eq, inArray, sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { NotFound, BadRequest } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { uploadImage, deleteImage } from "../../services/imageService";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";

type PopupType = "link" | "product" | "category" | "discount" | "without";

function formatImageUrl(req: Request, img: string): string {
  if (!img) return "";
  if (img.startsWith("http://") || img.startsWith("https://")) return img;
  const cleanPath = img.startsWith("/") ? img.slice(1) : img;
  return `${req.protocol}://${req.get("host")}/${cleanPath}`;
}

function parseImages(raw: any, req: Request): string[] {
  let list: string[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
      else if (typeof parsed === "string") list = [parsed];
    } catch {
      list = [raw];
    }
  }
  return list.map((img) => formatImageUrl(req, img));
}

async function validatePopupTarget(
  db: Request["db"],
  target: {
    type: PopupType;
    link: string | null;
    product_id: string | null;
    category_id: string | null;
    discount_id: string | null;
  }
) {
  if (target.type === "product" && !target.product_id) {
    throw new BadRequest("product_id is required when type is product");
  }
  if (target.type === "category" && !target.category_id) {
    throw new BadRequest("category_id is required when type is category");
  }
  if (target.type === "discount" && !target.discount_id) {
    throw new BadRequest("discount_id is required when type is discount");
  }
  if (target.type === "link" && !target.link?.trim()) {
    throw new BadRequest("link is required when type is link");
  }

  if (target.product_id) {
    const [prod] = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, target.product_id))
      .limit(1);
    if (!prod) throw new NotFound("Product not found");
  }

  if (target.category_id) {
    const [cat] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, target.category_id))
      .limit(1);
    if (!cat) throw new NotFound("Category not found");
  }

  if (target.discount_id) {
    const [disc] = await db
      .select({ id: discounts.id })
      .from(discounts)
      .where(eq(discounts.id, target.discount_id))
      .limit(1);
    if (!disc) throw new NotFound("Discount not found");
  }
}

function buildPopupSelect() {
  return {
    id: popups.id,
    name: popups.name,
    image: popups.image,
    type: popups.type,
    link: popups.link,
    product_id: popups.product_id,
    category_id: popups.category_id,
    discount_id: popups.discount_id,
    description: popups.description,
    start_date: popups.start_date,
    end_date: popups.end_date,
    status: popups.status,
    createdAt: popups.createdAt,
    updatedAt: popups.updatedAt,
    product_name: products.name,
    category_name: categories.name,
    discount_name: discounts.name,
  };
}

function formatPopupRow(item: any, req: Request, lang?: string) {
  return {
    id: item.id,
    name: getLocalizedText(item.name, lang),
    names: parseJsonIfNeeded(item.name),
    image: parseImages(item.image, req),
    type: item.type,
    link: item.link,
    product_id: item.product_id ?? null,
    category_id: item.category_id ?? null,
    discount_id: item.discount_id ?? null,
    product: item.product_id
      ? { id: item.product_id, name: item.product_name ? getLocalizedText(item.product_name, lang) : "" }
      : null,
    category: item.category_id
      ? { id: item.category_id, name: item.category_name ? getLocalizedText(item.category_name, lang) : "" }
      : null,
    discount: item.discount_id
      ? { id: item.discount_id, name: item.discount_name ? getLocalizedText(item.discount_name, lang) : "" }
      : null,
    description: item.description ? getLocalizedText(item.description, lang) : null,
    descriptions:
      item.description !== null && item.description !== undefined
        ? parseJsonIfNeeded(item.description)
        : null,
    start_date: item.start_date ?? null,
    end_date: item.end_date ?? null,
    status: item.status,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

// 1. Get All Popups (Paginated, images as links, multilingual names, left joins)
export async function getAllPopups(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;
  const { page, limit, offset } = getPaginationParams(req);

  const [countResult] = await db.select({ total: sql<number>`count(*)` }).from(popups);
  const total = Number(countResult?.total || 0);

  const list = await db
    .select(buildPopupSelect())
    .from(popups)
    .leftJoin(products, eq(popups.product_id, products.id))
    .leftJoin(categories, eq(popups.category_id, categories.id))
    .leftJoin(discounts, eq(popups.discount_id, discounts.id))
    .limit(limit)
    .offset(offset);

  const formatted = list.map((item) => formatPopupRow(item, req, lang));

  return SuccessResponse(
    res,
    {
      popups: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 2. Relational Lists Endpoint for Creating / Editing Popups (products, categories, discounts)
export async function getPopupLists(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;

  const [productsRaw, categoriesRaw, discountsRaw] = await Promise.all([
    db.select({ id: products.id, name: products.name }).from(products),
    db.select({ id: categories.id, name: categories.name }).from(categories),
    db.select({ id: discounts.id, name: discounts.name }).from(discounts).where(eq(discounts.status, true)),
  ]);

  return SuccessResponse(
    res,
    {
      products: productsRaw.map((p) => ({ id: p.id, name: getLocalizedText(p.name, lang) })),
      categories: categoriesRaw.map((c) => ({ id: c.id, name: getLocalizedText(c.name, lang) })),
      discounts: discountsRaw.map((d) => ({ id: d.id, name: getLocalizedText(d.name, lang) })),
    },
    200
  );
}

// 3. Get Popups Selection for Dropdowns (id, name)
export async function getPopupsSelection(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;

  const list = await db
    .select({
      id: popups.id,
      name: popups.name,
    })
    .from(popups);

  const formatted = list.map((item) => ({
    id: item.id,
    name: getLocalizedText(item.name, lang),
  }));

  return SuccessResponse(res, { popups: formatted }, 200);
}

// 4. Get Popup By ID
export async function getPopupById(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const lang = req.query.lang as string | undefined;

  const row = await db
    .select(buildPopupSelect())
    .from(popups)
    .leftJoin(products, eq(popups.product_id, products.id))
    .leftJoin(categories, eq(popups.category_id, categories.id))
    .leftJoin(discounts, eq(popups.discount_id, discounts.id))
    .where(eq(popups.id, id))
    .limit(1);

  if (!row[0]) throw new NotFound("Popup not found");

  return SuccessResponse(res, { popup: formatPopupRow(row[0], req, lang) }, 200);
}

// 5. Create Popup
export async function createPopup(req: Request, res: Response) {
  const db = req.db;
  const {
    name,
    image,
    type = "link",
    link,
    product_id,
    category_id,
    discount_id,
    description,
    start_date,
    end_date,
    status,
  } = req.body;

  const popupType = type as PopupType;
  await validatePopupTarget(db, {
    type: popupType,
    link: link ?? null,
    product_id: product_id ?? null,
    category_id: category_id ?? null,
    discount_id: discount_id ?? null,
  });

  // Upload images into uploads/ and collect URLs
  const imageUrls: string[] = await Promise.all(
    (image as string[]).map(async (img: string) => {
      if (img.startsWith("http://") || img.startsWith("https://")) return img;
      return await uploadImage(req, img, "uploads");
    })
  );

  const popupId = randomUUID();

  await db.insert(popups).values({
    id: popupId,
    name,
    image: imageUrls,
    type: popupType,
    link: link ?? null,
    product_id: product_id ?? null,
    category_id: category_id ?? null,
    discount_id: discount_id ?? null,
    description: description ?? null,
    start_date: start_date ?? null,
    end_date: end_date ?? null,
    status: status !== undefined ? Boolean(status) : true,
  });

  const created = await db
    .select(buildPopupSelect())
    .from(popups)
    .leftJoin(products, eq(popups.product_id, products.id))
    .leftJoin(categories, eq(popups.category_id, categories.id))
    .leftJoin(discounts, eq(popups.discount_id, discounts.id))
    .where(eq(popups.id, popupId))
    .limit(1);

  return SuccessResponse(
    res,
    {
      message: "Popup created successfully",
      popup: formatPopupRow(created[0], req),
    },
    201
  );
}

// 6. Update Popup
export async function updatePopup(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const {
    name,
    image,
    type,
    link,
    product_id,
    category_id,
    discount_id,
    description,
    start_date,
    end_date,
    status,
  } = req.body;

  const existing = await db.select().from(popups).where(eq(popups.id, id)).limit(1);
  if (!existing[0]) throw new NotFound("Popup not found");

  const nextStartDate = start_date !== undefined ? start_date : existing[0].start_date;
  const nextEndDate = end_date !== undefined ? end_date : existing[0].end_date;
  if (nextStartDate && nextEndDate && nextEndDate < nextStartDate) {
    throw new BadRequest("end_date must be greater than or equal to start_date");
  }

  const nextType = (type !== undefined ? type : existing[0].type) as PopupType;
  const nextLink = link !== undefined ? link : existing[0].link;
  const nextProductId = product_id !== undefined ? product_id : existing[0].product_id;
  const nextCategoryId = category_id !== undefined ? category_id : existing[0].category_id;
  const nextDiscountId = discount_id !== undefined ? discount_id : existing[0].discount_id;

  await validatePopupTarget(db, {
    type: nextType,
    link: nextLink ?? null,
    product_id: nextProductId ?? null,
    category_id: nextCategoryId ?? null,
    discount_id: nextDiscountId ?? null,
  });

  const updateData: Partial<typeof popups.$inferInsert> = {};

  if (name !== undefined) updateData.name = name;
  if (type !== undefined) updateData.type = nextType;
  if (link !== undefined) updateData.link = link;
  if (product_id !== undefined) updateData.product_id = product_id;
  if (category_id !== undefined) updateData.category_id = category_id;
  if (discount_id !== undefined) updateData.discount_id = discount_id;
  if (description !== undefined) updateData.description = description;
  if (start_date !== undefined) updateData.start_date = start_date;
  if (end_date !== undefined) updateData.end_date = end_date;
  if (status !== undefined) updateData.status = Boolean(status);

  // Sync images array if provided
  if (image !== undefined) {
    const parsedOld = parseJsonIfNeeded(existing[0].image);
    const oldImages: string[] = Array.isArray(parsedOld) ? (parsedOld as string[]) : [];
    const newImageList = Array.isArray(image) ? (image as string[]) : [];

    // Delete photos removed from old image list
    for (const oldUrl of oldImages) {
      if (!newImageList.includes(oldUrl)) {
        await deleteImage(oldUrl);
      }
    }

    // Upload any new photos in new image list
    const resolvedUrls = await Promise.all(
      newImageList.map(async (img: string) => {
        if (img.startsWith("http://") || img.startsWith("https://")) return img;
        return await uploadImage(req, img, "uploads");
      })
    );

    updateData.image = resolvedUrls;
  }

  if (Object.keys(updateData).length > 0) {
    await db.update(popups).set(updateData).where(eq(popups.id, id));
  }

  const updated = await db
    .select(buildPopupSelect())
    .from(popups)
    .leftJoin(products, eq(popups.product_id, products.id))
    .leftJoin(categories, eq(popups.category_id, categories.id))
    .leftJoin(discounts, eq(popups.discount_id, discounts.id))
    .where(eq(popups.id, id))
    .limit(1);

  return SuccessResponse(
    res,
    {
      message: "Popup updated successfully",
      popup: formatPopupRow(updated[0], req),
    },
    200
  );
}

// 6. Delete Popup (clean up all photos from uploads first)
export async function deletePopup(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  const existing = await db.select().from(popups).where(eq(popups.id, id)).limit(1);
  if (!existing[0]) throw new NotFound("Popup not found");

  // Delete all photos from disk first
  const parsedImages = parseJsonIfNeeded(existing[0].image);
  const images: string[] = Array.isArray(parsedImages) ? (parsedImages as string[]) : [];
  for (const imgUrl of images) {
    await deleteImage(imgUrl);
  }

  await db.delete(popups).where(eq(popups.id, id));

  return SuccessResponse(res, { message: "Popup deleted successfully" }, 200);
}

// 7. Bulk Delete Popups (clean up all photos across all matching popups first)
export async function bulkDeletePopups(req: Request, res: Response) {
  const db = req.db;
  const { ids } = req.body as { ids: string[] };

  const existing = await db.select().from(popups).where(inArray(popups.id, ids));
  if (existing.length === 0) {
    return SuccessResponse(res, { message: "No matching popups found", deletedCount: 0 }, 200);
  }

  // Delete all photos from disk first across all matching popups
  for (const item of existing) {
    const parsedImages = parseJsonIfNeeded(item.image);
    const images: string[] = Array.isArray(parsedImages) ? (parsedImages as string[]) : [];
    for (const imgUrl of images) {
      await deleteImage(imgUrl);
    }
  }

  const popupIds = existing.map((p) => p.id);
  await db.delete(popups).where(inArray(popups.id, popupIds));

  return SuccessResponse(
    res,
    {
      message: `${existing.length} popup(s) deleted successfully`,
      deletedCount: existing.length,
    },
    200
  );
}
