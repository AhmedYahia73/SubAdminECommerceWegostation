import { Request, Response } from "express";
import { isPosEnabled } from "../../middlewares/posGate";
import { SuccessResponse } from "../../utils/response";

// GET /pos
export async function getPosStatus(req: Request, res: Response) {
  const enabled = await isPosEnabled(req.db);
  return SuccessResponse(res, { enabled }, 200);
}
