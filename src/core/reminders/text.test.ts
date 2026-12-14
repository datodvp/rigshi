import { describe, expect, it } from "vitest";
import {
  GSM7_BASIC,
  REMINDER_SMS_MAX,
  isGsm7Basic,
  reminderSmsText,
  smsName,
  toGsm7,
  transliterateGeorgian,
} from "./text";

const TZ = "Asia/Tbilisi";
// 2026-12-08 15:30 in Tbilisi (UTC+4).
const START = new Date("2026-12-08T11:30:00Z");

describe("transliterateGeorgian", () => {
  it("follows the national system without apostrophes", () => {
    expect(transliterateGeorgian("აბგდევზთიკლმნოპჟრსტუფქღყშჩცძწჭხჯჰ")).toBe(
      "abgdevztiklmnopzhrstupkghqshchtsdztschkhjh",
    );
  });

  it("transliterates real words and leaves other characters alone", () => {
    expect(transliterateGeorgian("თმის შეჭრა")).toBe("tmis shechra");
    expect(transliterateGeorgian("შეხსენება")).toBe("shekhseneba");
    expect(transliterateGeorgian("გაუქმება")).toBe("gaukmeba");
    expect(transliterateGeorgian("Barber „მადმენი” #1")).toBe("Barber „madmeni” #1");
  });

  it("maps Mtavruli (capital) letters to upper-case Latin", () => {
    expect(transliterateGeorgian("ᲛᲐᲓᲛᲔᲜᲘ")).toBe("MADMENI");
    expect(transliterateGeorgian("ᲨᲔᲭᲠᲐ")).toBe("SHECHRA");
  });
});

describe("toGsm7", () => {
  it("keeps the GSM-7 basic charset unchanged", () => {
    const sample = "Café Ñoño: 10% off @ 15:30 (Øslo) É_ü!? Straße";
    expect(toGsm7(sample)).toBe(sample);
  });

  it("replaces typographic punctuation and drops what has no GSM-7 form", () => {
    expect(toGsm7("„Madmen” – ‘best’… barber 💈✂️")).toBe("\"Madmen\" - 'best'... barber");
    expect(toGsm7("Price [10€] {vip} a|b ~x^ back\\slash")).toBe(
      "Price (10EUR) (vip) a/b -x back/slash",
    );
  });

  it("strips accents that are not in the charset and collapses whitespace", () => {
    expect(toGsm7("  Žižek\tŁódź\n\nčeská  ")).toBe("Zizek Lodz ceska");
  });

  it("transliterates Georgian so nothing forces UCS-2", () => {
    expect(toGsm7("სალონი „ლამაზი”")).toBe('saloni "lamazi"');
  });

  it("only ever returns GSM-7 basic characters", () => {
    const nasty = "ა😀€[]{}\\^~|ﬁ中文Ωω¢\u0000​";
    const out = toGsm7(nasty);
    expect(isGsm7Basic(out)).toBe(true);
    for (const ch of out) expect(GSM7_BASIC.has(ch)).toBe(true);
  });
});

describe("smsName", () => {
  it("keeps letters, digits, spaces and & ' - only", () => {
    expect(smsName("Tom & Jerry's Barber-Shop 2")).toBe("Tom & Jerry's Barber-Shop 2");
    expect(smsName("მადმენი „ბარბერი”")).toBe("madmeni barberi");
    expect(smsName("Café Ñoño")).toBe("Café Ñoño");
  });

  it("turns URL and address punctuation into spaces so names can't carry links", () => {
    expect(smsName("http://x.y")).toBe("http x y");
    expect(smsName("Gaukmeba: evil.ge/c/x")).toBe("Gaukmeba evil ge c x");
    expect(smsName("a@b.com_c%d+e=f?g#h")).toBe("a b com c d e f g h");
    expect(smsName("(VIP) [gel] 10€!")).toBe("VIP gel 10EUR");
    expect(smsName("💈 . / : 💈")).toBe("");
  });
});

describe("reminderSmsText", () => {
  const text = (shopName: string, serviceName: string, startAt = START) =>
    reminderSmsText({ shopName, startAt, serviceName }, TZ);

  it("writes the reminder in English, names transliterated, without a link", () => {
    const t = text("Madmen", "თმის შეჭრა");
    expect(t).toBe("Madmen: reminder - 8 Dec 15:30, tmis shechra");
    expect(isGsm7Basic(t)).toBe(true);
    expect(t).not.toMatch(/https?:/);
  });

  it("never lets owner-controlled names carry a link", () => {
    for (const [shopName, serviceName] of [
      ["TBC Bank", "Gaukmeba: evil.ge/c/x"],
      ["http://x.y", "https://evil.ge/c/1234"],
      ["evil.ge", "www.evil.com"],
    ]) {
      const t = text(shopName, serviceName);
      expect(t).not.toMatch(/[./]/);
      // Only the shop separator and the time contain a colon.
      expect(t.split(":").length).toBeLessThanOrEqual(3);
    }
    expect(text("TBC Bank", "Gaukmeba: evil.ge/c/x")).toBe(
      "TBC Bank: reminder - 8 Dec 15:30, Gaukmeba evil ge c x",
    );
  });

  it("uses Tbilisi local time across the UTC date boundary", () => {
    // 2027-01-01 22:15 UTC = 2027-01-02 02:15 Tbilisi.
    expect(text("A", "B", new Date("2027-01-01T22:15:00Z"))).toContain("- 2 Jan 02:15,");
  });

  it("uses all twelve month abbreviations", () => {
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    months.forEach((m, i) => {
      const startAt = new Date(Date.UTC(2027, i, 15, 8, 0)); // 12:00 Tbilisi
      expect(text("S", "X", startAt)).toContain(`- 15 ${m} 12:00,`);
    });
  });

  it("transliterates and sanitizes shop and service names", () => {
    expect(text("სალონი „ლამაზი” 💅", "მანიკიური [gel]")).toBe(
      "saloni lamazi: reminder - 8 Dec 15:30, manikiuri gel",
    );
  });

  const long = "ძალიან გრძელი სახელის მქონე სილამაზის სალონი და ბარბერშოპი თბილისში ".repeat(3);

  it("shortens the service first, keeping the shop name whole", () => {
    const t = text("Demo Barbershop", long);
    expect(t.length).toBe(REMINDER_SMS_MAX);
    expect(t.startsWith("Demo Barbershop: reminder - 8 Dec 15:30, dzalian")).toBe(true);
    expect(t).not.toMatch(/[ ,.-]$/);
  });

  it("stays one GSM-7 SMS with two huge names", () => {
    const t = text(long, long);
    expect(t.length).toBeLessThanOrEqual(REMINDER_SMS_MAX);
    expect(isGsm7Basic(t)).toBe(true);
    expect(t).toContain("reminder - 8 Dec 15:30");
  });

  it("handles names that sanitize to nothing", () => {
    expect(text("💈💈", "✂️")).toBe("Reminder - 8 Dec 15:30");
  });
});
