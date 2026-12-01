import { and, eq, isNotNull, ne, or } from "drizzle-orm";
import { centralDb } from "../models/centralDb";
import { users } from "../models/central/users";
import {
  createCustomDomainWebsite,
  installDomainSsl,
  verifyDomainDns,
} from "./pleskService";

// Track active background jobs by domain name to prevent duplicate polling loops
const activeJobs = new Set<string>();

/**
 * Runs background setup for a custom domain:
 * 1. Ensures the Plesk website exists pointing to httpdocs/public
 * 2. Polls DNS propagation with backoff (30s x 6, 2m x 9, 5m up to 60 attempts)
 * 3. Issues SSL automatically once DNS points to the server
 * 4. Updates central `users` record
 */
export function startDomainBackgroundSetup(
  userId: string,
  domain: string,
  subdomain: string
): void {
  const cleanDomain = domain.trim().toLowerCase();
  if (!cleanDomain || !subdomain) return;

  if (activeJobs.has(cleanDomain)) {
    console.log(`[Background] Job already active for "${cleanDomain}"`);
    return;
  }

  activeJobs.add(cleanDomain);
  console.log(
    `🚀 [Background] Started custom domain setup for "${cleanDomain}" (subdomain: ${subdomain}, userId: ${userId})`
  );

  let attempt = 0;
  const maxAttempts = 60;
  let websiteCreated = false;

  const scheduleNext = () => {
    let delayMs: number;
    if (attempt <= 6) {
      delayMs = 30_000;
    } else if (attempt <= 15) {
      delayMs = 120_000;
    } else {
      delayMs = 300_000;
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
      const [currentUser] = await centralDb
        .select({
          id: users.id,
          custom_domain: users.custom_domain,
          custom_domain_status: users.custom_domain_status,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      if (
        !currentUser ||
        currentUser.custom_domain !== cleanDomain ||
        currentUser.custom_domain_status === "disabled"
      ) {
        finish();
        return;
      }

      // Step 1: Ensure Plesk website exists
      if (!websiteCreated) {
        try {
          await createCustomDomainWebsite(cleanDomain);
          websiteCreated = true;

          await centralDb
            .update(users)
            .set({ custom_domain_status: "pending_dns" })
            .where(eq(users.id, userId));
        } catch (err: any) {
          if (/already\s+exists?/i.test(err.message) || /reused/i.test(err.message)) {
            websiteCreated = true;
          } else {
            console.error(
              `❌ [Background] Website creation failed for "${cleanDomain}":`,
              err.message
            );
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
      const dnsCheck = await verifyDomainDns(cleanDomain);
      if (!dnsCheck.pointed) {
        if (attempt >= maxAttempts) {
          console.warn(
            `⚠️ [Background] Max attempts (${maxAttempts}) reached for "${cleanDomain}". Stopping.`
          );
          finish();
          return;
        }
        scheduleNext();
        return;
      }

      console.log(
        `✅ [Background] DNS for "${cleanDomain}" is pointing to ${dnsCheck.expectedIp}!`
      );

      // Step 3: Issue SSL
      console.log(`🔐 [Background] Issuing SSL for "${cleanDomain}"...`);
      try {
        await installDomainSsl(cleanDomain);
        console.log(`🎉 [Background] SSL installed for "${cleanDomain}"!`);

        await centralDb
          .update(users)
          .set({
            custom_domain_status: "active",
            custom_domain_ssl: true,
            custom_domain_verified_at: new Date(),
          })
          .where(eq(users.id, userId));
      } catch (sslErr: any) {
        console.error(
          `❌ [Background] SSL failed for "${cleanDomain}":`,
          sslErr.message
        );
        if (attempt < maxAttempts) {
          scheduleNext();
          return;
        }
      }

      finish();
    } catch (err: any) {
      console.warn(`[Background] Tick error for "${cleanDomain}":`, err.message);
      if (attempt < maxAttempts) {
        scheduleNext();
      } else {
        finish();
      }
    }
  };

  setTimeout(tick, 3_000);
}

/**
 * Scans central `users` for pending/unsecured custom domains and resumes setup.
 */
export async function runPendingDomainsCheck(): Promise<void> {
  try {
    const pendingUsers = await centralDb
      .select({
        id: users.id,
        subdomain: users.subdomain,
        custom_domain: users.custom_domain,
      })
      .from(users)
      .where(
        and(
          isNotNull(users.custom_domain),
          ne(users.custom_domain, ""),
          or(
            eq(users.custom_domain_status, "pending_dns"),
            eq(users.custom_domain_status, "failed"),
            eq(users.custom_domain_ssl, false)
          ),
          ne(users.custom_domain_status, "disabled")
        )
      );

    if (pendingUsers.length === 0) return;

    console.log(
      `[Background Scanner] Found ${pendingUsers.length} pending custom domain(s)`
    );

    for (const user of pendingUsers) {
      if (user.custom_domain && !activeJobs.has(user.custom_domain)) {
        startDomainBackgroundSetup(user.id, user.custom_domain, user.subdomain);
      }
    }
  } catch (err: any) {
    console.warn("[Background Scanner] Failed to scan pending domains:", err.message);
  }
}

/**
 * Initializes periodic custom domain background worker on server startup.
 */
export function initPeriodicCustomDomainWorker(): void {
  setTimeout(() => {
    runPendingDomainsCheck().catch(() => {});
  }, 60_000);

  setInterval(() => {
    runPendingDomainsCheck().catch(() => {});
  }, 15 * 60_000);

  console.log("🕒 [Background Worker] Custom Domain auto-setup worker initialized.");
}
