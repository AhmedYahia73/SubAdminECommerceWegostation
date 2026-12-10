import { mysqlTable, char, varchar, boolean, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const facebookPixels = mysqlTable("facebook_pixels", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  pixel_id: varchar("pixel_id", { length: 255 }).notNull(),
  status: boolean("status").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
