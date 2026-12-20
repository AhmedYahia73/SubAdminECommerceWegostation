"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.POS_SUB_ADMIN_PERMISSIONS = exports.SUB_ADMIN_PERMISSIONS = void 0;
exports.parseActions = parseActions;
/**
 * Parses a permission's `actions` column (JSON array or string) into a normalized string array.
 */
function parseActions(actions) {
    if (Array.isArray(actions))
        return actions.map(String);
    if (typeof actions === "string") {
        try {
            const parsed = JSON.parse(actions);
            if (Array.isArray(parsed))
                return parsed.map(String);
        }
        catch {
            return actions.trim() ? [actions.trim()] : [];
        }
    }
    return [];
}
/**
 * Canonical list of all `sub_admin` permission modules and their supported actions.
 * Every module includes `"all"` as a fixed wildcard action.
 */
exports.SUB_ADMIN_PERMISSIONS = [
    { permission: "dashboard", actions: ["view", "all"] },
    { permission: "orders", actions: ["view", "edit", "all"] },
    { permission: "refunds", actions: ["view", "edit", "all"] },
    { permission: "products", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "bundles", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "categories", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "brands", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "attributes", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "discounts", actions: ["view", "add", "edit", "delete", "apply", "all"] },
    { permission: "flash_discounts", actions: ["view", "add", "edit", "delete", "apply", "all"] },
    { permission: "taxes", actions: ["view", "add", "edit", "delete", "apply", "all"] },
    { permission: "custom_labels", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "warranties", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "measurement_points", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "size_charts", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "customers", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "addresses", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "cities", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "zones", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "staff", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "admins", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "roles", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "languages", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "payment_methods", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "gedia", actions: ["view", "edit", "all"] },
    { permission: "paymob", actions: ["view", "edit", "all"] },
    { permission: "kashier", actions: ["view", "edit", "all"] },
    { permission: "fawry", actions: ["view", "edit", "all"] },
    { permission: "boosta", actions: ["view", "edit", "all"] },
    { permission: "cash", actions: ["view", "edit", "all"] },
    { permission: "popups", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "themes", actions: ["view", "edit", "all"] },
    { permission: "sections", actions: ["view", "edit", "delete", "all"] },
    { permission: "settings", actions: ["view", "edit", "all"] },
    { permission: "privacy_policy", actions: ["view", "edit", "all"] },
    { permission: "terms_conditions", actions: ["view", "edit", "all"] },
    { permission: "custom_domains", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "notifications", actions: ["view", "edit", "delete", "all"] },
    { permission: "contacts", actions: ["view", "delete", "all"] },
    { permission: "packages", actions: ["view", "add", "all"] },
    { permission: "reports", actions: ["view", "all"] },
];
/**
 * POS & inventory v1.1 permissions returned in `getPermissionsSelection`
 * only when `pos_setting.enabled` is true.
 */
exports.POS_SUB_ADMIN_PERMISSIONS = [
    { permission: "branches", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "financial_accounts", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "suppliers", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "customer_groups", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "units", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "warehouses", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "points_of_sale", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "shifts", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "cashiers", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "cashier_shifts", actions: ["view", "all"] },
    { permission: "expense_categories", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "expenses", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "purchases", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "transfers", actions: ["view", "add", "all"] },
    { permission: "wasted_products", actions: ["view", "add", "edit", "delete", "all"] },
    { permission: "stocking", actions: ["view", "add", "all"] },
    { permission: "ledger", actions: ["view", "all"] },
    { permission: "pos_orders", actions: ["view", "all"] },
];
