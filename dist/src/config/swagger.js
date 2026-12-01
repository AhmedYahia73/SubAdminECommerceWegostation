"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setupSwagger = void 0;
const express_1 = __importDefault(require("express"));
const swagger_jsdoc_1 = __importDefault(require("swagger-jsdoc"));
const swagger_ui_express_1 = __importDefault(require("swagger-ui-express"));
// 1. Patch Express Router.use across Express 4 & Express 5 prototype hierarchy
// In Express 5, router instances have an extra prototype level where .use lives.
let routerProto = express_1.default.Router();
while (routerProto && routerProto !== Object.prototype) {
    if (Object.prototype.hasOwnProperty.call(routerProto, "use") && !routerProto.__swaggerPatched) {
        const originalUse = routerProto.use;
        routerProto.use = function (...args) {
            const stackLenBefore = this.stack ? this.stack.length : 0;
            const result = originalUse.apply(this, args);
            if (typeof args[0] === "string" && this.stack) {
                for (let i = stackLenBefore; i < this.stack.length; i++) {
                    this.stack[i].__mountPath = args[0];
                }
            }
            return result;
        };
        routerProto.__swaggerPatched = true;
    }
    routerProto = Object.getPrototypeOf(routerProto);
}
// 2. Convert a Zod schema node into an OpenAPI 3.0 schema object
function zodNodeToOpenApi(zodSchema, fieldName) {
    if (!zodSchema || !zodSchema._def) {
        return { schema: { type: "string" }, isOptional: false };
    }
    const def = zodSchema._def;
    const typeName = def.typeName;
    // Recursively unwrap all ZodEffects (refine, transform, etc.)
    if (typeName === "ZodEffects") {
        return zodNodeToOpenApi(def.schema, fieldName);
    }
    if (typeName === "ZodOptional") {
        const inner = zodNodeToOpenApi(def.innerType, fieldName);
        return { schema: inner.schema, isOptional: true };
    }
    if (typeName === "ZodDefault") {
        const inner = zodNodeToOpenApi(def.innerType, fieldName);
        const defaultVal = typeof def.defaultValue === "function" ? def.defaultValue() : undefined;
        return {
            schema: { ...inner.schema, ...(defaultVal !== undefined ? { default: defaultVal } : {}) },
            isOptional: true,
        };
    }
    if (typeName === "ZodNullable") {
        const inner = zodNodeToOpenApi(def.innerType, fieldName);
        return {
            schema: { ...inner.schema, nullable: true },
            isOptional: inner.isOptional,
        };
    }
    if (typeName === "ZodObject") {
        const shape = typeof def.shape === "function" ? def.shape() : def.shape || {};
        const properties = {};
        const required = [];
        for (const [key, propZod] of Object.entries(shape)) {
            const converted = zodNodeToOpenApi(propZod, key);
            properties[key] = converted.schema;
            if (!converted.isOptional) {
                required.push(key);
            }
        }
        return {
            schema: {
                type: "object",
                properties,
                ...(required.length > 0 ? { required } : {}),
            },
            isOptional: false,
        };
    }
    if (typeName === "ZodString") {
        const result = { type: "string" };
        const checks = def.checks || [];
        for (const check of checks) {
            if (check.kind === "email") {
                result.format = "email";
                result.example = "admin@example.com";
            }
            else if (check.kind === "uuid") {
                result.format = "uuid";
                result.example = "550e8400-e29b-41d4-a716-446655440000";
            }
            else if (check.kind === "url") {
                result.format = "uri";
            }
            else if (check.kind === "datetime") {
                result.format = "date-time";
            }
            else if (check.kind === "min") {
                result.minLength = check.value;
            }
            else if (check.kind === "max") {
                result.maxLength = check.value;
            }
        }
        if (!result.example && fieldName) {
            const lower = fieldName.toLowerCase();
            if (lower.includes("password")) {
                result.format = "password";
                result.example = "secret123";
            }
            else if (lower.includes("icon") ||
                lower.includes("image") ||
                lower.includes("photo") ||
                lower.includes("logo") ||
                lower.includes("banner")) {
                result.example = "https://wegostores.com/uploads/sample.png";
            }
            else if (lower.includes("phone")) {
                result.example = "+201012345678";
            }
            else if (lower.includes("subdomain")) {
                result.example = "ahmed";
            }
            else if (lower === "name" || lower.endsWith("_name")) {
                result.example = "Sample Name";
            }
            else if (lower.includes("description")) {
                result.example = "Sample description text";
            }
        }
        return { schema: result, isOptional: false };
    }
    if (typeName === "ZodNumber") {
        const checks = def.checks || [];
        const isInt = checks.some((c) => c.kind === "int");
        const result = { type: isInt ? "integer" : "number" };
        for (const check of checks) {
            if (check.kind === "min")
                result.minimum = check.value;
            if (check.kind === "max")
                result.maximum = check.value;
        }
        if (fieldName) {
            const lower = fieldName.toLowerCase();
            if (lower.includes("price") || lower.includes("total") || lower.includes("cost")) {
                result.example = 150.0;
            }
            else if (lower.includes("order") || lower.includes("count") || lower.includes("qty")) {
                result.example = 1;
            }
            else {
                result.example = 10;
            }
        }
        return { schema: result, isOptional: false };
    }
    if (typeName === "ZodBoolean") {
        return { schema: { type: "boolean", example: true }, isOptional: false };
    }
    if (typeName === "ZodEnum") {
        const values = def.values || [];
        return {
            schema: {
                type: "string",
                enum: values,
                ...(values[0] !== undefined ? { example: values[0] } : {}),
            },
            isOptional: false,
        };
    }
    if (typeName === "ZodNativeEnum") {
        const values = Object.values(def.values || {});
        return {
            schema: {
                type: "string",
                enum: values,
            },
            isOptional: false,
        };
    }
    if (typeName === "ZodArray") {
        const itemSchema = zodNodeToOpenApi(def.type, fieldName).schema;
        return {
            schema: {
                type: "array",
                items: itemSchema,
            },
            isOptional: false,
        };
    }
    if (typeName === "ZodUnion" || typeName === "ZodDiscriminatedUnion") {
        const options = (def.options || []).map((opt) => zodNodeToOpenApi(opt, fieldName).schema);
        return {
            schema: { oneOf: options },
            isOptional: false,
        };
    }
    if (typeName === "ZodDate") {
        return {
            schema: { type: "string", format: "date-time" },
            isOptional: false,
        };
    }
    if (typeName === "ZodRecord") {
        const valueSchema = def.valueType
            ? zodNodeToOpenApi(def.valueType, fieldName).schema
            : { type: "string" };
        const isMultilingual = !fieldName ||
            fieldName.toLowerCase().includes("name") ||
            fieldName.toLowerCase().includes("desc") ||
            fieldName.toLowerCase().includes("title");
        return {
            schema: {
                type: "object",
                additionalProperties: valueSchema,
                ...(isMultilingual
                    ? {
                        example: {
                            ar: "مثال بالعربية",
                            en: "Example in English",
                        },
                    }
                    : {}),
            },
            isOptional: false,
        };
    }
    return { schema: { type: "string" }, isOptional: false };
}
// Helper to format camelCase / snake_case into Title Case
function toTitleCase(str) {
    return str
        .replace(/([A-Z])/g, " $1")
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/\b\w/g, (c) => c.toUpperCase());
}
// Normalize path and convert Express `:param` into OpenAPI `{param}`
function normalizeOpenApiPath(fullPath) {
    const cleaned = ("/" + fullPath)
        .replace(/\/+/g, "/")
        .replace(/\/$/, "");
    const finalPath = cleaned || "/";
    return finalPath.replace(/:([a-zA-Z0-9_]+)/g, "{$1}");
}
// Derive tag name from path, e.g. `/api/sub_admin/products` -> `Sub Admin - Products`
function deriveTagFromPath(openApiPath) {
    const segments = openApiPath
        .split("/")
        .filter((s) => s && s !== "api" && !s.startsWith("{"));
    if (segments.length >= 2) {
        return `${toTitleCase(segments[0])} - ${toTitleCase(segments[1])}`;
    }
    if (segments.length === 1) {
        return toTitleCase(segments[0]);
    }
    return "General";
}
// Traverse Express Router stack and build OpenAPI paths object automatically
function extractPathsFromRouter(router, prefix = "/api", paths = {}) {
    if (!router || !Array.isArray(router.stack)) {
        return paths;
    }
    for (const layer of router.stack) {
        if (layer.route) {
            const routePath = layer.route.path || "";
            const openApiPath = normalizeOpenApiPath(`${prefix}/${routePath}`);
            const methods = Object.keys(layer.route.methods || {}).filter((m) => layer.route.methods[m] && m !== "_all");
            const routeStack = layer.route.stack || [];
            // Look for validate(zodSchema) middleware and catchAsync(controller) on this route
            let zodSchema = null;
            let controllerName = "";
            for (const subLayer of routeStack) {
                const fn = subLayer.handle;
                if (fn && fn.__zodSchema) {
                    zodSchema = fn.__zodSchema;
                }
                if (fn && fn.__controllerName) {
                    controllerName = fn.__controllerName;
                }
                else if (fn &&
                    fn.name &&
                    fn.name !== "handler" &&
                    fn.name !== "wrapped" &&
                    fn.name !== "<anonymous>") {
                    controllerName = fn.name;
                }
            }
            // Unwrap ZodEffects if root schema is wrapped
            let rootZod = zodSchema;
            while (rootZod && rootZod._def?.typeName === "ZodEffects") {
                rootZod = rootZod._def.schema;
            }
            const rootShape = rootZod && rootZod._def?.typeName === "ZodObject"
                ? typeof rootZod._def.shape === "function"
                    ? rootZod._def.shape()
                    : rootZod._def.shape
                : {};
            const bodyZod = rootShape?.body;
            const paramsZod = rootShape?.params;
            const queryZod = rootShape?.query;
            const parameters = [];
            const addedPathParams = new Set();
            // 1. Extract path parameters from Zod `params` schema
            if (paramsZod) {
                const convertedParams = zodNodeToOpenApi(paramsZod).schema;
                const props = convertedParams.properties || {};
                for (const [paramName, paramSchema] of Object.entries(props)) {
                    addedPathParams.add(paramName);
                    parameters.push({
                        in: "path",
                        name: paramName,
                        required: true,
                        schema: paramSchema,
                    });
                }
            }
            // Also ensure any `{param}` in the route path is documented even without a Zod params schema
            const pathParamMatches = openApiPath.match(/\{([a-zA-Z0-9_]+)\}/g) || [];
            for (const match of pathParamMatches) {
                const paramName = match.slice(1, -1);
                if (!addedPathParams.has(paramName)) {
                    parameters.push({
                        in: "path",
                        name: paramName,
                        required: true,
                        schema: { type: "string" },
                    });
                }
            }
            // 2. Extract query parameters from Zod `query` schema
            if (queryZod) {
                const convertedQuery = zodNodeToOpenApi(queryZod).schema;
                const props = convertedQuery.properties || {};
                const reqList = convertedQuery.required || [];
                for (const [queryName, querySchema] of Object.entries(props)) {
                    parameters.push({
                        in: "query",
                        name: queryName,
                        required: reqList.includes(queryName),
                        schema: querySchema,
                    });
                }
            }
            // 3. Extract requestBody from Zod `body` schema
            let requestBody = undefined;
            if (bodyZod) {
                const convertedBody = zodNodeToOpenApi(bodyZod).schema;
                const isUploadRoute = openApiPath.includes("/upload");
                requestBody = {
                    required: true,
                    content: {
                        "application/json": {
                            schema: convertedBody,
                        },
                        ...(isUploadRoute
                            ? {
                                "multipart/form-data": {
                                    schema: convertedBody,
                                },
                            }
                            : {}),
                    },
                };
            }
            const tag = deriveTagFromPath(openApiPath);
            if (!paths[openApiPath]) {
                paths[openApiPath] = {};
            }
            for (const method of methods) {
                const summary = controllerName
                    ? toTitleCase(controllerName)
                    : `${method.toUpperCase()} ${openApiPath}`;
                paths[openApiPath][method] = {
                    tags: [tag],
                    summary,
                    security: [{ bearerAuth: [] }, { subdomainHeader: [] }],
                    ...(parameters.length > 0 ? { parameters } : {}),
                    ...(requestBody && ["post", "put", "patch"].includes(method)
                        ? { requestBody }
                        : {}),
                    responses: {
                        200: {
                            description: "Successful operation",
                        },
                        201: {
                            description: "Created successfully",
                        },
                        400: {
                            description: "Validation / Bad Request Error",
                        },
                        401: {
                            description: "Unauthorized",
                        },
                        403: {
                            description: "Forbidden",
                        },
                        404: {
                            description: "Not Found",
                        },
                    },
                };
            }
        }
        else if (layer.handle && Array.isArray(layer.handle.stack)) {
            // Mounted Sub-Router
            const mountSegment = layer.__mountPath || layer.path || "";
            const nextPrefix = `${prefix}/${mountSegment}`.replace(/\/+/g, "/");
            extractPathsFromRouter(layer.handle, nextPrefix, paths);
        }
    }
    return paths;
}
const setupSwagger = (app, apiRouter) => {
    const autoPaths = apiRouter ? extractPathsFromRouter(apiRouter, "/api") : {};
    const options = {
        definition: {
            openapi: "3.0.0",
            info: {
                title: "WegoStores Multi-Tenancy API Documentation",
                version: "1.0.0",
                description: "API documentation automatically generated from Express Routes & Zod Validation Schemas.\n\n" +
                    "**Multi-Tenancy Guide:**\n" +
                    "- Enter your tenant subdomain in the **Authorize** popup under `subdomainHeader` (e.g. `ahmed` or `store1`).\n" +
                    "- Enter your JWT admin token in the `bearerAuth` field.\n" +
                    "- The API automatically routes your request to the tenant's wildcard schema.",
            },
            servers: [
                {
                    url: "/",
                    description: "Current Host (Relative URL - Recommended for https://wegostores.com)",
                },
                {
                    url: "https://wegostores.com",
                    description: "Production Server (WegoStores)",
                },
                {
                    url: "http://localhost:3001",
                    description: "Local Development Server",
                },
                {
                    url: "https://salesbcknd.systego.net",
                    description: "Alternate Production Server",
                },
            ],
            components: {
                securitySchemes: {
                    bearerAuth: {
                        type: "http",
                        scheme: "bearer",
                        bearerFormat: "JWT",
                        description: "JWT Bearer token for authentication",
                    },
                    subdomainHeader: {
                        type: "apiKey",
                        in: "header",
                        name: "x-subdomain",
                        description: "Tenant Subdomain (e.g. api-zara or zara)",
                    },
                },
            },
            security: [{ bearerAuth: [] }, { subdomainHeader: [] }],
            paths: autoPaths,
        },
        apis: [
            "./src/routes/**/*.ts",
            "./src/controllers/**/*.ts",
            "./dist/routes/**/*.js",
            "./dist/controllers/**/*.js",
        ],
    };
    const swaggerSpec = (0, swagger_jsdoc_1.default)(options);
    // Merge auto-detected Zod routes with any explicit JSDoc routes
    swaggerSpec.paths = {
        ...autoPaths,
        ...(swaggerSpec.paths || {}),
    };
    const swaggerUiOptions = {
        customSiteTitle: "WegoStores Multi-Tenancy API Docs",
        swaggerOptions: {
            persistAuthorization: true,
            displayRequestDuration: true,
            docExpansion: "none",
            filter: true,
            tryItOutEnabled: true,
        },
    };
    // 1. Raw OpenAPI JSON specification endpoints
    const serveSpecJson = (_req, res) => {
        res.setHeader("Content-Type", "application/json");
        res.json(swaggerSpec);
    };
    app.get("/docs-api/json", serveSpecJson);
    app.get("/api-docs/json", serveSpecJson);
    app.get("/docs/json", serveSpecJson);
    app.get("/swagger.json", serveSpecJson);
    app.get("/api/docs-api/json", serveSpecJson);
    app.get("/api/api-docs/json", serveSpecJson);
    // 2. Swagger UI mounted on /docs-api, /api-docs, /docs, /swagger
    const uiPaths = [
        "/docs-api",
        "/api-docs",
        "/docs",
        "/swagger",
        "/api/docs-api",
        "/api/api-docs",
        "/api/docs",
    ];
    for (const uiPath of uiPaths) {
        app.use(uiPath, swagger_ui_express_1.default.serve);
        app.get(uiPath, swagger_ui_express_1.default.setup(swaggerSpec, swaggerUiOptions));
    }
    console.log("📝 Swagger documentation is available at https://wegostores.com/docs-api");
};
exports.setupSwagger = setupSwagger;
