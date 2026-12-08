import z from "zod";

export const activateSectionThemeSchema = z.object({
  body: z.object({
    section_theme_id: z
      .string({ required_error: "section_theme_id is required" })
      .trim()
      .uuid("Invalid section_theme_id"),
  }),
});

export const getSectionThemesBySectionSchema = z.object({
  query: z.object({
    section_id: z
      .string({ required_error: "section_id is required" })
      .trim()
      .uuid("Invalid section_id"),
  }),
});

export const sectionThemeIdParamSchema = z.object({
  params: z.object({
    id: z.string().trim().uuid("Invalid section theme id"),
  }),
});

export const updateSectionThemeDataSchema = z.object({
  body: z.object({
    section_name: z
      .string({ required_error: "section_name is required" })
      .trim()
      .min(1, "section_name is required"),
    section_theme_name: z
      .string({ required_error: "section_theme_name is required" })
      .trim()
      .min(1, "section_theme_name is required"),
    data: z.array(z.any(), { required_error: "data must be a JSON array" }),
  }),
});
