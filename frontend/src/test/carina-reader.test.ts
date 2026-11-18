import { describe, expect, it } from "vitest";
import { CarinaReportStream, parseCarinaReport } from "@/lib/carina-reader";

// Captured directly from Carina HRD0800F-3 on COM11, 9600 8N1.
const report = ">T3000E280689400005022BDC3494C";

describe("Carina serial reports", () => {
  it("separates the PC word from the actual EPC", () => {
    expect(parseCarinaReport(report)).toEqual({
      raw: report, pc: "3000", epc: "E280689400005022BDC3494C",
    });
  });

  it("reassembles split reads and handles several frames in one read", () => {
    const stream = new CarinaReportStream();
    expect(stream.push(report.slice(0, 11))).toEqual([]);
    expect(stream.push(report.slice(11) + "\r")).toEqual([report]);
    expect(stream.push("\n" + report + "\r\n" + report + "\n")).toEqual([report, report]);
  });

  it("rejects command replies, malformed hex, truncated and extra data", () => {
    for (const raw of [">Av 123", report.slice(0, -1), report + "00", ">T3000XXXX", ">T0000"]) {
      expect(parseCarinaReport(raw)).toBeNull();
    }
  });

  it("recovers after an oversized unterminated line", () => {
    const stream = new CarinaReportStream();
    expect(stream.push("x".repeat(2048))).toEqual([]);
    expect(stream.push(report + "\n")).toEqual([report]);
  });
});
