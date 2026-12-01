import { Request, Response } from "express";
import { v4 as uuidv4 } from "uuid";
import { contacts } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";

export async function createContact(req: Request, res: Response) {
  const db = req.db;
  const { f_name, l_name, phone, email, title, message } = req.body;

  const id = uuidv4();

  await db.insert(contacts).values({
    id,
    f_name,
    l_name,
    phone,
    email,
    title,
    message,
  });

  return SuccessResponse(
    res,
    {
      message: "Contact message sent successfully",
      contact: {
        id,
        f_name,
        l_name,
        phone,
        email,
        title,
        message,
      },
    },
    201
  );
}
