import z from "zod";

export const upsertSmtpSchema = z.object({
  body: z.object({
    mail_host: z
      .string({ required_error: "mail_host is required" })
      .trim()
      .min(1, "mail_host is required"),
    mail_port: z.coerce
      .number({
        required_error: "mail_port is required",
        invalid_type_error: "mail_port must be a number",
      })
      .int("mail_port must be an integer")
      .min(1, "mail_port must be at least 1")
      .max(65535, "mail_port must be at most 65535"),
    mail_username: z
      .string({ required_error: "mail_username is required" })
      .trim()
      .min(1, "mail_username is required"),
    mail_password: z
      .string({ required_error: "mail_password is required" })
      .trim()
      .min(1, "mail_password is required"),
    mail_encryption: z
      .string({ required_error: "mail_encryption is required" })
      .trim()
      .transform((val) => val.toLowerCase())
      .pipe(
        z.enum(["ssl", "tls", "none"], {
          message: "mail_encryption must be ssl, tls, or none",
        })
      ),
    mail_from_address: z
      .string({ required_error: "mail_from_address is required" })
      .trim()
      .email("mail_from_address must be a valid email"),
    mail_from_name: z
      .string({ required_error: "mail_from_name is required" })
      .trim()
      .min(1, "mail_from_name is required"),
  }),
});

export const testSmtpSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: "email is required" })
      .trim()
      .email("email must be a valid email"),
  }),
});
