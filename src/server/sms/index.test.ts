import { afterEach, describe, expect, it, vi } from "vitest";
import { ConsoleSmsProvider, createSmsProvider } from "./index";

afterEach(() => vi.restoreAllMocks());

describe("createSmsProvider", () => {
  it("defaults to the console provider outside production", () => {
    expect(createSmsProvider(undefined, "development")).toBeInstanceOf(ConsoleSmsProvider);
    expect(createSmsProvider(undefined, "test")).toBeInstanceOf(ConsoleSmsProvider);
    expect(createSmsProvider("console", "development")).toBeInstanceOf(ConsoleSmsProvider);
  });

  it("refuses to run without a provider in production", () => {
    expect(() => createSmsProvider(undefined, "production")).toThrow(
      /no real SMS provider configured/,
    );
  });

  it("allows console in production only when set explicitly, with an ALERT (D-41)", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(createSmsProvider("console", "production")).toBeInstanceOf(ConsoleSmsProvider);
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/^ALERT: SMS_PROVIDER=console/));
    error.mockRestore();
  });
});

describe("ConsoleSmsProvider", () => {
  it("logs the recipient and text with console.info", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await new ConsoleSmsProvider().send("+995555123456", "Demo: თქვენი კოდია 1234");
    expect(info).toHaveBeenCalledWith("[SMS to +995555123456] Demo: თქვენი კოდია 1234");
  });
});
