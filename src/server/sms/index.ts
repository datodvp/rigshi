import "server-only";
import { NO_REAL_SMS_PROVIDER, PRODUCTION_SMS_PROVIDERS, serverEnv } from "../env";
import { ConsoleSmsProvider } from "./console";
import type { SmsProvider } from "./types";

export type { SmsProvider } from "./types";
export { ConsoleSmsProvider } from "./console";

export const SMS_PROVIDERS = ["console"] as const;
export type SmsProviderName = (typeof SMS_PROVIDERS)[number];

/**
 * Picks the provider by name. In production an unset provider throws, so a
 * misconfigured deployment fails loudly instead of dropping codes. Before a real
 * provider exists, production may opt in to "console" explicitly
 * (SMS_PROVIDER=console, D-41): codes and reminders are only written to the
 * Vercel log, nothing is sent, and an ALERT line says so.
 */
export function createSmsProvider(
  name: SmsProviderName | undefined,
  nodeEnv: string | undefined,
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
  }
}

let cached: SmsProvider | undefined;

export function getSmsProvider(): SmsProvider {
  cached ??= createSmsProvider(serverEnv().SMS_PROVIDER, process.env.NODE_ENV);
  return cached;
}
