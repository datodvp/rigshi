import "server-only";
import type { SmsProvider, SmsSendOptions } from "./types";

export const UBILL_SEND_URL = "https://api.ubill.dev/v1/sms/send";
const TIMEOUT_MS = 10_000;

/** uBill statusID meanings for /v1/sms/send (https://ubill.ge/api-docs). */
const UBILL_STATUS: Record<number, string> = {
  10: "brand_not_found",
  20: "numbers_not_found",
  30: "empty_text",
  40: "not_enough_sms",
  47: "otp_limit",
  50: "no_valid_numbers",
  60: "bad_send_time",
  90: "json_error",
  99: "general_error",
};

/**
 * Georgian SMS provider uBill (docs/features/sms-ubill.md). One POST per
 * message to /v1/sms/send with the company API key in the `key` header and
 * the approved sender name's numeric brandID. Numbers go without "+"
 * ("995555123456"). Login codes are flagged `otp: true` (uBill applies its
 * own per-number OTP protection, status 47). `stopList: false`: these are
 * service messages, so the marketing stop list must not swallow them.
 *
 * statusID 0 + smsID means accepted by uBill, not yet delivered to the phone.
 * Anything else throws (the callers turn that into "sms_failed" or a skipped
 * reminder). Error messages never contain the key, the number or the text.
 */
export class UbillSmsProvider implements SmsProvider {
  constructor(
    private readonly apiKey: string,
    private readonly brandId: number,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(to: string, text: string, options: SmsSendOptions = {}): Promise<void> {
    const number = to.replace(/^\+/, "");
    if (!/^\d{8,15}$/.test(number)) throw new Error("ubill: invalid recipient number");

    let response: Response;
    try {
      response = await this.fetchImpl(UBILL_SEND_URL, {
        method: "POST",
        headers: { key: this.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          brandID: this.brandId,
          numbers: [number],
          text,
          stopList: false,
          ...(options.otp ? { otp: true } : {}),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
    } catch (e) {
      const reason = e instanceof Error && e.name === "TimeoutError" ? "timeout" : "network error";
      throw new Error(`ubill: ${reason}`);
    }

    const body = await readJson(response);

    const statusId = Number(body.statusID ?? NaN);
    if (response.ok && statusId === 0 && body.smsID != null) return;

    const name = Number.isFinite(statusId) ? (UBILL_STATUS[statusId] ?? "unknown") : "no_status";
    throw new Error(
      `ubill: send failed (HTTP ${response.status}, statusID ${Number.isFinite(statusId) ? statusId : "-"} ${name})`,
    );
  }
}

/** The JSON body, or {} when it is not JSON (e.g. a proxy error page). */
async function readJson(response: Response): Promise<{ statusID?: unknown; smsID?: unknown }> {
  try {
    const value: unknown = await response.json();
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}
