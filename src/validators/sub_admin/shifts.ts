import z from "zod";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be HH:mm");

export const createShiftSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(255),
      startTime: hhmm,
      maxStartTime: hhmm,
      endTime: hhmm,
      status: z.enum(["active", "inactive"]),
    })
    .strict(),
});

export const updateShiftSchema = z.object({
  params: z.object({ id: z.string().trim().min(1) }),
  body: z
    .object({
      name: z.string().trim().min(1).max(255).optional(),
      startTime: hhmm.optional(),
      maxStartTime: hhmm.optional(),
      endTime: hhmm.optional(),
      status: z.enum(["active", "inactive"]).optional(),
    })
    .strict(),
});
