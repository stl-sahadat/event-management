"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Badge, Button, Card, Checkbox, Input, Select } from "@/components/ui";
import TurnstileWidget from "@/components/TurnstileWidget";
import {
  GeoUnitOption,
  PublicCircularDetail,
  toBnDigits,
} from "../../../_lib/public-circular-api";

const STEPS = [
  "১. ব্যক্তিগত তথ্য",
  "২. জেলা ও ঠিকানা",
  "৩. শিক্ষা ও অভিজ্ঞতা",
  "৪. বিষয় নির্বাচন",
  "৫. কাগজপত্র",
  "৬. অঙ্গীকারনামা",
  "৭. পর্যালোচনা ও জমা",
];

export default function CircularApplyWizard({
  detail,
  localePrefix,
  preselectedDistrictId,
  windowOpen,
}: {
  detail: PublicCircularDetail;
  localePrefix: string;
  preselectedDistrictId?: string;
  windowOpen: boolean;
}) {
  const openDistricts = detail.districtBoard.filter((d) => d.status === "OPEN");
  const validPreselect = openDistricts.some(
    (d) => d.districtId === preselectedDistrictId,
  )
    ? preselectedDistrictId || ""
    : "";

  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{
    applicationNo: string;
    districtMismatch?: boolean;
    acknowledgementToken?: string;
  } | null>(null);

  // Form fields
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpMsg, setOtpMsg] = useState<string | null>(null);
  const [profileDistrictId, setProfileDistrictId] = useState("");

  const [districtId, setDistrictId] = useState(validPreselect);
  const [upazilaId, setUpazilaId] = useState("");
  const [unionId, setUnionId] = useState("");
  const [upazilas, setUpazilas] = useState<GeoUnitOption[]>([]);
  const [unions, setUnions] = useState<GeoUnitOption[]>([]);
  const [mosqueName, setMosqueName] = useState("");

  const [education, setEducation] = useState("");
  const [experienceYears, setExperienceYears] = useState("");
  const [previousTraining, setPreviousTraining] = useState("");

  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);
  const [docName, setDocName] = useState("");
  const [consent, setConsent] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");

  // Load saved draft from localStorage after mount to avoid hydration mismatch
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(
          `draft_circular_${detail.slug}`,
        );
        if (!raw) return;
        const saved = JSON.parse(raw);
        if (saved.name) setName(saved.name);
        if (saved.mobile) setMobile(saved.mobile);
        if (!validPreselect && saved.districtId)
          setDistrictId(saved.districtId);
        if (saved.mosqueName) setMosqueName(saved.mosqueName);
        if (saved.education) setEducation(saved.education);
        if (saved.experienceYears) setExperienceYears(saved.experienceYears);
        if (saved.previousTraining) setPreviousTraining(saved.previousTraining);
        if (Array.isArray(saved.selectedSubjectIds)) {
          setSelectedSubjectIds(saved.selectedSubjectIds);
        }
      } catch {
        // Ignore storage errors
      }
    });
    return () => {
      active = false;
    };
  }, [detail.slug, validPreselect]);

  // Persist draft
  useEffect(() => {
    if (submittedResult) return;
    try {
      window.localStorage.setItem(
        `draft_circular_${detail.slug}`,
        JSON.stringify({
          name,
          mobile,
          districtId,
          mosqueName,
          education,
          experienceYears,
          previousTraining,
          selectedSubjectIds,
        }),
      );
    } catch {
      // Ignore storage errors
    }
  }, [
    detail.slug,
    name,
    mobile,
    districtId,
    mosqueName,
    education,
    experienceYears,
    previousTraining,
    selectedSubjectIds,
    submittedResult,
  ]);

  // Cascading upazila & union
  useEffect(() => {
    if (!districtId) return;
    fetch(
      `/api/geo/units?type=upazila&parentId=${encodeURIComponent(districtId)}`,
    )
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => Array.isArray(list) && setUpazilas(list))
      .catch(() => {});
  }, [districtId]);

  useEffect(() => {
    if (!upazilaId) return;
    fetch(`/api/geo/units?type=union&parentId=${encodeURIComponent(upazilaId)}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => Array.isArray(list) && setUnions(list))
      .catch(() => {});
  }, [upazilaId]);

  const handleRequestOtpAutofill = async () => {
    setError(null);
    setOtpMsg(null);
    if (!/^(\+?88)?01[3-9]\d{8}$/.test(mobile.trim())) {
      setError("সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile: mobile.trim(), purpose: "AUTH" }),
      });
      if (res.ok) {
        setOtpSent(true);
        setOtpMsg("আপনার মোবাইলে ওটিপি পাঠানো হয়েছে।");
      } else {
        setOtpMsg("ওটিপি পাঠানো যায়নি; আপনি সরাসরি তথ্য পূরণ করতে পারেন।");
      }
    } catch {
      setOtpMsg("ওটিপি সার্ভিসে সংযোগ পাওয়া যায়নি।");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtpAutofill = async () => {
    if (!otpCode.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile: mobile.trim(),
          code: otpCode.trim(),
          purpose: "AUTH",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.profile) {
        if (data.profile.name && !name) setName(data.profile.name);
        if (data.profile.districtId)
          setProfileDistrictId(data.profile.districtId);
        setOtpMsg("প্রোফাইল তথ্য অটো-ফিল করা হয়েছে।");
      } else {
        setError(data?.message || "ওটিপি যাচাই করা যায়নি।");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDocUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type)) {
      setError("শুধুমাত্র PDF, JPG অথবা PNG ফাইল আপলোড করা যাবে।");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("ফাইলের আকার ২ মেগাবাইটের বেশি হতে পারবে না।");
      return;
    }
    setDocName(file.name);
  };

  const validateStep = (targetStep: number): boolean => {
    setError(null);
    if (targetStep > 0) {
      if (!name.trim()) {
        setError("অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।");
        return false;
      }
      if (!/^(\+?88)?01[3-9]\d{8}$/.test(mobile.trim())) {
        setError("সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন।");
        return false;
      }
    }
    if (targetStep > 1 && !districtId) {
      setError("অনুগ্রহ করে আপনার প্রশিক্ষণ জেলা নির্বাচন করুন।");
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    setError(null);
    if (!name.trim() || !mobile.trim() || !districtId) {
      setError("নাম, মোবাইল নম্বর এবং জেলা নির্বাচন করা আবশ্যক।");
      return;
    }
    if (!consent) {
      setError("আবেদন জমা দিতে অঙ্গীকারনামায় সম্মতি দিন।");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch(`/api/circulars/${detail.slug}/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile: mobile.trim(),
          districtId,
          subjectIds: selectedSubjectIds,
          profileDistrictId: profileDistrictId || undefined,
          captchaToken: captchaToken || undefined,
          data: {
            name: name.trim(),
            districtId,
            upazilaId: upazilaId || undefined,
            unionId: unionId || undefined,
            mosqueName: mosqueName.trim() || undefined,
            education: education.trim() || undefined,
            experienceYears: experienceYears
              ? Number(experienceYears)
              : undefined,
            previousTraining: previousTraining.trim() || undefined,
            documentName: docName || undefined,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409) {
          setError(
            data?.message ||
              "এই মোবাইল নম্বর দিয়ে এই সার্কুলারে ইতোমধ্যেই আবেদন করা হয়েছে।",
          );
        } else {
          setError(data?.message || "আবেদন জমা দেওয়া যায়নি।");
        }
        return;
      }
      try {
        window.localStorage.removeItem(`draft_circular_${detail.slug}`);
      } catch {
        // ignore
      }
      setSubmittedResult({
        applicationNo: data.applicationNo,
        districtMismatch: data.districtMismatch,
      });
    } catch {
      setError("নেটওয়ার্ক ত্রুটির কারণে আবেদন জমা দেওয়া যায়নি।");
    } finally {
      setBusy(false);
    }
  };

  if (!windowOpen || openDistricts.length === 0) {
    return (
      <Card className="p-6 text-center space-y-3">
        <Badge variant="error">আবেদন বন্ধ</Badge>
        <h2 className="text-lg font-bold text-[#0F2920]">
          এই সার্কুলারে বর্তমানে আবেদন গ্রহণ বন্ধ রয়েছে
        </h2>
        <p className="text-sm text-[#3F564C]">
          সময়সীমা শেষ হয়েছে অথবা কোনো খোলা জেলা অবশিষ্ট নেই।
        </p>
        <Link
          href={`${localePrefix}/circulars/${detail.slug}`}
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#007A3D] px-4 py-2 text-xs font-bold text-white"
        >
          সার্কুলার বিবরণে ফিরুন
        </Link>
      </Card>
    );
  }

  if (submittedResult) {
    const chosenDistrict = openDistricts.find(
      (d) => d.districtId === districtId,
    );
    return (
      <Card className="p-6 sm:p-8 space-y-5 border-emerald-200 bg-white">
        <div className="space-y-2 text-center">
          <Badge variant="success">আবেদন সফল হয়েছে</Badge>
          <h2 className="text-xl sm:text-2xl font-bold text-[#005C2E]">
            জাযাকাল্লাহু খাইরান! আপনার আবেদন গৃহীত হয়েছে
          </h2>
          <p className="text-sm text-[#3F564C]">
            আবেদন নম্বরটি সংরক্ষণ করে রাখুন — পরবর্তীতে স্ট্যাটাস যাচাই ও সংশোধনের জন্য
            প্রয়োজন হবে।
          </p>
        </div>

        <div className="rounded-xl border border-[#007A3D]/25 bg-[#EBF5EF] p-4 text-center space-y-1">
          <p className="text-xs font-semibold text-[#3F564C]">
            আপনার আবেদন নম্বর
          </p>
          <p
            data-testid="circular-application-no"
            className="text-xl font-extrabold font-mono text-[#005C2E]"
          >
            {submittedResult.applicationNo}
          </p>
          <p className="text-xs text-[#0F2920]">
            জেলা:{" "}
            {chosenDistrict?.districtNameBn ||
              chosenDistrict?.districtName ||
              "-"}
          </p>
        </div>

        {submittedResult.districtMismatch && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            আপনার প্রোফাইল জেলা এবং নির্বাচিত আবেদন জেলা ভিন্ন হওয়ায় আবেদনটি
            অ্যাডমিন রিভিউ কিউতে পাঠানো হয়েছে।
          </div>
        )}

        <div className="text-xs text-[#3F564C] space-y-1">
          <p className="font-bold text-[#0F2920]">পরবর্তী ধাপসমূহ:</p>
          <p>
            ১. যাচাই-বাছাই শেষে নির্বাচিত হলে আপনার মোবাইলে এসএমএস ও QR পাস
            পাঠানো হবে।
          </p>
          <p>
            ২. যেকোনো সময় ট্র্যাকিং পাতা থেকে আপনার আবেদনের অবস্থা দেখতে পারবেন।
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          {submittedResult.acknowledgementToken ? (
            <a
              href={`/api/circulars/${encodeURIComponent(detail.slug)}/acknowledgement-pdf?applicationNo=${encodeURIComponent(submittedResult.applicationNo)}&token=${encodeURIComponent(submittedResult.acknowledgementToken)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#007A3D] px-5 py-2 text-xs font-bold text-[#005C2E] hover:bg-[#ECF7F0]"
            >
              স্বীকৃতিপত্র PDF ডাউনলোড
            </a>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={() => window.print()}
            >
              স্বীকৃতিপত্র প্রিন্ট / PDF সংরক্ষণ
            </Button>
          )}
          <Link
            href={`${localePrefix}/circulars/track?applicationNo=${encodeURIComponent(submittedResult.applicationNo)}`}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#007A3D] px-5 py-2 text-xs font-bold text-white hover:bg-[#005C2E]"
          >
            আবেদনের অবস্থা জানুন
          </Link>
        </div>
      </Card>
    );
  }

  const chosenDistrict = openDistricts.find((d) => d.districtId === districtId);
  const mismatchWarning =
    profileDistrictId && districtId && profileDistrictId !== districtId;

  return (
    <div className="space-y-5">
      {/* Step indicator */}
      <div className="flex items-center justify-between rounded-lg bg-white px-4 py-3 border border-slate-200 text-xs">
        <span className="font-bold text-[#005C2E]">{STEPS[step]}</span>
        <span className="text-[#3F564C]">
          ধাপ {toBnDigits(step + 1)} / {toBnDigits(STEPS.length)}
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <Card className="p-5 sm:p-6 space-y-4">
        {step === 0 && (
          <div className="space-y-4">
            <div>
              <label
                htmlFor="apply-name"
                className="mb-1 block text-xs font-bold text-[#0F2920]"
              >
                পূর্ণ নাম *
              </label>
              <Input
                id="apply-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="যেমন: মাওলানা আব্দুর রহমান"
              />
            </div>

            <div>
              <label
                htmlFor="apply-mobile"
                className="mb-1 block text-xs font-bold text-[#0F2920]"
              >
                মোবাইল নম্বর *
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="apply-mobile"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="017XXXXXXXX"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={handleRequestOtpAutofill}
                >
                  OTP অটো-ফিল
                </Button>
              </div>
              {otpMsg && (
                <p className="mt-1 text-xs text-[#005C2E]">{otpMsg}</p>
              )}
            </div>

            {otpSent && (
              <div className="flex gap-2">
                <Input
                  aria-label="OTP কোড"
                  placeholder="ওটিপি কোড দিন"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                />
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleVerifyOtpAutofill}
                >
                  যাচাই
                </Button>
              </div>
            )}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div>
              <label
                htmlFor="apply-district"
                className="mb-1 block text-xs font-bold text-[#0F2920]"
              >
                প্রশিক্ষণ জেলা (শুধুমাত্র খোলা জেলাসমূহ) *
              </label>
              <Select
                id="apply-district"
                value={districtId}
                onChange={(e) => {
                  setDistrictId(e.target.value);
                  setUpazilaId("");
                  setUnionId("");
                }}
              >
                <option value="">জেলা নির্বাচন করুন...</option>
                {openDistricts.map((d) => (
                  <option key={d.districtId} value={d.districtId}>
                    {d.districtNameBn || d.districtName} (আসন:{" "}
                    {toBnDigits(d.seats)})
                  </option>
                ))}
              </Select>
              {mismatchWarning && (
                <p className="mt-1.5 text-xs text-amber-800 bg-amber-50 p-2 rounded border border-amber-200">
                  {detail.requireProfileDistrictMatch &&
                  !detail.allowCrossDistrictWithReview
                    ? "সতর্কতা: এই সার্কুলারে শুধুমাত্র নিজ প্রোফাইল জেলা থেকেই আবেদন করা যাবে।"
                    : "আপনার প্রোফাইল জেলা ভিন্ন হওয়ায় আবেদনটি অ্যাডমিন রিভিউয়ের জন্য চিহ্নিত হবে।"}
                </p>
              )}
            </div>

            {upazilas.length > 0 && (
              <div>
                <label
                  htmlFor="apply-upazila"
                  className="mb-1 block text-xs font-bold text-[#0F2920]"
                >
                  উপজেলা / থানা
                </label>
                <Select
                  id="apply-upazila"
                  value={upazilaId}
                  onChange={(e) => {
                    setUpazilaId(e.target.value);
                    setUnionId("");
                  }}
                >
                  <option value="">উপজেলা নির্বাচন করুন...</option>
                  {upazilas.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nameBn || u.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            {unions.length > 0 && (
              <div>
                <label
                  htmlFor="apply-union"
                  className="mb-1 block text-xs font-bold text-[#0F2920]"
                >
                  ইউনিয়ন / ওয়ার্ড
                </label>
                <Select
                  id="apply-union"
                  value={unionId}
                  onChange={(e) => setUnionId(e.target.value)}
                >
                  <option value="">ইউনিয়ন নির্বাচন করুন...</option>
                  {unions.map((un) => (
                    <option key={un.id} value={un.id}>
                      {un.nameBn || un.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <div>
              <label
                htmlFor="apply-mosque"
                className="mb-1 block text-xs font-bold text-[#0F2920]"
              >
                মসজিদ / প্রতিষ্ঠানের নাম
              </label>
              <Input
                id="apply-mosque"
                value={mosqueName}
                onChange={(e) => setMosqueName(e.target.value)}
                placeholder="যেমন: বাইতুল আমান জামে মসজিদ"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div>
              <label
                htmlFor="apply-edu"
                className="mb-1 block text-xs font-bold text-[#0F2920]"
              >
                শিক্ষাগত যোগ্যতা
              </label>
              <Input
                id="apply-edu"
                value={education}
                onChange={(e) => setEducation(e.target.value)}
                placeholder="যেমন: দাওরায়ে হাদীস / কামিল"
              />
            </div>
            <div>
              <label
                htmlFor="apply-exp"
                className="mb-1 block text-xs font-bold text-[#0F2920]"
              >
                খিদমতের অভিজ্ঞতা (বছর)
              </label>
              <Input
                id="apply-exp"
                type="number"
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                placeholder="যেমন: 5"
              />
            </div>
            <div>
              <label
                htmlFor="apply-prev"
                className="mb-1 block text-xs font-bold text-[#0F2920]"
              >
                পূর্বের প্রশিক্ষণ (যদি থাকে)
              </label>
              <Input
                id="apply-prev"
                value={previousTraining}
                onChange={(e) => setPreviousTraining(e.target.value)}
                placeholder="প্রযোজ্য না হলে খালি রাখুন"
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-[#0F2920]">
              প্রশিক্ষণ বিষয় নির্বাচন (R4)
            </h3>
            {detail.subjects.length === 0 ? (
              <p className="text-xs text-[#3F564C]">
                এই সার্কুলারে আলাদা বিষয় নির্বাচনের প্রয়োজন নেই; পরবর্তী ধাপে যান।
              </p>
            ) : (
              <div className="space-y-2">
                {detail.subjects.map((sub) => {
                  const checked = selectedSubjectIds.includes(sub.id);
                  return (
                    <Checkbox
                      key={sub.id}
                      label={sub.titleBn}
                      checked={checked}
                      onChange={(e) => {
                        if (detail.allowMultipleSubjects) {
                          setSelectedSubjectIds((prev) =>
                            e.target.checked
                              ? [...prev, sub.id]
                              : prev.filter((x) => x !== sub.id),
                          );
                        } else {
                          setSelectedSubjectIds(
                            e.target.checked ? [sub.id] : [],
                          );
                        }
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3">
            <label
              htmlFor="apply-doc"
              className="block text-xs font-bold text-[#0F2920]"
            >
              ঐচ্ছিক কাগজপত্র / সুপারিশপত্র (PDF, JPG বা PNG — সর্বোচ্চ ২ মেগাবাইট)
            </label>
            <input
              id="apply-doc"
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              onChange={handleDocUpload}
              className="block w-full text-xs text-[#3F564C]"
            />
            {docName && (
              <p className="text-xs font-semibold text-[#005C2E]">
                নির্বাচিত: {docName}
              </p>
            )}
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <div className="rounded-lg bg-[#FAF7F1] p-4 text-xs text-[#0F2920]">
              আমি এই মর্মে অঙ্গীকার করছি যে, প্রদত্ত সকল তথ্য সঠিক ও নির্ভুল। প্রশিক্ষণের
              সকল নিয়ম-কানুন মেনে চলতে আমি বাধ্য থাকব।
            </div>
            <Checkbox
              label="আমি উপরের অঙ্গীকারনামায় সম্মতি প্রদান করছি *"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <TurnstileWidget onToken={(tok) => setCaptchaToken(tok)} />
          </div>
        )}

        {step === 6 && (
          <div className="space-y-2 text-xs text-[#0F2920]">
            <h3 className="text-sm font-bold">চূড়ান্ত পর্যালোচনা</h3>
            <p>
              <strong>নাম:</strong> {name}
            </p>
            <p>
              <strong>মোবাইল:</strong> {mobile}
            </p>
            <p>
              <strong>নির্বাচিত জেলা:</strong>{" "}
              {chosenDistrict?.districtNameBn ||
                chosenDistrict?.districtName ||
                "-"}
            </p>
            <p>
              <strong>মসজিদ/প্রতিষ্ঠান:</strong> {mosqueName || "-"}
            </p>
            <p>
              <strong>শিক্ষাগত যোগ্যতা:</strong> {education || "-"}
            </p>
            <p>
              <strong>অভিজ্ঞতা:</strong> {experienceYears || "-"} বছর
            </p>
          </div>
        )}
      </Card>

      <div className="flex items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={step === 0 || busy}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
        >
          পূর্ববর্তী
        </Button>

        {step < STEPS.length - 1 ? (
          <Button
            type="button"
            variant="primary"
            disabled={busy}
            onClick={() => {
              const next = step + 1;
              if (validateStep(next)) setStep(next);
            }}
          >
            পরবর্তী ধাপ
          </Button>
        ) : (
          <Button
            type="button"
            variant="primary"
            disabled={busy}
            onClick={handleSubmit}
          >
            {busy ? "জমা হচ্ছে..." : "আবেদন জমা দিন"}
          </Button>
        )}
      </div>
    </div>
  );
}
