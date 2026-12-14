import { describe, expect, it } from "vitest";
import { classifyHost, routeHostMatches } from "./hosts";

describe("classifyHost", () => {
  const root = "rigshi.ge";

  it("routes platform hosts", () => {
    expect(classifyHost("rigshi.ge", root)).toEqual({ kind: "app" });
    expect(classifyHost("RIGSHI.ge.", root)).toEqual({ kind: "app" });
    expect(classifyHost("www.rigshi.ge", root)).toEqual({ kind: "www" });
    expect(classifyHost("ADMIN.rigshi.ge.", root)).toEqual({ kind: "admin" });
  });

  it("routes shop subdomains by slug", () => {
    expect(classifyHost("madmen.rigshi.ge", root)).toEqual({
      kind: "site",
      lookup: { slug: "madmen" },
    });
    // app. is no platform host any more (D-42): it is the reserved slug "app" (404).
    expect(classifyHost("app.rigshi.ge", root)).toEqual({ kind: "site", lookup: { slug: "app" } });
    expect(classifyHost("a.b.rigshi.ge", root)).toEqual({ kind: "site", lookup: { slug: "" } });
  });

  it("routes custom domains, ignoring www and port", () => {
    expect(classifyHost("www.Madmen.ge:443", root)).toEqual({
      kind: "site",
      lookup: { domain: "madmen.ge" },
    });
  });

  it("works with localhost in development", () => {
    expect(classifyHost("localhost:3000", "localhost")).toEqual({ kind: "app" });
    expect(classifyHost("demo.localhost:3000", "localhost")).toEqual({
      kind: "site",
      lookup: { slug: "demo" },
    });
  });
});

describe("routeHostMatches", () => {
  it("accepts the host the proxy put in the path (with port, encoded)", () => {
    expect(routeHostMatches("demo.localhost%3A3000", "demo.localhost:3000")).toBe(true);
    expect(routeHostMatches("demo.localhost:3000", "demo.localhost:3000")).toBe(true);
    expect(routeHostMatches("madmen.rigshi.ge", "MadMen.Rigshi.GE.")).toBe(true);
  });

  it("rejects a different host than the one the request came in on", () => {
    expect(routeHostMatches("demo.localhost", "localhost:3000")).toBe(false);
    expect(routeHostMatches("other.rigshi.ge", "madmen.rigshi.ge")).toBe(false);
    expect(routeHostMatches("www.madmen.ge", "madmen.ge")).toBe(false);
  });

  it("rejects missing or malformed values", () => {
    expect(routeHostMatches("demo.localhost", null)).toBe(false);
    expect(routeHostMatches("", "")).toBe(false);
    expect(routeHostMatches("%E0%A4%A", "demo.localhost")).toBe(false);
  });
});
