// Module: Cascading Geo Selector
// Purpose: 4-tier cascading administrative selector (Division > District > Upazila > Union)
// Key Features: Bilingual Bangla/English display, upward breadcrumb resolution, deep level configuration

"use client";

import React, { useState, useEffect, useCallback } from "react";

export interface GeoUnitOption {
  id: string;
  name: string;
  nameBn: string | null;
  type: string;
  parentId: string | null;
}

export interface CascadingGeoValue {
  divisionId?: string;
  districtId?: string;
  upazilaId?: string;
  unionId?: string;
  divisionName?: string;
  districtName?: string;
  upazilaName?: string;
  unionName?: string;
}

export interface CascadingGeoSelectorProps {
  value?: CascadingGeoValue;
  onChange?: (val: CascadingGeoValue) => void;
  deepestLevel?: "division" | "district" | "upazila" | "union";
  required?: boolean;
  disabled?: boolean;
  className?: string;
  showLabels?: boolean;
  locale?: string;
}

export const CascadingGeoSelector: React.FC<CascadingGeoSelectorProps> = ({
  value,
  onChange,
  deepestLevel = "union",
  required = false,
  disabled = false,
  className = "",
  showLabels = true,
  locale = "bn",
}) => {
  const isEn = locale === "en";
  const [divisions, setDivisions] = useState<GeoUnitOption[]>([]);
  const [districts, setDistricts] = useState<GeoUnitOption[]>([]);
  const [upazilas, setUpazilas] = useState<GeoUnitOption[]>([]);
  const [unions, setUnions] = useState<GeoUnitOption[]>([]);

  const [selectedDivision, setSelectedDivision] = useState<string>(
    value?.divisionId || "",
  );
  const [selectedDistrict, setSelectedDistrict] = useState<string>(
    value?.districtId || "",
  );
  const [selectedUpazila, setSelectedUpazila] = useState<string>(
    value?.upazilaId || "",
  );
  const [selectedUnion, setSelectedUnion] = useState<string>(
    value?.unionId || "",
  );

  const [loading, setLoading] = useState<{
    divisions: boolean;
    districts: boolean;
    upazilas: boolean;
    unions: boolean;
  }>({
    divisions: true,
    districts: false,
    upazilas: false,
    unions: false,
  });

  // Load divisions on mount
  useEffect(() => {
    let ignore = false;
    fetch("/api/geo/units?type=division")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: GeoUnitOption[]) => {
        if (!ignore) {
          setDivisions(data);
          setLoading((prev) => ({ ...prev, divisions: false }));
        }
      })
      .catch((err) => {
        console.error("Failed to load divisions:", err);
        if (!ignore) setLoading((prev) => ({ ...prev, divisions: false }));
      });
    return () => {
      ignore = true;
    };
  }, []);

  // Track previous prop values to synchronize selection during render when value prop changes externally
  const [prevPropValues, setPrevPropValues] = useState({
    divisionId: value?.divisionId,
    districtId: value?.districtId,
    upazilaId: value?.upazilaId,
    unionId: value?.unionId,
  });

  if (
    value?.divisionId !== prevPropValues.divisionId ||
    value?.districtId !== prevPropValues.districtId ||
    value?.upazilaId !== prevPropValues.upazilaId ||
    value?.unionId !== prevPropValues.unionId
  ) {
    setPrevPropValues({
      divisionId: value?.divisionId,
      districtId: value?.districtId,
      upazilaId: value?.upazilaId,
      unionId: value?.unionId,
    });
    setSelectedDivision(value?.divisionId || "");
    setSelectedDistrict(value?.districtId || "");
    setSelectedUpazila(value?.upazilaId || "");
    setSelectedUnion(value?.unionId || "");
    if (!value?.divisionId) setDistricts([]);
    if (!value?.districtId) setUpazilas([]);
    if (!value?.upazilaId) setUnions([]);
  }

  // Upward lookup if only unionId or upazilaId provided
  useEffect(() => {
    if (value?.unionId && !selectedDivision) {
      fetch(`/api/geo/lookup/${value.unionId}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.breadcrumbs) {
            const div = data.breadcrumbs.division;
            const dist = data.breadcrumbs.district;
            const upa = data.breadcrumbs.upazila;
            if (div) setSelectedDivision(div.id);
            if (dist) setSelectedDistrict(dist.id);
            if (upa) setSelectedUpazila(upa.id);
            setSelectedUnion(value.unionId!);
          }
        })
        .catch(() => {});
    }
  }, [value?.unionId, selectedDivision]);

  // Load districts when division changes
  useEffect(() => {
    if (!selectedDivision) return;
    let ignore = false;
    fetch(`/api/geo/units?parentId=${selectedDivision}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: GeoUnitOption[]) => {
        if (!ignore) {
          setDistricts(data);
          setLoading((prev) => ({ ...prev, districts: false }));
        }
      })
      .catch(() => {
        if (!ignore) setLoading((prev) => ({ ...prev, districts: false }));
      });
    return () => {
      ignore = true;
    };
  }, [selectedDivision]);

  // Load upazilas when district changes
  useEffect(() => {
    if (
      !selectedDistrict ||
      deepestLevel === "district" ||
      deepestLevel === "division"
    )
      return;
    let ignore = false;
    fetch(`/api/geo/units?parentId=${selectedDistrict}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: GeoUnitOption[]) => {
        if (!ignore) {
          setUpazilas(data);
          setLoading((prev) => ({ ...prev, upazilas: false }));
        }
      })
      .catch(() => {
        if (!ignore) setLoading((prev) => ({ ...prev, upazilas: false }));
      });
    return () => {
      ignore = true;
    };
  }, [selectedDistrict, deepestLevel]);

  // Load unions when upazila changes
  useEffect(() => {
    if (!selectedUpazila || deepestLevel !== "union") return;
    let ignore = false;
    fetch(`/api/geo/units?parentId=${selectedUpazila}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: GeoUnitOption[]) => {
        if (!ignore) {
          setUnions(data);
          setLoading((prev) => ({ ...prev, unions: false }));
        }
      })
      .catch(() => {
        if (!ignore) setLoading((prev) => ({ ...prev, unions: false }));
      });
    return () => {
      ignore = true;
    };
  }, [selectedUpazila, deepestLevel]);

  const notifyChange = useCallback(
    (divId: string, distId: string, upaId: string, unId: string) => {
      if (!onChange) return;
      const div = divisions.find((d) => d.id === divId);
      const dist = districts.find((d) => d.id === distId);
      const upa = upazilas.find((u) => u.id === upaId);
      const un = unions.find((u) => u.id === unId);

      onChange({
        divisionId: divId || undefined,
        districtId: distId || undefined,
        upazilaId: upaId || undefined,
        unionId: unId || undefined,
        divisionName: div?.nameBn || div?.name,
        districtName: dist?.nameBn || dist?.name,
        upazilaName: upa?.nameBn || upa?.name,
        unionName: un?.nameBn || un?.name,
      });
    },
    [divisions, districts, upazilas, unions, onChange],
  );

  const handleDivisionChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const divId = e.target.value;
    setSelectedDivision(divId);
    setSelectedDistrict("");
    setSelectedUpazila("");
    setSelectedUnion("");
    setDistricts([]);
    setUpazilas([]);
    setUnions([]);
    if (divId) {
      setLoading((prev) => ({ ...prev, districts: true }));
    }
    notifyChange(divId, "", "", "");
  };

  const handleDistrictChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const distId = e.target.value;
    setSelectedDistrict(distId);
    setSelectedUpazila("");
    setSelectedUnion("");
    setUpazilas([]);
    setUnions([]);
    if (distId && deepestLevel !== "district" && deepestLevel !== "division") {
      setLoading((prev) => ({ ...prev, upazilas: true }));
    }
    notifyChange(selectedDivision, distId, "", "");
  };

  const handleUpazilaChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const upaId = e.target.value;
    setSelectedUpazila(upaId);
    setSelectedUnion("");
    setUnions([]);
    if (upaId && deepestLevel === "union") {
      setLoading((prev) => ({ ...prev, unions: true }));
    }
    notifyChange(selectedDivision, selectedDistrict, upaId, "");
  };

  const handleUnionChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const unId = e.target.value;
    setSelectedUnion(unId);
    notifyChange(selectedDivision, selectedDistrict, selectedUpazila, unId);
  };

  const formatOption = (unit: GeoUnitOption) => {
    if (isEn) return unit.name;
    return unit.nameBn ? `${unit.nameBn} (${unit.name})` : unit.name;
  };

  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${className}`}>
      {/* 1. Division Dropdown */}
      <div className="flex flex-col gap-1">
        {showLabels && (
          <label
            htmlFor="geo-division-select"
            className="text-sm font-semibold text-foreground"
          >
            {isEn ? "Division" : "বিভাগ"}
            {required && <span className="text-red-500 ml-1">*</span>}
          </label>
        )}
        <select
          id="geo-division-select"
          aria-label={isEn ? "Division" : "বিভাগ"}
          value={selectedDivision}
          onChange={handleDivisionChange}
          disabled={disabled || loading.divisions}
          required={required}
          className="border border-gray-300 rounded-lg p-2.5 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 disabled:bg-gray-100"
        >
          <option value="">
            {isEn ? "Select division..." : "বিভাগ নির্বাচন করুন..."}
          </option>
          {divisions.map((d) => (
            <option key={d.id} value={d.id}>
              {formatOption(d)}
            </option>
          ))}
        </select>
      </div>

      {/* 2. District Dropdown */}
      <div className="flex flex-col gap-1">
        {showLabels && (
          <label
            htmlFor="geo-district-select"
            className="text-sm font-semibold text-foreground"
          >
            {isEn ? "District" : "জেলা"}
            {required && <span className="text-red-500 ml-1">*</span>}
          </label>
        )}
        <select
          id="geo-district-select"
          aria-label={isEn ? "District" : "জেলা"}
          value={selectedDistrict}
          onChange={handleDistrictChange}
          disabled={disabled || !selectedDivision || loading.districts}
          required={required}
          className="border border-gray-300 rounded-lg p-2.5 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 disabled:bg-gray-100"
        >
          <option value="">
            {!selectedDivision
              ? isEn
                ? "Select division first"
                : "প্রথমে বিভাগ নির্বাচন করুন"
              : isEn
                ? "Select district..."
                : "জেলা নির্বাচন করুন..."}
          </option>
          {districts.map((d) => (
            <option key={d.id} value={d.id}>
              {formatOption(d)}
            </option>
          ))}
        </select>
      </div>

      {/* 3. Upazila Dropdown (shown if deepestLevel is upazila or union) */}
      {(deepestLevel === "upazila" || deepestLevel === "union") && (
        <div className="flex flex-col gap-1">
          {showLabels && (
            <label
              htmlFor="geo-upazila-select"
              className="text-sm font-semibold text-foreground"
            >
              {isEn ? "Upazila / Thana" : "উপজেলা / থানা"}
              {required && <span className="text-red-500 ml-1">*</span>}
            </label>
          )}
          <select
            id="geo-upazila-select"
            aria-label={
              isEn ? "Upazila / Thana" : "উপজেলা / থানা"
            }
            value={selectedUpazila}
            onChange={handleUpazilaChange}
            disabled={disabled || !selectedDistrict || loading.upazilas}
            required={required}
            className="border border-gray-300 rounded-lg p-2.5 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 disabled:bg-gray-100"
          >
            <option value="">
              {!selectedDistrict
                ? isEn
                  ? "Select district first"
                  : "প্রথমে জেলা নির্বাচন করুন"
                : isEn
                  ? "Select upazila..."
                  : "উপজেলা নির্বাচন করুন..."}
            </option>
            {upazilas.map((u) => (
              <option key={u.id} value={u.id}>
                {formatOption(u)}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* 4. Union Dropdown (shown if deepestLevel is union) */}
      {deepestLevel === "union" && (
        <div className="flex flex-col gap-1">
          {showLabels && (
            <label
              htmlFor="geo-union-select"
              className="text-sm font-semibold text-foreground"
            >
              {isEn ? "Union / Municipality" : "ইউনিয়ন / পৌরসভা"}
              {required && <span className="text-red-500 ml-1">*</span>}
            </label>
          )}
          <select
            id="geo-union-select"
            aria-label={
              isEn
                ? "Union / Municipality"
                : "ইউনিয়ন / পৌরসভা"
            }
            value={selectedUnion}
            onChange={handleUnionChange}
            disabled={disabled || !selectedUpazila || loading.unions}
            required={required}
            className="border border-gray-300 rounded-lg p-2.5 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 disabled:bg-gray-100"
          >
            <option value="">
              {!selectedUpazila
                ? isEn
                  ? "Select upazila first"
                  : "প্রথমে উপজেলা নির্বাচন করুন"
                : isEn
                  ? "Select union..."
                  : "ইউনিয়ন নির্বাচন করুন..."}
            </option>
            {unions.map((u) => (
              <option key={u.id} value={u.id}>
                {formatOption(u)}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
};

export default CascadingGeoSelector;
