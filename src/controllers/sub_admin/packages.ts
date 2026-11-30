import { Request, Response } from "express";
import { randomUUID } from "crypto";
import fs from "fs/promises";
import { asc, eq, gt } from "drizzle-orm";
import { centralDb } from "../../models/centralDb";
import { packages } from "../../models/central/packages";
import { paymentMethods as centralPaymentMethods } from "../../models/central/paymentMethods";
import { userOrders } from "../../models/central/userOrders";
import { BadRequest, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { getFileUrl } from "../../middlewares/upload";

async function cleanupUploadedFile(req: Request) {
  if (req.file?.path) {
    await fs.unlink(req.file.path).catch(() => undefined);
  }
}

/**
 * Finds the immediate next package in ascending `sort` order
 * strictly greater than the tenant's current package `sort`.
 */
async function findNextPackageForTenant(currentPackageId: string | null | undefined) {
  if (currentPackageId) {
    const [currentPkg] = await centralDb
      .select({ id: packages.id, sort: packages.sort })
      .from(packages)
      .where(eq(packages.id, currentPackageId))
      .limit(1);

    if (currentPkg) {
      const [nextPkg] = await centralDb
        .select()
        .from(packages)
        .where(gt(packages.sort, currentPkg.sort))
        .orderBy(asc(packages.sort))
        .limit(1);

      return nextPkg || null;
    }
  }

  const [firstPkg] = await centralDb
    .select()
    .from(packages)
    .orderBy(asc(packages.sort))
    .limit(1);

  return firstPkg || null;
}

// 1. Get the next upgrade package (first package with sort > tenant's package sort)
export async function getNextUpgradePackage(req: Request, res: Response) {
  const lang = extractLang(req);
  const nextPkg = await findNextPackageForTenant(req.tenant?.package_id);

  const activePaymentMethods = await centralDb
    .select({
      id: centralPaymentMethods.id,
      name: centralPaymentMethods.name,
      icon: centralPaymentMethods.icon,
      description: centralPaymentMethods.description,
    })
    .from(centralPaymentMethods)
    .where(eq(centralPaymentMethods.status, true));

  const formattedPackage = nextPkg
    ? {
        id: nextPkg.id,
        name: getLocalizedText(nextPkg.name, lang),
        names: parseJsonIfNeeded(nextPkg.name),
        price: nextPkg.price,
        orders_from: nextPkg.orders_from,
        orders_to: nextPkg.orders_to,
        sort: nextPkg.sort,
      }
    : null;

  return SuccessResponse(
    res,
    {
      package: formattedPackage,
      payment_methods: activePaymentMethods,
    },
    200
  );
}

// 2. Create a central user_orders record for upgrading to the next package
export async function createUpgradeOrder(req: Request, res: Response) {
  try {
    if (!req.tenant?.id) {
      throw new NotFound("Tenant user not found");
    }

    const nextPkg = await findNextPackageForTenant(req.tenant.package_id);
    if (!nextPkg) {
      throw new NotFound("No higher package found to upgrade to");
    }

    const { payment_method_id, payment_method, receipt } = req.body as {
      payment_method_id?: string | null;
      payment_method?: string | null;
      receipt?: string | null;
    };

    const normalizedPaymentMethodId =
      typeof payment_method_id === "string" && payment_method_id.trim()
        ? payment_method_id.trim()
        : null;

    let resolvedStatus: "pending" | "faild";
    let resolvedPaymentMethod: string;
    let resolvedReceipt: string | null = null;

    if (normalizedPaymentMethodId) {
      const [pm] = await centralDb
        .select({ id: centralPaymentMethods.id })
        .from(centralPaymentMethods)
        .where(eq(centralPaymentMethods.id, normalizedPaymentMethodId))
        .limit(1);

      if (!pm) {
        throw new NotFound("Payment method not found");
      }

      if (!req.file) {
        throw new BadRequest("receipt file is required when payment_method_id is provided");
      }

      resolvedStatus = "pending";
      resolvedPaymentMethod = "manuel";
      resolvedReceipt =
        typeof receipt === "string" && receipt.trim()
          ? receipt.trim()
          : getFileUrl(req, req.file);
    } else {
      const trimmedPaymentMethod =
        typeof payment_method === "string" ? payment_method.trim() : "";

      if (!trimmedPaymentMethod) {
        throw new BadRequest("payment_method is required when payment_method_id is null");
      }

      resolvedStatus = "faild";
      resolvedPaymentMethod = trimmedPaymentMethod;
      resolvedReceipt =
        typeof receipt === "string" && receipt.trim()
          ? receipt.trim()
          : req.file
            ? getFileUrl(req, req.file)
            : null;
    }

    const orderId = randomUUID();

    await centralDb.insert(userOrders).values({
      id: orderId,
      package_id: nextPkg.id,
      price: String(nextPkg.price),
      user_id: req.tenant.id,
      payment_method_id: normalizedPaymentMethodId,
      payment_method: resolvedPaymentMethod,
      status: resolvedStatus,
      receipt: resolvedReceipt,
    });

    return SuccessResponse(
      res,
      {
        message:
          resolvedStatus === "pending"
            ? "Package upgrade order created successfully"
            : "Package upgrade order recorded with failed status",
        user_order: {
          id: orderId,
          package_id: nextPkg.id,
          price: nextPkg.price,
          user_id: req.tenant.id,
          payment_method_id: normalizedPaymentMethodId,
          payment_method: resolvedPaymentMethod,
          status: resolvedStatus,
          receipt: resolvedReceipt,
        },
      },
      201
    );
  } catch (error) {
    await cleanupUploadedFile(req);
    throw error;
  }
}
