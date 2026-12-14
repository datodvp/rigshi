import { describe, expect, it, vi } from "vitest";
import { UBILL_SEND_URL, UbillSmsProvider } from "./ubill";

function fakeFetch(status: number, body: unknown) {
  return vi.fn<typeof fetch>(async () =>
    typeof body === "string"
      ? new Response(body, { status })
      : new Response(JSON.stringify(body), {
          status,
          headers: { "Content-Type": "application/json" },
        }),
  );
}

describe("UbillSmsProvider", () => {
  it("posts one number without +, the brand id, the text and the key header", async () => {
    const fetchImpl = fakeFetch(200, { statusID: 0, smsID: 111, message: "SMS Sent" });
    await new UbillSmsProvider("secret-key", 7, fetchImpl).send("+995555123456", "Hello");

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(UBILL_SEND_URL);
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({ key: "secret-key", "Content-Type": "application/json" });
    expect(JSON.parse(String(init?.body))).toEqual({
      brandID: 7,
      numbers: ["995555123456"],
      text: "Hello",
      stopList: false,
    });
  });

  it("flags login codes with otp: true", async () => {
    const fetchImpl = fakeFetch(200, { statusID: 0, smsID: 5 });
    await new UbillSmsProvider("k", 1, fetchImpl).send("+995555123456", "code", { otp: true });
    expect(JSON.parse(String(fetchImpl.mock.calls[0][1]?.body))).toMatchObject({ otp: true });
  });

  it("throws with the status name, never the key, number or text", async () => {
    const fetchImpl = fakeFetch(200, { statusID: 40, message: "Not enough SMS" });
    const send = new UbillSmsProvider("secret-key", 1, fetchImpl).send("+995555123456", "1234");
    await expect(send).rejects.toThrow("ubill: send failed (HTTP 200, statusID 40 not_enough_sms)");
    const message = await send.catch((e: Error) => e.message);
    expect(message).not.toMatch(/secret-key|555123456|1234/);
  });

  it("throws on the OTP limit, an HTTP error, a non-JSON body and a missing smsID", async () => {
    const cases: [number, unknown, RegExp][] = [
      [429, { statusID: 47, smsID: null }, /HTTP 429, statusID 47 otp_limit/],
      [401, { statusID: 99, message: "Unauthorized" }, /HTTP 401, statusID 99 general_error/],
      [524, "<html>timeout</html>", /HTTP 524, statusID - no_status/],
      [200, { statusID: 0 }, /HTTP 200, statusID 0 unknown/],
    ];
    for (const [status, body, pattern] of cases) {
      const send = new UbillSmsProvider("k", 1, fakeFetch(status, body)).send("+995555123456", "x");
      await expect(send).rejects.toThrow(pattern);
    }
  });

  it("reports network failures and timeouts without details", async () => {
    const network = vi.fn<typeof fetch>(async () => {
      throw new TypeError("fetch failed: getaddrinfo api.ubill.dev");
    });
    await expect(new UbillSmsProvider("k", 1, network).send("+995555123456", "x")).rejects.toThrow(
      /^ubill: network error$/,
    );

    const timeout = vi.fn<typeof fetch>(async () => {
      throw new DOMException("The operation timed out.", "TimeoutError");
    });
    await expect(new UbillSmsProvider("k", 1, timeout).send("+995555123456", "x")).rejects.toThrow(
      /^ubill: timeout$/,
    );
  });

  it("refuses a malformed number before calling uBill", async () => {
    const fetchImpl = fakeFetch(200, { statusID: 0, smsID: 1 });
    await expect(new UbillSmsProvider("k", 1, fetchImpl).send("+99 5", "x")).rejects.toThrow(
      "ubill: invalid recipient number",
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
