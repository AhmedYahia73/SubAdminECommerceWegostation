"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startDomainBackgroundSetup = startDomainBackgroundSetup;
exports.runPendingDomainsCheck = runPendingDomainsCheck;
exports.initPeriodicCustomDomainWorker = initPeriodicCustomDomainWorker;
const drizzle_orm_1 = require("drizzle-orm");
const centralDb_1 = require("../models/centralDb");
const users_1 = require("../models/central/users");
const pleskService_1 = require("./pleskService");
// Track active background jobs by domain name to prevent duplicate polling loops
const activeJobs = new Set();
/**
 * Runs background setup for a custom domain:
 * 1. Ensures the Plesk website exists pointing to httpdocs/public
 * 2. Polls DNS propagation with backoff (30s x 6, 2m x 9, 5m up to 60 attempts)
 * 3. Issues SSL automatically once DNS points to the server
 * 4. Updates central `users` record
 */
function startDomainBackgroundSetup(userId, domain, subdomain) {
    const cleanDomain = domain.trim().toLowerCase();
    if (!cleanDomain || !subdomain)
        return;
    if (activeJobs.has(cleanDomain)) {
        console.log(`[Background] Job already active for "${cleanDomain}"`);
        return;
    }
    activeJobs.add(cleanDomain);
    console.log(`🚀 [Background] Started custom domain setup for "${cleanDomain}" (subdomain: ${subdomain}, userId: ${userId})`);
    let attempt = 0;
    const maxAttempts = 60;
    let websiteCreated = false;
    const scheduleNext = () => {
        let delayMs;
        if (attempt <= 6) {
            delayMs = 30000;
        }
        else if (attempt <= 15) {
            delayMs = 120000;
        }
        else {
            delayMs = 300000;
        }
        setTimeout(tick, delayMs);
    };
    const finish = () => {
        activeJobs.delete(cleanDomain);
    };
    const tick = async () => {
        attempt++;
        try {
            // Stop if user removed or changed their custom domain while job was queued
            const [currentUser] = await centralDb_1.centralDb
                .select({
                id: users_1.users.id,
                custom_domain: users_1.users.custom_domain,
                custom_domain_status: users_1.users.custom_domain_status,
            })
                .from(users_1.users)
                .where((0, drizzle_orm_1.eq)(users_1.users.id, userId))
                .limit(1);
            if (!currentUser ||
                currentUser.custom_domain !== cleanDomain ||
                currentUser.custom_domain_status === "disabled") {
                finish();
                return;
            }
            // Step 1: Ensure Plesk website exists
            if (!websiteCreated) {
                try {
                    await (0, pleskService_1.createCustomDomainWebsite)(cleanDomain);
                    websiteCreated = true;
                    await centralDb_1.centralDb
                        .update(users_1.users)
                        .set({ custom_domain_status: "pending_dns" })
                        .where((0, drizzle_orm_1.eq)(users_1.users.id, userId));
                }
                catch (err) {
                    if (/already\s+exists?/i.test(err.message) || /reused/i.test(err.message)) {
                        websiteCreated = true;
                    }
                    else {
                        console.error(`❌ [Background] Website creation failed for "${cleanDomain}":`, err.message);
                        if (attempt < maxAttempts) {
                            scheduleNext();
                            return;
                        }
                        finish();
                        return;
                    }
                }
            }
            // Step 2: Check DNS propagation
            const dnsCheck = await (0, pleskService_1.verifyDomainDns)(cleanDomain);
            if (!dnsCheck.pointed) {
                if (attempt >= maxAttempts) {
                    console.warn(`⚠️ [Background] Max attempts (${maxAttempts}) reached for "${cleanDomain}". Stopping.`);
                    finish();
                    return;
                }
                scheduleNext();
                return;
            }
            console.log(`✅ [Background] DNS for "${cleanDomain}" is pointing to ${dnsCheck.expectedIp}!`);
            // Step 3: Issue SSL
            console.log(`🔐 [Background] Issuing SSL for "${cleanDomain}"...`);
            try {
                await (0, pleskService_1.installDomainSsl)(cleanDomain);
                console.log(`🎉 [Background] SSL installed for "${cleanDomain}"!`);
                await centralDb_1.centralDb
                    .update(users_1.users)
                    .set({
                    custom_domain_status: "active",
                    custom_domain_ssl: true,
                    custom_domain_verified_at: new Date(),
                })
                    .where((0, drizzle_orm_1.eq)(users_1.users.id, userId));
            }
            catch (sslErr) {
                console.error(`❌ [Background] SSL failed for "${cleanDomain}":`, sslErr.message);
                if (attempt < maxAttempts) {
                    scheduleNext();
                    return;
                }
            }
            finish();
        }
        catch (err) {
            console.warn(`[Background] Tick error for "${cleanDomain}":`, err.message);
            if (attempt < maxAttempts) {
                scheduleNext();
            }
            else {
                finish();
            }
        }
    };
    setTimeout(tick, 3000);
}
/**
 * Scans central `users` for pending/unsecured custom domains and resumes setup.
 */
async function runPendingDomainsCheck() {
    try {
        const pendingUsers = await centralDb_1.centralDb
            .select({
            id: users_1.users.id,
            subdomain: users_1.users.subdomain,
            custom_domain: users_1.users.custom_domain,
        })
            .from(users_1.users)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.isNotNull)(users_1.users.custom_domain), (0, drizzle_orm_1.ne)(users_1.users.custom_domain, ""), (0, drizzle_orm_1.or)((0, drizzle_orm_1.eq)(users_1.users.custom_domain_status, "pending_dns"), (0, drizzle_orm_1.eq)(users_1.users.custom_domain_status, "failed"), (0, drizzle_orm_1.eq)(users_1.users.custom_domain_ssl, false)), (0, drizzle_orm_1.ne)(users_1.users.custom_domain_status, "disabled")));
        if (pendingUsers.length === 0)
            return;
        console.log(`[Background Scanner] Found ${pendingUsers.length} pending custom domain(s)`);
        for (const user of pendingUsers) {
            if (user.custom_domain && !activeJobs.has(user.custom_domain)) {
                startDomainBackgroundSetup(user.id, user.custom_domain, user.subdomain);
            }
        }
    }
    catch (err) {
        console.warn("[Background Scanner] Failed to scan pending domains:", err.message);
    }
}
/**
 * Initializes periodic custom domain background worker on server startup.
 */
function initPeriodicCustomDomainWorker() {
    setTimeout(() => {
        runPendingDomainsCheck().catch(() => { });
    }, 60000);
    setInterval(() => {
        runPendingDomainsCheck().catch(() => { });
    }, 15 * 60000);
    console.log("🕒 [Background Worker] Custom Domain auto-setup worker initialized.");
}
