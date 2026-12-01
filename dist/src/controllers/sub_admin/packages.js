"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getNextUpgradePackage = getNextUpgradePackage;
exports.createUpgradeOrder = createUpgradeOrder;
const crypto_1 = require("crypto");
const promises_1 = __importDefault(require("fs/promises"));
const drizzle_orm_1 = require("drizzle-orm");
const centralDb_1 = require("../../models/centralDb");
const packages_1 = require("../../models/central/packages");
const paymentMethods_1 = require("../../models/central/paymentMethods");
const userOrders_1 = require("../../models/central/userOrders");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const upload_1 = require("../../middlewares/upload");
async function cleanupUploadedFile(req) {
    if (req.file?.path) {
        await promises_1.default.unlink(req.file.path).catch(() => undefined);
    }
}
/**
 * Finds the immediate next package in ascending `sort` order
 * strictly greater than the tenant's current package `sort`.
 */
async function findNextPackageForTenant(currentPackageId) {
    if (currentPackageId) {
        const [currentPkg] = await centralDb_1.centralDb
            .select({ id: packages_1.packages.id, sort: packages_1.packages.sort })
            .from(packages_1.packages)
            .where((0, drizzle_orm_1.eq)(packages_1.packages.id, currentPackageId))
            .limit(1);
        if (currentPkg) {
            const [nextPkg] = await centralDb_1.centralDb
                .select()
                .from(packages_1.packages)
                .where((0, drizzle_orm_1.gt)(packages_1.packages.sort, currentPkg.sort))
                .orderBy((0, drizzle_orm_1.asc)(packages_1.packages.sort))
                .limit(1);
            return nextPkg || null;
        }
    }
    const [firstPkg] = await centralDb_1.centralDb
        .select()
        .from(packages_1.packages)
        .orderBy((0, drizzle_orm_1.asc)(packages_1.packages.sort))
        .limit(1);
    return firstPkg || null;
}
// 1. Get the next upgrade package (first package with sort > tenant's package sort)
async function getNextUpgradePackage(req, res) {
    const lang = (0, localization_1.extractLang)(req);
    const nextPkg = await findNextPackageForTenant(req.tenant?.package_id);
    const activePaymentMethods = await centralDb_1.centralDb
        .select({
        id: paymentMethods_1.paymentMethods.id,
        name: paymentMethods_1.paymentMethods.name,
        icon: paymentMethods_1.paymentMethods.icon,
        description: paymentMethods_1.paymentMethods.description,
    })
        .from(paymentMethods_1.paymentMethods)
        .where((0, drizzle_orm_1.eq)(paymentMethods_1.paymentMethods.status, true));
    const formattedPackage = nextPkg
        ? {
            id: nextPkg.id,
            name: (0, localization_1.getLocalizedText)(nextPkg.name, lang),
            names: (0, localization_1.parseJsonIfNeeded)(nextPkg.name),
            price: nextPkg.price,
            orders_from: nextPkg.orders_from,
            orders_to: nextPkg.orders_to,
            sort: nextPkg.sort,
        }
        : null;
    return (0, response_1.SuccessResponse)(res, {
        package: formattedPackage,
        payment_methods: activePaymentMethods,
    }, 200);
}
// 2. Create a central user_orders record for upgrading to the next package
async function createUpgradeOrder(req, res) {
    try {
        if (!req.tenant?.id) {
            throw new Errors_1.NotFound("Tenant user not found");
        }
        const nextPkg = await findNextPackageForTenant(req.tenant.package_id);
        if (!nextPkg) {
            throw new Errors_1.NotFound("No higher package found to upgrade to");
        }
        const { payment_method_id, payment_method, receipt } = req.body;
        const normalizedPaymentMethodId = typeof payment_method_id === "string" && payment_method_id.trim()
            ? payment_method_id.trim()
            : null;
        let resolvedStatus;
        let resolvedPaymentMethod;
        let resolvedReceipt = null;
        if (normalizedPaymentMethodId) {
            const [pm] = await centralDb_1.centralDb
                .select({ id: paymentMethods_1.paymentMethods.id })
                .from(paymentMethods_1.paymentMethods)
                .where((0, drizzle_orm_1.eq)(paymentMethods_1.paymentMethods.id, normalizedPaymentMethodId))
                .limit(1);
            if (!pm) {
                throw new Errors_1.NotFound("Payment method not found");
            }
            if (!req.file) {
                throw new Errors_1.BadRequest("receipt file is required when payment_method_id is provided");
            }
            resolvedStatus = "pending";
            resolvedPaymentMethod = "manuel";
            resolvedReceipt =
                typeof receipt === "string" && receipt.trim()
                    ? receipt.trim()
                    : (0, upload_1.getFileUrl)(req, req.file);
        }
        else {
            const trimmedPaymentMethod = typeof payment_method === "string" ? payment_method.trim() : "";
            if (!trimmedPaymentMethod) {
                throw new Errors_1.BadRequest("payment_method is required when payment_method_id is null");
            }
            resolvedStatus = "faild";
            resolvedPaymentMethod = trimmedPaymentMethod;
            resolvedReceipt =
                typeof receipt === "string" && receipt.trim()
                    ? receipt.trim()
                    : req.file
                        ? (0, upload_1.getFileUrl)(req, req.file)
                        : null;
        }
        const orderId = (0, crypto_1.randomUUID)();
        await centralDb_1.centralDb.insert(userOrders_1.userOrders).values({
            id: orderId,
            package_id: nextPkg.id,
            price: String(nextPkg.price),
            user_id: req.tenant.id,
            payment_method_id: normalizedPaymentMethodId,
            payment_method: resolvedPaymentMethod,
            status: resolvedStatus,
            receipt: resolvedReceipt,
        });
        return (0, response_1.SuccessResponse)(res, {
            message: resolvedStatus === "pending"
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
        }, 201);
    }
    catch (error) {
        await cleanupUploadedFile(req);
        throw error;
    }
}
