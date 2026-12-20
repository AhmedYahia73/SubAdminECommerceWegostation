"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureDefaultCashAccount = ensureDefaultCashAccount;
/**
 * Ensures every tenant has a default protected "Cash" financial account (`is_default = 1`).
 * It is auto-linked to every existing/future branch and point of sale, and cannot be deleted
 * (only its `status` may be toggled between `active` and `inactive`).
 */
async function ensureDefaultCashAccount(connection, subdomain) {
    const [rows] = (await connection.query(`SELECT id FROM \`${subdomain}\`.\`financial_account\` WHERE \`is_default\` = 1 LIMIT 1;`));
    if (Array.isArray(rows) && rows.length > 0) {
        return;
    }
    await connection.query(`INSERT INTO \`${subdomain}\`.\`financial_account\`
      (\`id\`, \`name\`, \`name_ar\`, \`start_cash\`, \`balance\`, \`icon\`, \`is_default\`, \`status\`)
     VALUES
      (UUID(), 'Cash', 'نقدي', 0.00, 0.00, NULL, 1, 'active');`);
}
