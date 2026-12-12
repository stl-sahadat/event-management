"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui";

export default function AdminChangePasswordPage() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (newPassword.length < 8) {
      setError("নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("নতুন পাসওয়ার্ড এবং নিশ্চিতকরণ মিলছে না");
      return;
    }

    setLoading(true);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      const localToken =
        typeof window !== "undefined"
          ? localStorage.getItem("token") || localStorage.getItem("admin_token")
          : null;
      if (localToken) headers["Authorization"] = `Bearer ${localToken}`;
      const csrfMatch = document.cookie.match(
        /(?:^|;\s*)admin_csrf_token=([^;]+)/,
      );
      if (csrfMatch) headers["x-csrf-token"] = decodeURIComponent(csrfMatch[1]);

      const res = await fetch("/api/auth/admin/change-password", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "পাসওয়ার্ড পরিবর্তন ব্যর্থ হয়েছে");
      }

      if (data.totpEnabled === false) {
        router.push("/admin/totp-setup");
      } else {
        router.push("/admin");
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "পাসওয়ার্ড পরিবর্তন ব্যর্থ হয়েছে",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-10 bg-white p-6 rounded-2xl border border-[#0F2920]/12 shadow-sm space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[#0F2920]">
          পাসওয়ার্ড পরিবর্তন আবশ্যক
        </h1>
        <p className="text-xs text-[#3F564C] mt-1">
          প্রথমবার লগইনের নিরাপত্তার জন্য অনুগ্রহ করে আপনার অস্থায়ী পাসওয়ার্ড পরিবর্তন
          করুন।
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-xs">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-[#0F2920] mb-1">
            বর্তমান / অস্থায়ী পাসওয়ার্ড
          </label>
          <Input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
            data-testid="change-pw-current"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#0F2920] mb-1">
            নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)
          </label>
          <Input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            minLength={8}
            data-testid="change-pw-new"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#0F2920] mb-1">
            নতুন পাসওয়ার্ড নিশ্চিত করুন
          </label>
          <Input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            minLength={8}
            data-testid="change-pw-confirm"
          />
        </div>
        <Button
          type="submit"
          variant="primary"
          disabled={loading}
          className="w-full"
          data-testid="change-pw-submit"
        >
          {loading ? "পরিবর্তন হচ্ছে..." : "পাসওয়ার্ড সংরক্ষণ করুন"}
        </Button>
      </form>
    </div>
  );
}
