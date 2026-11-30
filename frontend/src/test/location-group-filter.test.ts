import { expect, it } from "vitest";
import { filterLocationRows, locationGroupOptions, LocationGroupFilter, type LocationRow } from "@/features/rfid/location-workflow";
import { RfidStatus, type RfidTag } from "@/types/rfid.types";

const row = (epc: string, id: string | null, name: string | null): LocationRow => ({
  epc,
  tag: { epc, productGroupId: id, productGroupName: name, status: RfidStatus.InStock } as RfidTag,
});

it("filters by group identifier across SKUs and keeps identical group names separate", () => {
  const rows = [row("A1", "g1", "Mỹ phẩm"), row("A2", "g1", "Mỹ phẩm"), row("B1", "g2", "Mỹ phẩm")];
  expect(filterLocationRows(rows, "g1").map((r) => r.epc)).toEqual(["A1", "A2"]);
  expect(locationGroupOptions(rows)).toEqual([
    { value: "g1", label: "Mỹ phẩm (2)" }, { value: "g2", label: "Mỹ phẩm (1)" },
  ]);
});

it("offers ungrouped items, retains unknown EPCs in all groups and handles an empty filtered list", () => {
  const rows = [row("A1", null, null), { epc: "UNKNOWN", tag: null }];
  expect(filterLocationRows(rows, LocationGroupFilter.All)).toHaveLength(2);
  expect(filterLocationRows(rows, LocationGroupFilter.Ungrouped).map((r) => r.epc)).toEqual(["A1"]);
  expect(filterLocationRows(rows, "missing")).toEqual([]);
  expect(locationGroupOptions(rows)).toEqual([{ value: LocationGroupFilter.Ungrouped, label: "Chưa phân nhóm (1)" }]);
});
