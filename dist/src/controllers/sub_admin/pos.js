"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPosStatus = getPosStatus;
const posGate_1 = require("../../middlewares/posGate");
const response_1 = require("../../utils/response");
// GET /pos
async function getPosStatus(req, res) {
    const enabled = await (0, posGate_1.isPosEnabled)(req.db);
    return (0, response_1.SuccessResponse)(res, { enabled }, 200);
}
