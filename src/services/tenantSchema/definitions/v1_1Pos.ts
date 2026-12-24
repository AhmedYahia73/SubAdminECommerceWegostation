import { TableDef } from "../types";

export const V1_1_POS_TABLES: TableDef[] = [
  {
    name: "point_of_sale",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "name", definition: "VARCHAR(255) NOT NULL" },
      { name: "name_ar", definition: "VARCHAR(255) NOT NULL" },
      { name: "branch_id", definition: "CHAR(36) NOT NULL" },
      { name: "print_type", definition: "ENUM('usb','network') NOT NULL" },
      { name: "printer_host", definition: "VARCHAR(255) NULL" },
      { name: "printer_name", definition: "VARCHAR(255) NOT NULL" },
      { name: "printer_ip", definition: "VARCHAR(255) NOT NULL" },
      { name: "status", definition: "ENUM('active','inactive') NOT NULL DEFAULT 'active'" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
      { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`point_of_sale\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`name_ar\` VARCHAR(255) NOT NULL,
        \`branch_id\` CHAR(36) NOT NULL,
        \`print_type\` ENUM('usb','network') NOT NULL,
        \`printer_host\` VARCHAR(255) NULL,
        \`printer_name\` VARCHAR(255) NOT NULL,
        \`printer_ip\` VARCHAR(255) NOT NULL,
        \`status\` ENUM('active','inactive') NOT NULL DEFAULT 'active',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (\`branch_id\`) REFERENCES \`${db}\`.\`branch\`(\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "point_of_sale_financial_account",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "point_of_sale_id", definition: "CHAR(36) NOT NULL" },
      { name: "financial_account_id", definition: "CHAR(36) NOT NULL" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`point_of_sale_financial_account\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`point_of_sale_id\` CHAR(36) NOT NULL,
        \`financial_account_id\` CHAR(36) NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY \`uq_pos_financial_account\` (\`point_of_sale_id\`, \`financial_account_id\`),
        FOREIGN KEY (\`point_of_sale_id\`) REFERENCES \`${db}\`.\`point_of_sale\`(\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`financial_account_id\`) REFERENCES \`${db}\`.\`financial_account\`(\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "shift",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "name", definition: "VARCHAR(255) NOT NULL" },
      { name: "start_time", definition: "TIME NOT NULL" },
      { name: "max_start_time", definition: "TIME NOT NULL" },
      { name: "end_time", definition: "TIME NOT NULL" },
      { name: "status", definition: "ENUM('active','inactive') NOT NULL DEFAULT 'active'" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
      { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`shift\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`start_time\` TIME NOT NULL,
        \`max_start_time\` TIME NOT NULL,
        \`end_time\` TIME NOT NULL,
        \`status\` ENUM('active','inactive') NOT NULL DEFAULT 'active',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "cashier",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "name", definition: "VARCHAR(255) NOT NULL" },
      { name: "phone", definition: "VARCHAR(50) NOT NULL UNIQUE" },
      { name: "password", definition: "VARCHAR(255) NOT NULL" },
      { name: "doc_images", definition: "JSON NOT NULL" },
      { name: "shift_id", definition: "CHAR(36) NULL" },
      { name: "is_manager", definition: "BOOLEAN NOT NULL DEFAULT FALSE" },
      { name: "report_access", definition: "ENUM('full','partial','none') NOT NULL DEFAULT 'none'" },
      { name: "status", definition: "ENUM('active','inactive') NOT NULL DEFAULT 'active'" },
      { name: "current_point_of_sale_id", definition: "CHAR(36) NULL" },
      { name: "current_cashier_shift_id", definition: "CHAR(36) NULL" },
      { name: "token_version", definition: "INT NOT NULL DEFAULT 0" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
      { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`cashier\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`phone\` VARCHAR(50) NOT NULL UNIQUE,
        \`password\` VARCHAR(255) NOT NULL,
        \`doc_images\` JSON NOT NULL,
        \`shift_id\` CHAR(36) NULL,
        \`is_manager\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`report_access\` ENUM('full','partial','none') NOT NULL DEFAULT 'none',
        \`status\` ENUM('active','inactive') NOT NULL DEFAULT 'active',
        \`current_point_of_sale_id\` CHAR(36) NULL,
        \`current_cashier_shift_id\` CHAR(36) NULL,
        \`token_version\` INT NOT NULL DEFAULT 0,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (\`shift_id\`) REFERENCES \`${db}\`.\`shift\`(\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "cashier_shift",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "point_of_sale_id", definition: "CHAR(36) NOT NULL" },
      { name: "point_of_sale_name", definition: "VARCHAR(255) NOT NULL" },
      { name: "shift_id", definition: "CHAR(36) NULL" },
      { name: "shift_name", definition: "VARCHAR(255) NULL" },
      { name: "start_time", definition: "DATETIME NOT NULL" },
      { name: "end_time", definition: "DATETIME NULL" },
      { name: "starting_balance", definition: "DECIMAL(14,2) NOT NULL DEFAULT '0.00'" },
      { name: "returns_balance", definition: "DECIMAL(14,2) NOT NULL DEFAULT '0.00'" },
      { name: "expenses_balance", definition: "DECIMAL(14,2) NOT NULL DEFAULT '0.00'" },
      { name: "balance", definition: "DECIMAL(14,2) NULL" },
      { name: "cash_collected", definition: "DECIMAL(14,2) NULL" },
      { name: "cash_gap", definition: "DECIMAL(14,2) NULL" },
      { name: "closed_by", definition: "ENUM('cashier') NULL" },
      { name: "handover_notified_at", definition: "DATETIME NULL" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
      { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`cashier_shift\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`point_of_sale_id\` CHAR(36) NOT NULL,
        \`point_of_sale_name\` VARCHAR(255) NOT NULL,
        \`shift_id\` CHAR(36) NULL,
        \`shift_name\` VARCHAR(255) NULL,
        \`start_time\` DATETIME NOT NULL,
        \`end_time\` DATETIME NULL,
        \`starting_balance\` DECIMAL(14,2) NOT NULL DEFAULT '0.00',
        \`returns_balance\` DECIMAL(14,2) NOT NULL DEFAULT '0.00',
        \`expenses_balance\` DECIMAL(14,2) NOT NULL DEFAULT '0.00',
        \`balance\` DECIMAL(14,2) NULL,
        \`cash_collected\` DECIMAL(14,2) NULL,
        \`cash_gap\` DECIMAL(14,2) NULL,
        \`closed_by\` ENUM('cashier') NULL,
        \`handover_notified_at\` DATETIME NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (\`point_of_sale_id\`) REFERENCES \`${db}\`.\`point_of_sale\`(\`id\`) ON DELETE RESTRICT,
        FOREIGN KEY (\`shift_id\`) REFERENCES \`${db}\`.\`shift\`(\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "cashier_shift_cashier",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "cashier_shift_id", definition: "CHAR(36) NOT NULL" },
      { name: "cashier_id", definition: "CHAR(36) NOT NULL" },
      { name: "cashier_name", definition: "VARCHAR(255) NOT NULL" },
      { name: "joined_at", definition: "DATETIME NOT NULL" },
      { name: "left_at", definition: "DATETIME NULL" },
      { name: "starting_balance", definition: "DECIMAL(14,2) NOT NULL DEFAULT '0.00'" },
      { name: "cash_sales", definition: "DECIMAL(14,2) NOT NULL DEFAULT '0.00'" },
      { name: "returns_balance", definition: "DECIMAL(14,2) NOT NULL DEFAULT '0.00'" },
      { name: "expenses_balance", definition: "DECIMAL(14,2) NOT NULL DEFAULT '0.00'" },
      { name: "balance", definition: "DECIMAL(14,2) NULL" },
      { name: "cash_collected", definition: "DECIMAL(14,2) NULL" },
      { name: "cash_gap", definition: "DECIMAL(14,2) NULL" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`cashier_shift_cashier\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`cashier_shift_id\` CHAR(36) NOT NULL,
        \`cashier_id\` CHAR(36) NOT NULL,
        \`cashier_name\` VARCHAR(255) NOT NULL,
        \`joined_at\` DATETIME NOT NULL,
        \`left_at\` DATETIME NULL,
        \`starting_balance\` DECIMAL(14,2) NOT NULL DEFAULT '0.00',
        \`cash_sales\` DECIMAL(14,2) NOT NULL DEFAULT '0.00',
        \`returns_balance\` DECIMAL(14,2) NOT NULL DEFAULT '0.00',
        \`expenses_balance\` DECIMAL(14,2) NOT NULL DEFAULT '0.00',
        \`balance\` DECIMAL(14,2) NULL,
        \`cash_collected\` DECIMAL(14,2) NULL,
        \`cash_gap\` DECIMAL(14,2) NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY \`uq_cashier_shift_cashier\` (\`cashier_shift_id\`, \`cashier_id\`),
        FOREIGN KEY (\`cashier_shift_id\`) REFERENCES \`${db}\`.\`cashier_shift\`(\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`cashier_id\`) REFERENCES \`${db}\`.\`cashier\`(\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "expense_category",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "name", definition: "VARCHAR(255) NOT NULL" },
      { name: "name_ar", definition: "VARCHAR(255) NOT NULL" },
      { name: "status", definition: "ENUM('active','inactive') NOT NULL DEFAULT 'active'" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
      { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`expense_category\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`name_ar\` VARCHAR(255) NOT NULL,
        \`status\` ENUM('active','inactive') NOT NULL DEFAULT 'active',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "expense",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "name", definition: "VARCHAR(255) NOT NULL" },
      { name: "name_ar", definition: "VARCHAR(255) NOT NULL" },
      { name: "expense_category_id", definition: "CHAR(36) NOT NULL" },
      { name: "amount", definition: "DECIMAL(14,2) NOT NULL" },
      { name: "point_of_sale_id", definition: "CHAR(36) NOT NULL" },
      { name: "cashier_shift_id", definition: "CHAR(36) NOT NULL" },
      { name: "cashier_id", definition: "CHAR(36) NOT NULL" },
      { name: "financial_account_id", definition: "CHAR(36) NOT NULL" },
      { name: "note", definition: "TEXT NULL" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
      { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`expense\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`name_ar\` VARCHAR(255) NOT NULL,
        \`expense_category_id\` CHAR(36) NOT NULL,
        \`amount\` DECIMAL(14,2) NOT NULL,
        \`point_of_sale_id\` CHAR(36) NOT NULL,
        \`cashier_shift_id\` CHAR(36) NOT NULL,
        \`cashier_id\` CHAR(36) NOT NULL,
        \`financial_account_id\` CHAR(36) NOT NULL,
        \`note\` TEXT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (\`expense_category_id\`) REFERENCES \`${db}\`.\`expense_category\`(\`id\`) ON DELETE RESTRICT,
        FOREIGN KEY (\`point_of_sale_id\`) REFERENCES \`${db}\`.\`point_of_sale\`(\`id\`) ON DELETE RESTRICT,
        FOREIGN KEY (\`cashier_shift_id\`) REFERENCES \`${db}\`.\`cashier_shift\`(\`id\`) ON DELETE RESTRICT,
        FOREIGN KEY (\`cashier_id\`) REFERENCES \`${db}\`.\`cashier\`(\`id\`) ON DELETE RESTRICT,
        FOREIGN KEY (\`financial_account_id\`) REFERENCES \`${db}\`.\`financial_account\`(\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "order_payment",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "order_id", definition: "CHAR(36) NOT NULL" },
      { name: "financial_account_id", definition: "CHAR(36) NOT NULL" },
      { name: "method", definition: "ENUM('cash','visa') NOT NULL DEFAULT 'cash'" },
      { name: "amount", definition: "DECIMAL(14,2) NOT NULL" },
      { name: "cashier_id", definition: "CHAR(36) NULL" },
      { name: "cashier_shift_id", definition: "CHAR(36) NULL" },
      { name: "point_of_sale_id", definition: "CHAR(36) NULL" },
      { name: "is_due_payment", definition: "BOOLEAN NOT NULL DEFAULT FALSE" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`order_payment\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`order_id\` CHAR(36) NOT NULL,
        \`financial_account_id\` CHAR(36) NOT NULL,
        \`method\` ENUM('cash','visa') NOT NULL DEFAULT 'cash',
        \`amount\` DECIMAL(14,2) NOT NULL,
        \`cashier_id\` CHAR(36) NULL,
        \`cashier_shift_id\` CHAR(36) NULL,
        \`point_of_sale_id\` CHAR(36) NULL,
        \`is_due_payment\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (\`order_id\`) REFERENCES \`${db}\`.\`orders\`(\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`financial_account_id\`) REFERENCES \`${db}\`.\`financial_account\`(\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "order_installment",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "order_id", definition: "CHAR(36) NOT NULL" },
      { name: "month_number", definition: "INT NOT NULL" },
      { name: "amount", definition: "DECIMAL(14,2) NOT NULL" },
      { name: "paid_amount", definition: "DECIMAL(14,2) NOT NULL DEFAULT '0.00'" },
      { name: "due_date", definition: "DATE NOT NULL" },
      { name: "status", definition: "ENUM('pending','partial','paid') NOT NULL DEFAULT 'pending'" },
      { name: "paid_at", definition: "DATETIME NULL" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`order_installment\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`order_id\` CHAR(36) NOT NULL,
        \`month_number\` INT NOT NULL,
        \`amount\` DECIMAL(14,2) NOT NULL,
        \`paid_amount\` DECIMAL(14,2) NOT NULL DEFAULT '0.00',
        \`due_date\` DATE NOT NULL,
        \`status\` ENUM('pending','partial','paid') NOT NULL DEFAULT 'pending',
        \`paid_at\` DATETIME NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (\`order_id\`) REFERENCES \`${db}\`.\`orders\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "pos_return",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "order_id", definition: "CHAR(36) NOT NULL" },
      { name: "order_number", definition: "VARCHAR(50) NOT NULL" },
      { name: "branch_id", definition: "CHAR(36) NOT NULL" },
      { name: "point_of_sale_id", definition: "CHAR(36) NOT NULL" },
      { name: "cashier_id", definition: "CHAR(36) NOT NULL" },
      { name: "cashier_shift_id", definition: "CHAR(36) NOT NULL" },
      { name: "financial_account_id", definition: "CHAR(36) NOT NULL" },
      { name: "total_amount", definition: "DECIMAL(14,2) NOT NULL" },
      { name: "refunded_amount", definition: "DECIMAL(14,2) NOT NULL DEFAULT '0.00'" },
      { name: "due_deducted_amount", definition: "DECIMAL(14,2) NOT NULL DEFAULT '0.00'" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`pos_return\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`order_id\` CHAR(36) NOT NULL,
        \`order_number\` VARCHAR(50) NOT NULL,
        \`branch_id\` CHAR(36) NOT NULL,
        \`point_of_sale_id\` CHAR(36) NOT NULL,
        \`cashier_id\` CHAR(36) NOT NULL,
        \`cashier_shift_id\` CHAR(36) NOT NULL,
        \`financial_account_id\` CHAR(36) NOT NULL,
        \`total_amount\` DECIMAL(14,2) NOT NULL,
        \`refunded_amount\` DECIMAL(14,2) NOT NULL DEFAULT '0.00',
        \`due_deducted_amount\` DECIMAL(14,2) NOT NULL DEFAULT '0.00',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (\`order_id\`) REFERENCES \`${db}\`.\`orders\`(\`id\`) ON DELETE RESTRICT,
        FOREIGN KEY (\`branch_id\`) REFERENCES \`${db}\`.\`branch\`(\`id\`) ON DELETE RESTRICT,
        FOREIGN KEY (\`financial_account_id\`) REFERENCES \`${db}\`.\`financial_account\`(\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "pos_return_line",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "return_id", definition: "CHAR(36) NOT NULL" },
      { name: "order_item_id", definition: "CHAR(36) NOT NULL" },
      { name: "product_id", definition: "CHAR(36) NOT NULL" },
      { name: "product_value_id", definition: "CHAR(36) NULL" },
      { name: "quantity", definition: "DECIMAL(14,3) NOT NULL" },
      { name: "amount", definition: "DECIMAL(14,2) NOT NULL" },
      { name: "serials", definition: "JSON NOT NULL" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`pos_return_line\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`return_id\` CHAR(36) NOT NULL,
        \`order_item_id\` CHAR(36) NOT NULL,
        \`product_id\` CHAR(36) NOT NULL,
        \`product_value_id\` CHAR(36) NULL,
        \`quantity\` DECIMAL(14,3) NOT NULL,
        \`amount\` DECIMAL(14,2) NOT NULL,
        \`serials\` JSON NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (\`return_id\`) REFERENCES \`${db}\`.\`pos_return\`(\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`order_item_id\`) REFERENCES \`${db}\`.\`order_items\`(\`id\`) ON DELETE RESTRICT,
        FOREIGN KEY (\`product_id\`) REFERENCES \`${db}\`.\`products\`(\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "bundle_branch_price",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "bundle_id", definition: "CHAR(36) NOT NULL" },
      { name: "branch_id", definition: "CHAR(36) NOT NULL" },
      { name: "price", definition: "DECIMAL(14,2) NOT NULL" },
      { name: "active", definition: "BOOLEAN NOT NULL DEFAULT TRUE" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
      { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`bundle_branch_price\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`bundle_id\` CHAR(36) NOT NULL,
        \`branch_id\` CHAR(36) NOT NULL,
        \`price\` DECIMAL(14,2) NOT NULL,
        \`active\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY \`uq_bundle_branch_price\` (\`bundle_id\`, \`branch_id\`),
        FOREIGN KEY (\`bundle_id\`) REFERENCES \`${db}\`.\`bundles\`(\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`branch_id\`) REFERENCES \`${db}\`.\`branch\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "pos_discount",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "name", definition: "JSON NOT NULL" },
      { name: "type", definition: "ENUM('percentage','value') NOT NULL" },
      { name: "amount", definition: "DECIMAL(10,2) NOT NULL" },
      { name: "branch_ids", definition: "JSON NOT NULL" },
      { name: "product_ids", definition: "JSON NOT NULL" },
      { name: "start_date", definition: "DATE NULL" },
      { name: "end_date", definition: "DATE NULL" },
      { name: "status", definition: "BOOLEAN NOT NULL DEFAULT TRUE" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
      { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`pos_discount\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`type\` ENUM('percentage','value') NOT NULL,
        \`amount\` DECIMAL(10,2) NOT NULL,
        \`branch_ids\` JSON NOT NULL,
        \`product_ids\` JSON NOT NULL,
        \`start_date\` DATE NULL,
        \`end_date\` DATE NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "pos_tax",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "name", definition: "JSON NOT NULL" },
      { name: "type", definition: "ENUM('percentage','value') NOT NULL" },
      { name: "amount", definition: "DECIMAL(10,2) NOT NULL" },
      { name: "branch_ids", definition: "JSON NOT NULL" },
      { name: "product_ids", definition: "JSON NOT NULL" },
      { name: "bundle_ids", definition: "JSON NOT NULL" },
      { name: "status", definition: "BOOLEAN NOT NULL DEFAULT TRUE" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
      { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`pos_tax\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`type\` ENUM('percentage','value') NOT NULL,
        \`amount\` DECIMAL(10,2) NOT NULL,
        \`branch_ids\` JSON NOT NULL,
        \`product_ids\` JSON NOT NULL,
        \`bundle_ids\` JSON NOT NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
];
