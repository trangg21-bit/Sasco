import { describe, expect, it, vi, afterEach } from "vitest";
import { parseChipIssueDate, parsePassportMrz, scanPassport } from "../features/pos/passport-reader";
vi.mock("../features/pos/passport-reader-connection", () => ({
  ensurePassportReader: vi.fn().mockResolvedValue(undefined),
  PassportReaderConnection: { BaseUrl: "http://127.0.0.1:18765", ScanRoute: "/scan" },
}));

// ICAO TD3 specimen (fictional document).
const specimen = "P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<\nL898902C36UTO7408122F1204159ZE184226B<<<<<10";
const now = new Date(2026, 10, 20);
afterEach(() => vi.unstubAllGlobals());
describe("Access-IS passport MRZ", () => {
  it("maps validated MRZ and reports expired passport", () => {
    expect(parsePassportMrz(specimen, now)).toEqual({
      passengerName: "ERIKSSON ANNA MARIA", passportNumber: "L898902C3",
      passportExpiry: "2012-04-15", dateOfBirth: "1974-08-12", gender: "Nữ", nationality: "UTO", isExpired: true,
    });
  });
  it("accepts CRLF and rejects truncated or non-passport documents", () => {
    expect(parsePassportMrz(specimen.replace("\n", "\r\n"), now).passportNumber).toBe("L898902C3");
    expect(() => parsePassportMrz(specimen.slice(1), now)).toThrow();
    expect(() => parsePassportMrz(specimen.replace(/^P/, "I"), now)).toThrow();
  });
  it("keeps a passport valid throughout its expiry date", () => {
    expect(parsePassportMrz(specimen, new Date(2012, 3, 15, 23, 59)).isExpired).toBe(false);
    expect(parsePassportMrz(specimen, new Date(2012, 3, 16)).isExpired).toBe(true);
  });
  it.each([0, 9, 13, 19, 21, 27, 28, 42, 43])("rejects corrupted second-line character %i", index => {
    const first = specimen.slice(0, 44), second = specimen.slice(45);
    const changed = second.slice(0, index) + (second[index] === "0" ? "1" : "0") + second.slice(index + 1);
    expect(() => parsePassportMrz(`${first}\n${changed}`, now)).toThrow();
  });
  it("propagates reader failures instead of producing sample data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "Thiết bị đang bận" }), { status: 409 })));
    await expect(scanPassport(new AbortController().signal)).rejects.toThrow("Thiết bị đang bận");
  });
  it("reports unavailable bridge", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(scanPassport(new AbortController().signal)).rejects.toThrow("Mất kết nối");
  });
  it("rejects malformed bridge responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ passport: "sample" }))));
    await expect(scanPassport(new AbortController().signal)).rejects.toThrow("không hợp lệ");
  });
  it("normalizes DG12 issueDate formats and attaches passportIssueDate when present", async () => {
    expect(parseChipIssueDate("20220518")).toBe("2022-05-18");
    expect(parseChipIssueDate("2022-05-18")).toBe("2022-05-18");
    expect(parseChipIssueDate("18/05/2022")).toBe("2022-05-18");
    expect(parseChipIssueDate("")).toBeUndefined();
    expect(parseChipIssueDate(null)).toBeUndefined();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            mrz: specimen,
            issueDate: "20220518",
            portraitImage: "data:image/jpeg;base64,/9j/4AAQ",
          }),
        ),
      ),
    );
    const result = await scanPassport(new AbortController().signal);
    expect(result.passportIssueDate).toBe("2022-05-18");
    expect(result.portraitImage).toBe("data:image/jpeg;base64,/9j/4AAQ");
  });
});
