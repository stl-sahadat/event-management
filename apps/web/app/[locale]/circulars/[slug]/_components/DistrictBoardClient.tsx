"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Badge, Card, Input } from "@/components/ui";
import {
  DistrictBoardEntry,
  formatBnDateTime,
  GeoUnitOption,
  toBnDigits,
} from "../../_lib/public-circular-api";

export default function DistrictBoardClient({
  slug,
  localePrefix,
  board,
  showCounts,
  windowOpen,
  windowKind,
}: {
  slug: string;
  localePrefix: string;
  board: DistrictBoardEntry[];
  showCounts: boolean;
  windowOpen: boolean;
  windowKind: "COMING_SOON" | "CLOSING_SOON" | "OPEN" | "CLOSED";
}) {
  const [search, setSearch] = useState("");
  const [divisions, setDivisions] = useState<GeoUnitOption[]>([]);
  const [districtsGeo, setDistrictsGeo] = useState<GeoUnitOption[]>([]);
  const [myDistrictId, setMyDistrictId] = useState("");

  useEffect(() => {
    Promise.all([
      fetch("/api/geo/units?type=division").then((r) => (r.ok ? r.json() : [])),
      fetch("/api/geo/units?type=district").then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([divs, dists]) => {
        if (Array.isArray(divs)) setDivisions(divs);
        if (Array.isArray(dists)) setDistrictsGeo(dists);
      })
      .catch(() => {});
  }, []);

  const divNameByDistrict = useMemo(() => {
    const divMap = new Map<string, string>();
    for (const d of divisions) {
      divMap.set(d.id, d.nameBn || d.name);
    }
    const out = new Map<string, string>();
    for (const g of districtsGeo) {
      out.set(g.id, (g.parentId && divMap.get(g.parentId)) || "অন্যান্য");
    }
    return out;
  }, [divisions, districtsGeo]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (board || []).filter((d) => {
      if (!q) return true;
      return (
        d.districtName.toLowerCase().includes(q) ||
        (d.districtNameBn || "").toLowerCase().includes(q) ||
        (d.venue || "").toLowerCase().includes(q)
      );
    });
  }, [board, search]);

  const groupedByDivision = useMemo(() => {
    const groups = new Map<string, DistrictBoardEntry[]>();
    for (const item of filtered) {
      const divName =
        divNameByDistrict.get(item.districtId) || "বরাদ্দকৃত জেলাসমূহ";
      const arr = groups.get(divName) || [];
      arr.push(item);
      groups.set(divName, arr);
    }
    return Array.from(groups.entries());
  }, [filtered, divNameByDistrict]);

  const openDistricts = useMemo(
    () => (board || []).filter((d) => d.status === "OPEN"),
    [board],
  );

  return (
    <div className="space-y-5">
      {/* Prominent "Apply for my district" quick bar */}
      {windowOpen && openDistricts.length > 0 && (
        <Card className="border-[#007A3D]/30 bg-[#EBF5EF] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label
                htmlFor="quick-district-select"
                className="mb-1 block text-xs font-bold text-[#005C2E]"
              >
                আমার জেলার জন্য আবেদন করুন
              </label>
              <select
                id="quick-district-select"
                value={myDistrictId}
                onChange={(e) => setMyDistrictId(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-[#007A3D]/30 bg-white px-3 text-sm text-[#0F2920]"
              >
                <option value="">আপনার জেলা নির্বাচন করুন...</option>
                {openDistricts.map((d) => (
                  <option key={d.districtId} value={d.districtId}>
                    {d.districtNameBn || d.districtName} (আসন:{" "}
                    {toBnDigits(d.seats)})
                  </option>
                ))}
              </select>
            </div>
            <Link
              href={
                myDistrictId
                  ? `${localePrefix}/circulars/${slug}/apply?districtId=${encodeURIComponent(myDistrictId)}`
                  : `${localePrefix}/circulars/${slug}/apply`
              }
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#007A3D] px-5 py-2 text-sm font-bold text-white hover:bg-[#005C2E] transition-colors"
            >
              আমার জেলার জন্য আবেদন করুন
            </Link>
          </div>
        </Card>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-bold text-[#0F2920]">
          জেলাভিত্তিক আসন বোর্ড ({toBnDigits(board.length)} জেলা)
        </h2>
        <div className="w-full sm:w-64">
          <Input
            aria-label="জেলা খুঁজুন"
            placeholder="জেলার নাম দিয়ে খুঁজুন..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {groupedByDivision.length === 0 ? (
        <p className="text-sm text-[#3F564C]">কোনো জেলা পাওয়া যায়নি।</p>
      ) : (
        <div className="space-y-6">
          {groupedByDivision.map(([divName, list]) => (
            <div key={divName} className="space-y-3">
              <h3 className="text-sm font-bold text-[#005C2E] border-b border-slate-200 pb-1">
                {divName} ({toBnDigits(list.length)})
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((d) => {
                  const isClosed = d.status !== "OPEN" || !windowOpen;
                  const isClosingSoon =
                    !isClosed && windowKind === "CLOSING_SOON";
                  const badgeVariant = isClosed
                    ? "error"
                    : isClosingSoon
                      ? "warning"
                      : "success";
                  const badgeText = isClosed
                    ? "বন্ধ"
                    : isClosingSoon
                      ? "শীঘ্রই শেষ"
                      : "খোলা";

                  return (
                    <Card key={d.districtId} className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-bold text-[#0F2920]">
                          {d.districtNameBn || d.districtName}
                        </h4>
                        <Badge variant={badgeVariant}>{badgeText}</Badge>
                      </div>
                      <div className="text-xs text-[#3F564C] space-y-1">
                        <p>
                          <strong>মোট আসন:</strong> {toBnDigits(d.seats)}
                        </p>
                        {showCounts && d.applicationCount !== undefined && (
                          <p>
                            <strong>আবেদন জমা:</strong>{" "}
                            {toBnDigits(d.applicationCount)}
                          </p>
                        )}
                        {d.venue && (
                          <p>
                            <strong>ভেন্যু:</strong> {d.venue}
                          </p>
                        )}
                        {d.startAt && (
                          <p>
                            <strong>তারিখ:</strong>{" "}
                            {formatBnDateTime(d.startAt)}
                          </p>
                        )}
                      </div>
                      {!isClosed ? (
                        <Link
                          href={`${localePrefix}/circulars/${slug}/apply?districtId=${encodeURIComponent(d.districtId)}`}
                          className="inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-[#007A3D] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#005C2E] transition-colors"
                        >
                          এই জেলায় আবেদন করুন
                        </Link>
                      ) : (
                        <p className="text-xs font-semibold text-red-700">
                          এই জেলায় আবেদন বর্তমানে বন্ধ রয়েছে
                        </p>
                      )}
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
