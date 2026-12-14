import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { OTP_SMS_MAX_CHARS, generateOtpCode, hashOtpCode, isOtpCode, otpSmsText } from "./otp-code";

const SECRET = "x".repeat(32);

describe("generateOtpCode", () => {
  it("always returns exactly 4 digits, including leading zeros", () => {
    for (let i = 0; i < 2000; i++) expect(generateOtpCode()).toMatch(/^\d{4}$/);
    expect(generateOtpCode(() => 7)).toBe("0007");
    expect(generateOtpCode(() => 0)).toBe("0000");
    expect(generateOtpCode(() => 9999)).toBe("9999");
  });

  it("asks the random source for the full 0000-9999 range", () => {
    let seen: [number, number] | undefined;
    generateOtpCode((min, max) => {
      seen = [min, max];
      return 1234;
    });
    expect(seen).toEqual([0, 10_000]);
  });
});

describe("isOtpCode", () => {
  it("accepts 4 ASCII digits only", () => {
    expect(isOtpCode("0123")).toBe(true);
    expect(isOtpCode("123")).toBe(false);
    expect(isOtpCode("12345")).toBe(false);
    expect(isOtpCode("12a4")).toBe(false);
    expect(isOtpCode(" 1234")).toBe(false);
    expect(isOtpCode("١٢٣٤")).toBe(false);
  });
});

describe("hashOtpCode", () => {
  it("is HMAC-SHA256(secret, phone:code) in hex", () => {
    const expected = createHmac("sha256", SECRET).update("+995555123456:1234").digest("hex");
    expect(hashOtpCode(SECRET, "+995555123456", "1234")).toBe(expected);
    expect(expected).toMatch(/^[0-9a-f]{64}$/);
  });

  it("binds the code to the phone and the secret", () => {
    const base = hashOtpCode(SECRET, "+995555123456", "1234");
    expect(hashOtpCode(SECRET, "+995555123457", "1234")).not.toBe(base);
    expect(hashOtpCode(SECRET, "+995555123456", "1235")).not.toBe(base);
    expect(hashOtpCode("y".repeat(32), "+995555123456", "1234")).not.toBe(base);
  });
});

describe("otpSmsText", () => {
  it("writes the code in English with the shop name in front", () => {
    expect(otpSmsText("Madmen", "0420")).toBe("Madmen: your code is 0420");
  });

  it("writes a Georgian shop name in Latin letters (plain GSM-7)", () => {
    expect(otpSmsText("მადმენი", "0420")).toBe("madmeni: your code is 0420");
  });

  it("stays short with a long shop name and drops emoji and link characters", () => {
    const text = otpSmsText("ძალიან გრძელი სახელი ".repeat(10), "1234");
    expect(text.length).toBeLessThanOrEqual(OTP_SMS_MAX_CHARS);
    expect(text).toMatch(/^[a-z ]+: your code is 1234$/);
    expect(otpSmsText("evil.ge 💈", "1234")).toBe("evil ge: your code is 1234");
  });

  it("falls back to just the text when the name is blank", () => {
    expect(otpSmsText("   ", "1234")).toBe("Your code is 1234");
    expect(otpSmsText("✂️💈", "1234")).toBe("Your code is 1234");
  });
});
