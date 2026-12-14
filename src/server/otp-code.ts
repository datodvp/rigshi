import "server-only";
import { createHmac, randomInt } from "node:crypto";
import { smsName } from "@/core/reminders/text";

/** Well inside one GSM-7 SMS (160): the code SMS is short on purpose. */
export const OTP_SMS_MAX_CHARS = 70;

const CODE_RE = /^[0-9]{4}$/;

/** A uniformly random 4-digit code, "0000"–"9999". */
export function generateOtpCode(random: (min: number, max: number) => number = randomInt): string {
  return String(random(0, 10_000)).padStart(4, "0");
}

export function isOtpCode(value: string): boolean {
  return CODE_RE.test(value);
}

/** HMAC-SHA256(secret, phone + ":" + code), hex. Only this is stored. */
export function hashOtpCode(secret: string, phone: string, code: string): string {
  return createHmac("sha256", secret).update(`${phone}:${code}`).digest("hex");
}

/**
 * The login code SMS, English only (D-49): "<Shop>: your code is 1234".
 * The shop name is written in Latin letters (smsName) so the SMS stays GSM-7,
 * and cut so the whole text stays within OTP_SMS_MAX_CHARS.
 */
export function otpSmsText(shopName: string, code: string): string {
  const body = `your code is ${code}`;
  const name = smsName(shopName);
  if (!name) return `Your code is ${code}`;
  const room = OTP_SMS_MAX_CHARS - body.length - 2; // ": "
  const short = name.slice(0, room).trim();
  return short ? `${short}: ${body}` : `Your code is ${code}`;
}
