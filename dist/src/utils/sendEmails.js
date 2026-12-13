"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendPasswordResetCodeEmail = exports.sendPackageUpgradeEmail = exports.sendEmail = exports.sendTestSmtpEmail = void 0;
const nodemailer_1 = __importDefault(require("nodemailer"));
const schema_1 = require("../models/schema");
const tenantDb_1 = require("../models/tenantDb");
function escapeHtml(value) {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
function createTransporterFromConfig(config) {
    const encryption = (config.mail_encryption || "ssl").trim().toLowerCase();
    const port = Number(config.mail_port);
    const secure = encryption === "ssl" || (encryption !== "tls" && encryption !== "none" && port === 465);
    const transportOptions = {
        host: config.mail_host,
        port,
        secure,
        auth: {
            user: config.mail_username,
            pass: config.mail_password,
        },
    };
    if (encryption === "tls") {
        transportOptions.requireTLS = true;
    }
    else if (encryption === "none") {
        transportOptions.ignoreTLS = true;
    }
    const fromAddress = config.mail_from_address || config.mail_username;
    const fromName = config.mail_from_name || "WegoStores";
    return {
        transporter: nodemailer_1.default.createTransport(transportOptions),
        from: `"${fromName}" <${fromAddress}>`,
    };
}
async function resolveSmtpTransport(context) {
    let tenantDb = context?.db;
    if (!tenantDb && context?.subdomain) {
        tenantDb = await (0, tenantDb_1.getTenantDb)(context.subdomain);
    }
    if (tenantDb) {
        const [row] = await tenantDb.select().from(schema_1.smtp).limit(1);
        if (row) {
            return createTransporterFromConfig(row);
        }
    }
    if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
        return createTransporterFromConfig({
            mail_host: process.env.MAIL_HOST || "smtp.gmail.com",
            mail_port: Number(process.env.MAIL_PORT || 465),
            mail_username: process.env.EMAIL_USER,
            mail_password: process.env.EMAIL_PASS,
            mail_encryption: process.env.MAIL_ENCRYPTION || "ssl",
            mail_from_address: process.env.MAIL_FROM_ADDRESS || process.env.EMAIL_USER,
            mail_from_name: process.env.EMAIL_FROM_NAME || process.env.MAIL_FROM_NAME || "WegoStores",
        });
    }
    throw new Error("SMTP settings are not configured for this store");
}
const sendTestSmtpEmail = async (config, to) => {
    const { transporter, from } = createTransporterFromConfig(config);
    await transporter.verify();
    return transporter.sendMail({
        from,
        to,
        subject: "SMTP Configuration Test",
        text: "This is a test email confirming your SMTP configuration is working properly.",
        html: `<div style="font-family: Arial, sans-serif; padding: 20px; color: #111827;">
      <h2 style="margin: 0 0 12px;">SMTP Configuration Test</h2>
      <p style="margin: 0; font-size: 14px; color: #374151;">
        This is a test email confirming your SMTP configuration is working properly.
      </p>
    </div>`,
    });
};
exports.sendTestSmtpEmail = sendTestSmtpEmail;
const sendEmail = async (to, subject, text, context) => {
    try {
        const { transporter, from } = await resolveSmtpTransport(context);
        const info = await transporter.sendMail({
            from,
            to,
            subject,
            text,
            html: `<div style="font-family: Arial; direction: rtl; padding: 20px;">
        <h2>كود التحقق</h2>
        <p style="font-size: 24px; font-weight: bold;">${escapeHtml(text)}</p>
      </div>`,
        });
        return info;
    }
    catch (err) {
        console.error("Error:", err.message);
        throw err;
    }
};
exports.sendEmail = sendEmail;
const sendPackageUpgradeEmail = async ({ to, userName, subdomain, orders, ordersTo, db, }) => {
    const { transporter, from } = await resolveSmtpTransport({ db, subdomain });
    const safeName = escapeHtml(userName);
    const safeSubdomain = escapeHtml(subdomain);
    const subject = "تنبيه هام: وصلت إلى الحد الأقصى للطلبات — يرجى ترقية باقتك";
    const text = [
        `مرحباً ${userName}،`,
        `نود إعلامك بأن متجرك (${subdomain}) قد وصل إلى الحد الأقصى المسموح به للطلبات في باقتك الحالية (${orders} من ${ordersTo} طلب).`,
        "لضمان استمرار استقبال طلبات عملائك دون أي انقطاع، يرجى ترقية باقتك الحالية إلى باقة أعلى.",
        "مع تحيات فريق WegoStores",
    ].join("\n");
    const html = `
  <div style="margin:0;padding:24px;background-color:#f4f6f9;font-family:'Segoe UI',Tahoma,Arial,sans-serif;direction:rtl;text-align:right;color:#1f2937;">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;box-shadow:0 4px 12px rgba(0,0,0,0.05);">
      <div style="background:linear-gradient(135deg,#1d4ed8,#2563eb);padding:24px 28px;color:#ffffff;">
        <h1 style="margin:0;font-size:20px;font-weight:700;">تنبيه استهلاك الباقة — WegoStores</h1>
        <p style="margin:6px 0 0;font-size:13px;opacity:0.9;">إشعار مهم بخصوص حد الطلبات في متجرك</p>
      </div>
      <div style="padding:28px;">
        <p style="margin:0 0 14px;font-size:16px;font-weight:600;">مرحباً ${safeName}،</p>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.8;color:#374151;">
          نود إعلامك بأن متجرك قد وصل إلى <strong>الحد الأقصى للطلبات</strong> المتاح ضمن باقتك الحالية.
          لضمان استمرار عمل متجرك واستقبال طلبات عملائك بسلاسة دون انقطاع، نرجو منك <strong>ترقية الباقة (Upgrade Package)</strong> إلى باقة أكبر.
        </p>
        <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:16px 18px;margin:18px 0;">
          <table style="width:100%;border-collapse:collapse;font-size:14px;">
            <tr>
              <td style="padding:6px 0;color:#6b7280;">النطاق الفرعي (Subdomain):</td>
              <td style="padding:6px 0;font-weight:600;text-align:left;direction:ltr;">${safeSubdomain}</td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:#6b7280;">عدد الطلبات المنفذة:</td>
              <td style="padding:6px 0;font-weight:700;color:#dc2626;text-align:left;">${orders}</td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:#6b7280;">الحد الأقصى للباقة الحالية:</td>
              <td style="padding:6px 0;font-weight:700;color:#111827;text-align:left;">${ordersTo}</td>
            </tr>
          </table>
        </div>
        <p style="margin:18px 0 0;font-size:13px;line-height:1.7;color:#4b5563;">
          يمكنك طلب ترقية الباقة الآن من خلال لوحة التحكم أو بالتواصل مع فريق الدعم الفني لمساعدتك فوراً.
        </p>
      </div>
      <div style="background:#f9fafb;padding:14px 28px;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280;text-align:center;">
        مع أطيب التحيات، فريق WegoStores
      </div>
    </div>
  </div>`;
    const info = await transporter.sendMail({
        from,
        to,
        subject,
        text,
        html,
    });
    return info;
};
exports.sendPackageUpgradeEmail = sendPackageUpgradeEmail;
const sendPasswordResetCodeEmail = async ({ to, userName, code, db, subdomain, }) => {
    const { transporter, from } = await resolveSmtpTransport({ db, subdomain });
    const safeName = escapeHtml(userName);
    const safeCode = escapeHtml(code);
    const subject = "كود إعادة تعيين كلمة المرور — WegoStores | Password Reset Code";
    const text = [
        `مرحباً ${userName}،`,
        "لقد تلقينا طلباً لإعادة تعيين كلمة المرور الخاصة بحسابك.",
        `كود التحقق: ${code}`,
        "إذا لم تطلب إعادة تعيين كلمة المرور، يمكنك تجاهل هذه الرسالة.",
        `Hello ${userName}, your password reset code is: ${code}`,
    ].join("\n");
    const html = `
  <div style="margin:0;padding:32px 16px;background-color:#f3f4f6;font-family:'Segoe UI',Tahoma,Arial,sans-serif;color:#111827;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;box-shadow:0 10px 25px rgba(15,23,42,0.06);">
      <div style="background:linear-gradient(135deg,#1e3a8a 0%,#2563eb 100%);padding:28px 32px;text-align:center;color:#ffffff;">
        <div style="display:inline-block;background:rgba(255,255,255,0.16);padding:6px 14px;border-radius:999px;font-size:12px;font-weight:600;letter-spacing:0.6px;margin-bottom:10px;">
          WEGOSTORES
        </div>
        <h1 style="margin:0;font-size:22px;font-weight:700;line-height:1.4;">إعادة تعيين كلمة المرور</h1>
        <p style="margin:6px 0 0;font-size:13px;opacity:0.9;">Password Reset Verification</p>
      </div>

      <div style="padding:32px;direction:rtl;text-align:right;">
        <p style="margin:0 0 12px;font-size:16px;font-weight:600;color:#111827;">مرحباً ${safeName}،</p>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.8;color:#4b5563;">
          لقد تلقينا طلباً لإعادة تعيين كلمة المرور الخاصة بحسابك. استخدم كود التحقق التالي لإكمال العملية:
        </p>

        <div style="background:#f8fafc;border:2px dashed #93c5fd;border-radius:12px;padding:22px 16px;text-align:center;margin:0 0 24px;">
          <div style="font-size:12px;color:#64748b;margin-bottom:8px;font-weight:600;">
            كود إعادة تعيين كلمة المرور (Reset Code)
          </div>
          <div style="font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:800;letter-spacing:10px;color:#1e40af;direction:ltr;padding-left:10px;">
            ${safeCode}
          </div>
        </div>

        <div style="background:#fffbeb;border-right:4px solid #f59e0b;border-radius:6px;padding:12px 14px;font-size:12.5px;line-height:1.7;color:#92400e;">
          <strong>تنبيه أمني:</strong> لا تشارك هذا الكود مع أي شخص. إذا لم تطلب تغيير كلمة المرور، يمكنك تجاهل هذه الرسالة بأمان.
        </div>
      </div>

      <div style="background:#f9fafb;padding:16px 32px;border-top:1px solid #e5e7eb;text-align:center;font-size:12px;color:#6b7280;">
        © ${new Date().getFullYear()} WegoStores — جميع الحقوق محفوظة
      </div>
    </div>
  </div>`;
    return transporter.sendMail({
        from,
        to,
        subject,
        text,
        html,
    });
};
exports.sendPasswordResetCodeEmail = sendPasswordResetCodeEmail;
