import { Request, Response } from "express";
import { privacy } from "../../models/schema";
import { fetchSingleton, upsertSingleton } from "../../utils/singleton";

// 1. Fetch Privacy Policy
export async function getPrivacyPolicy(req: Request, res: Response) {
  return fetchSingleton(req, res, privacy, "privacy_policy");
}

// 2. Create (if empty) or Update (if exists) Privacy Policy
export async function createOrUpdatePrivacyPolicy(req: Request, res: Response) {
  const { privacy: privacyText, policy } = req.body as {
    privacy?: string | null;
    policy?: string | null;
  };

  return upsertSingleton(
    req,
    res,
    privacy,
    { privacy: privacyText, policy },
    "privacy_policy",
    "Privacy policy"
  );
}
