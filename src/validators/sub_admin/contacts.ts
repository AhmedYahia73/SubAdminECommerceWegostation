import z from "zod";

export const getContactsQuerySchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
  }),
});

export const contactIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Contact ID is required" }).uuid("Invalid contact ID"),
  }),
});

export const deleteContactsSchema = z.object({
  body: z
    .object({
      ids: z.array(z.string().uuid("Invalid contact ID")).optional(),
    })
    .optional(),
});
