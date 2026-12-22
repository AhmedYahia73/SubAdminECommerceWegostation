import z from "zod";

export const createPointOfSaleSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(255),
      nameAr: z.string().trim().min(1).max(255),
      branchId: z.string().trim().min(1),
      printType: z.enum(["usb", "network"]),
      printerHost: z.string().trim().max(255).optional().nullable(),
      printerName: z.string().trim().min(1, "printerName is required").max(255),
      printerIp: z.string().trim().min(1, "printerIp is required").max(255),
      status: z.enum(["active", "inactive"]),
      financialAccountIds: z.array(z.string().trim().min(1)).min(1),
    })
    .strict()
    .refine(
      (d) =>
        (d.printType === "network" && Boolean(d.printerHost)) ||
        (d.printType === "usb" && (d.printerHost === undefined || d.printerHost === null)),
      { message: "printerHost is required for network printers and must be null/omitted for usb" }
    ),
});

export const updatePointOfSaleSchema = z.object({
  params: z.object({ id: z.string().trim().min(1) }),
  body: z
    .object({
      name: z.string().trim().min(1).max(255).optional(),
      nameAr: z.string().trim().min(1).max(255).optional(),
      branchId: z.string().trim().min(1).optional(),
      printType: z.enum(["usb", "network"]).optional(),
      printerHost: z.string().trim().max(255).optional().nullable(),
      printerName: z.string().trim().min(1).max(255).optional(),
      printerIp: z.string().trim().min(1).max(255).optional(),
      status: z.enum(["active", "inactive"]).optional(),
      financialAccountIds: z.array(z.string().trim().min(1)).min(1).optional(),
    })
    .strict(),
});
