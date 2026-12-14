import "server-only";
import { NO_REAL_SMS_PROVIDER, PRODUCTION_SMS_PROVIDERS, serverEnv } from "../env";
import { ConsoleSmsProvider } from "./console";
import { UbillSmsProvider } from "./ubill";
import type { SmsProvider } from "./types";

export type { SmsProvider, SmsSendOptions } from "./types";
export { ConsoleSmsProvider } from "./console";
export { UbillSmsProvider } from "./ubill";

export const SMS_PROVIDERS = ["console", "ubill"] as const;
export type SmsProviderName = (typeof SMS_PROVIDERS)[number];

/**
 * Picks the provider by name. In production an unset provider throws, so a
 * misconfigured deployment fails loudly instead of dropping codes. Before a real
 * provider exists, production may opt in to "console" explicitly
 * (SMS_PROVIDER=console, D-41): codes and reminders are only written to the
 * Vercel log, nothing is sent, and an ALERT line says so. "ubill" needs
 * UBILL_API_KEY and UBILL_BRAND_ID; a missing one throws when the first SMS is
 * sent (the caller reports sms_failed), never at site start.
 */
export function createSmsProvider(
  name: SmsProviderName | undefined,
  nodeEnv: string | undefined,
  config: { ubillApiKey?: string; ubillBrandId?: number } = {},
): SmsProvider {
  if (nodeEnv === "production" && !name) {
    throw new Error(NO_REAL_SMS_PROVIDER);
  }
  if (nodeEnv === "production" && !PRODUCTION_SMS_PROVIDERS.includes(name ?? "")) {
    console.error(
      "ALERT: SMS_PROVIDER=console in production: codes and reminders are only logged, not sent",
    );
  }
  switch (name ?? "console") {
    case "console":
      return new ConsoleSmsProvider();
    case "ubill":
      if (!config.ubillApiKey || !config.ubillBrandId) {
        throw new Error("SMS_PROVIDER=ubill needs UBILL_API_KEY and UBILL_BRAND_ID");
      }
      return new UbillSmsProvider(config.ubillApiKey, config.ubillBrandId);
  }
}

let cached: SmsProvider | undefined;

export function getSmsProvider(): SmsProvider {
  const env = serverEnv();
  cached ??= createSmsProvider(env.SMS_PROVIDER, process.env.NODE_ENV, {
    ubillApiKey: env.UBILL_API_KEY,
    ubillBrandId: env.UBILL_BRAND_ID,
  });
  return cached;
}
