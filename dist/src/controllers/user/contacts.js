"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createContact = createContact;
const uuid_1 = require("uuid");
const schema_1 = require("../../models/schema");
const response_1 = require("../../utils/response");
async function createContact(req, res) {
    const db = req.db;
    const { f_name, l_name, phone, email, title, message } = req.body;
    const id = (0, uuid_1.v4)();
    await db.insert(schema_1.contacts).values({
        id,
        f_name,
        l_name,
        phone,
        email,
        title,
        message,
    });
    return (0, response_1.SuccessResponse)(res, {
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
    }, 201);
}
