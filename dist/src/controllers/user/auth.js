"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.customerSignup = customerSignup;
exports.customerLogin = customerLogin;
exports.customerGoogleAuth = customerGoogleAuth;
exports.customerAppleAuth = customerAppleAuth;
const drizzle_orm_1 = require("drizzle-orm");
const bcrypt_1 = __importDefault(require("bcrypt"));
const crypto_1 = __importStar(require("crypto"));
const axios_1 = __importDefault(require("axios"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const promises_1 = __importDefault(require("fs/promises"));
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const auth_1 = require("../../utils/auth");
const imageService_1 = require("../../services/imageService");
// 1. Customer Signup (returns JWT token usable for cart & checkout)
async function customerSignup(req, res) {
    const db = req.db;
    try {
        const { name, phone, whats_app, email, password, image } = req.body;
        const trimmedEmail = email.trim();
        const trimmedPhone = phone.trim();
        const trimmedWhatsApp = typeof whats_app === "string" && whats_app.trim() ? whats_app.trim() : null;
        const trimmedName = name.trim();
        const [existingEmail] = await db
            .select({ id: schema_1.customers.id })
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.eq)(schema_1.customers.email, trimmedEmail))
            .limit(1);
        if (existingEmail) {
            throw new Errors_1.ConflictError("Email already exists");
        }
        const [existingPhone] = await db
            .select({ id: schema_1.customers.id })
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.eq)(schema_1.customers.phone, trimmedPhone))
            .limit(1);
        if (existingPhone) {
            throw new Errors_1.ConflictError("Phone already exists");
        }
        let imageUrl = null;
        if (image) {
            imageUrl = await (0, imageService_1.uploadImage)(req, image, "uploads");
        }
        const hashedPassword = await bcrypt_1.default.hash(password, 10);
        const customerId = (0, crypto_1.randomUUID)();
        await db.insert(schema_1.customers).values({
            id: customerId,
            name: trimmedName,
            phone: trimmedPhone,
            whats_app: trimmedWhatsApp,
            email: trimmedEmail,
            image: imageUrl,
            password: hashedPassword,
        });
        const token = (0, auth_1.generateCustomerToken)({
            id: customerId,
            name: trimmedName,
            email: trimmedEmail,
            phone: trimmedPhone,
        });
        return (0, response_1.SuccessResponse)(res, {
            message: "Customer registered successfully",
            token,
            customer: {
                id: customerId,
                name: trimmedName,
                phone: trimmedPhone,
                whats_app: trimmedWhatsApp,
                email: trimmedEmail,
                image: imageUrl,
            },
        }, 201);
    }
    catch (error) {
        if (req.file?.path) {
            await promises_1.default.unlink(req.file.path).catch(() => undefined);
        }
        throw error;
    }
}
// 2. Customer Login using email & password (returns JWT token usable for cart & checkout)
async function customerLogin(req, res) {
    const db = req.db;
    const { email, password } = req.body;
    const trimmedEmail = email.trim();
    const [customer] = await db
        .select({
        id: schema_1.customers.id,
        name: schema_1.customers.name,
        phone: schema_1.customers.phone,
        email: schema_1.customers.email,
        image: schema_1.customers.image,
        password: schema_1.customers.password,
    })
        .from(schema_1.customers)
        .where((0, drizzle_orm_1.eq)(schema_1.customers.email, trimmedEmail))
        .limit(1);
    if (!customer || !customer.password || !customer.email) {
        throw new Errors_1.UnauthorizedError("Invalid email or password");
    }
    const isMatch = await bcrypt_1.default.compare(password, customer.password);
    if (!isMatch) {
        throw new Errors_1.UnauthorizedError("Invalid email or password");
    }
    const token = (0, auth_1.generateCustomerToken)({
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
    });
    return (0, response_1.SuccessResponse)(res, {
        message: "Customer login successful",
        token,
        customer: {
            id: customer.id,
            name: customer.name,
            phone: customer.phone,
            email: customer.email,
            image: customer.image,
        },
    }, 200);
}
async function loginOrSignupOAuthCustomer(db, input) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const [existingCustomer] = await db
        .select({
        id: schema_1.customers.id,
        name: schema_1.customers.name,
        phone: schema_1.customers.phone,
        email: schema_1.customers.email,
        image: schema_1.customers.image,
    })
        .from(schema_1.customers)
        .where((0, drizzle_orm_1.eq)(schema_1.customers.email, normalizedEmail))
        .limit(1);
    // Already registered -> login
    if (existingCustomer) {
        const token = (0, auth_1.generateCustomerToken)({
            id: existingCustomer.id,
            name: existingCustomer.name,
            email: existingCustomer.email,
            phone: existingCustomer.phone,
        });
        return {
            statusCode: 200,
            payload: {
                message: "Customer login successful",
                token,
                customer: existingCustomer,
            },
        };
    }
    // New customer -> signup
    const trimmedPhone = input.phone?.trim();
    if (!trimmedPhone) {
        throw new Errors_1.BadRequest("Phone is required for new registration");
    }
    const [existingPhone] = await db
        .select({ id: schema_1.customers.id })
        .from(schema_1.customers)
        .where((0, drizzle_orm_1.eq)(schema_1.customers.phone, trimmedPhone))
        .limit(1);
    if (existingPhone) {
        throw new Errors_1.ConflictError("Phone already exists");
    }
    const randomPassword = crypto_1.default.randomBytes(32).toString("hex");
    const hashedPassword = await bcrypt_1.default.hash(randomPassword, 10);
    const customerId = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.customers).values({
        id: customerId,
        name: input.name,
        phone: trimmedPhone,
        whats_app: null,
        email: normalizedEmail,
        image: null,
        password: hashedPassword,
    });
    const token = (0, auth_1.generateCustomerToken)({
        id: customerId,
        name: input.name,
        email: normalizedEmail,
        phone: trimmedPhone,
    });
    return {
        statusCode: 201,
        payload: {
            message: `Customer registered with ${input.provider} successfully`,
            token,
            customer: {
                id: customerId,
                name: input.name,
                phone: trimmedPhone,
                email: normalizedEmail,
                image: null,
            },
        },
    };
}
// 3. Customer Signup / Login with Google
async function customerGoogleAuth(req, res) {
    const db = req.db;
    const { id_token, phone, name } = req.body;
    const [settings] = await db.select().from(schema_1.googleAuthSettings).limit(1);
    if (!settings || !settings.status) {
        throw new Errors_1.ForbiddenError("Google login is disabled for this store");
    }
    let googleEmail = "";
    let googleName = "";
    try {
        const response = await axios_1.default.get("https://oauth2.googleapis.com/tokeninfo", {
            params: { id_token },
            timeout: 10000,
        });
        const data = response.data;
        const isEmailVerified = data?.email_verified === true || data?.email_verified === "true";
        if (!data?.email || !isEmailVerified) {
            throw new Errors_1.UnauthorizedError("Google account email is not verified");
        }
        if (settings.client_id && data.aud !== settings.client_id) {
            throw new Errors_1.UnauthorizedError("Google token client ID mismatch");
        }
        googleEmail = String(data.email).trim().toLowerCase();
        googleName = typeof data.name === "string" ? data.name.trim() : "";
    }
    catch (err) {
        if (err instanceof Errors_1.UnauthorizedError)
            throw err;
        throw new Errors_1.UnauthorizedError("Invalid or expired Google token");
    }
    const resolvedName = name?.trim() || googleName || googleEmail.split("@")[0];
    const result = await loginOrSignupOAuthCustomer(db, {
        email: googleEmail,
        name: resolvedName,
        phone,
        provider: "Google",
    });
    return (0, response_1.SuccessResponse)(res, result.payload, result.statusCode);
}
// 4. Customer Signup / Login with Apple
async function customerAppleAuth(req, res) {
    const db = req.db;
    const { id_token, phone, name } = req.body;
    const [settings] = await db.select().from(schema_1.appleAuthSettings).limit(1);
    if (!settings || !settings.status) {
        throw new Errors_1.ForbiddenError("Apple login is disabled for this store");
    }
    let appleEmail = "";
    try {
        const decoded = jsonwebtoken_1.default.decode(id_token, { complete: true });
        const kid = decoded?.header?.kid;
        if (!kid) {
            throw new Errors_1.UnauthorizedError("Invalid Apple token header");
        }
        const { data } = await axios_1.default.get("https://appleid.apple.com/auth/keys", {
            timeout: 10000,
        });
        const jwk = Array.isArray(data?.keys)
            ? data.keys.find((key) => key.kid === kid)
            : null;
        if (!jwk) {
            throw new Errors_1.UnauthorizedError("Apple signing key not found");
        }
        const publicKey = crypto_1.default.createPublicKey({ key: jwk, format: "jwk" });
        const verified = jsonwebtoken_1.default.verify(id_token, publicKey, {
            algorithms: ["RS256"],
            issuer: "https://appleid.apple.com",
            ...(settings.client_id ? { audience: settings.client_id } : {}),
        });
        const isEmailVerified = verified?.email_verified === true || verified?.email_verified === "true";
        if (!verified?.email || !isEmailVerified) {
            throw new Errors_1.UnauthorizedError("Apple account email is not verified");
        }
        appleEmail = String(verified.email).trim().toLowerCase();
    }
    catch (err) {
        if (err instanceof Errors_1.UnauthorizedError)
            throw err;
        throw new Errors_1.UnauthorizedError("Invalid or expired Apple token");
    }
    const resolvedName = name?.trim() || appleEmail.split("@")[0];
    const result = await loginOrSignupOAuthCustomer(db, {
        email: appleEmail,
        name: resolvedName,
        phone,
        provider: "Apple",
    });
    return (0, response_1.SuccessResponse)(res, result.payload, result.statusCode);
}
