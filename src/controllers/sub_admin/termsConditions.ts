import { Request, Response } from "express";
import { terms } from "../../models/schema";
import { fetchSingleton, upsertSingleton } from "../../utils/singleton";

// 1. Fetch Terms & Conditions
export async function getTermsConditions(req: Request, res: Response) {
  return fetchSingleton(req, res, terms, "terms_conditions");
}

// 2. Create (if empty) or Update (if exists) Terms & Conditions
export async function createOrUpdateTermsConditions(req: Request, res: Response) {
  const { terms: termsText, conditions } = req.body as {
    terms?: string | null;
    conditions?: string | null;
  };

  return upsertSingleton(
    req,
    res,
    terms,
    { terms: termsText, conditions },
    "terms_conditions",
    "Terms and conditions"
  );
}
