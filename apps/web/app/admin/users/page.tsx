"use client";

// Module: Admin Users Management Page
// Purpose: Full lifecycle management for administrative operators, roles, lockout states, TOTP, and sessions
// Key Features: Create user, role management (super_admin), deactivate/reactivate, unlock, reset TOTP, force logout

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Badge, Button, Input, Modal, Select } from "@/components/ui";

interface AdminUserRow {
  id: string;
  email: string;
  role: string;
  totpEnabled: boolean;
  isActive: boolean;
  mustChangePassword: boolean;
  failedLoginCount: number;
  lockedUntil: string | null;
  isLocked?: boolean;
  lastLoginAt: string | null;
}

interface CurrentActor {
  id: string;
  email: string;
  role: string;
}

const ROLE_OPTIONS = [
  { value: "super_admin", label: "সুপার অ্যাডমিন (super_admin)" },
  { value: "admin", label: "অ্যাডমিন (admin)" },
  { value: "event_manager", label: "ইভেন্ট ম্যানেজার (event_manager)" },
  { value: "staff", label: "স্টাফ (staff)" },
  { value: "editor", label: "এডিটর (editor)" },
  { value: "reviewer", label: "রিভিউয়ার (reviewer)" },
];

function getAuthHeaders(withJson = true): Record<string, string> {
  const headers: Record<string, string> = {};
  if (withJson) headers["Content-Type"] = "application/json";
  if (typeof window !== "undefined") {
    const token =
      localStorage.getItem("token") || localStorage.getItem("admin_token");
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const csrfMatch = document.cookie.match(
      /(?:^|;\s*)admin_csrf_token=([^;]+)/,
    );
    if (csrfMatch) headers["x-csrf-token"] = decodeURIComponent(csrfMatch[1]);
  }
  return headers;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [actor, setActor] = useState<CurrentActor | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  // Create user modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState("admin");
  const [tempPassword, setTempPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  // Confirmation modal for Reset TOTP / Force Logout
  const [confirmAction, setConfirmAction] = useState<{
    type: "reset-totp" | "force-logout";
    user: AdminUserRow;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [usersRes, meRes] = await Promise.all([
        fetch("/api/admin/users", {
          credentials: "include",
          headers: getAuthHeaders(false),
        }),
        fetch("/api/auth/admin/me", {
          credentials: "include",
          headers: getAuthHeaders(false),
        }),
      ]);

      if (!usersRes.ok) {
        throw new Error("অ্যাডমিন ব্যবহারকারীদের তালিকা লোড করতে ব্যর্থ হয়েছে");
      }
      const data = await usersRes.json();
      setUsers(data.users || []);

      if (meRes.ok) {
        const meJson = await meRes.json();
        if (meJson?.user) setActor(meJson.user);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "তথ্য লোড করতে সমস্যা হয়েছে");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [usersRes, meRes] = await Promise.all([
          fetch("/api/admin/users", {
            credentials: "include",
            headers: getAuthHeaders(false),
          }),
          fetch("/api/auth/admin/me", {
            credentials: "include",
            headers: getAuthHeaders(false),
          }),
        ]);
        if (!usersRes.ok) {
          throw new Error("অ্যাডমিন ব্যবহারকারীদের তালিকা লোড করতে ব্যর্থ হয়েছে");
        }
        const data = await usersRes.json();
        if (active) setUsers(data.users || []);
        if (meRes.ok) {
          const meJson = await meRes.json();
          if (active && meJson?.user) setActor(meJson.user);
        }
      } catch (err: unknown) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "তথ্য লোড করতে সমস্যা হয়েছে",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError("");
    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          email: newEmail.trim(),
          role: newRole,
          temporaryPassword: tempPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "নতুন অ্যাডমিন তৈরি ব্যর্থ হয়েছে");
      }
      setCreateOpen(false);
      setNewEmail("");
      setNewRole("admin");
      setTempPassword("");
      setStatusMsg(
        `${json.email} তৈরি হয়েছে। প্রথম লগইনে পাসওয়ার্ড পরিবর্তন ও TOTP সেটআপ বাধ্যতামূলক।`,
      );
      await fetchData();
    } catch (err: unknown) {
      setCreateError(
        err instanceof Error ? err.message : "ব্যবহারকারী তৈরি ব্যর্থ হয়েছে",
      );
    } finally {
      setCreating(false);
    }
  };

  const handleRoleChange = async (user: AdminUserRow, role: string) => {
    if (role === user.role) return;
    setError("");
    setStatusMsg("");
    try {
      const res = await fetch(`/api/admin/users/${user.id}/role`, {
        method: "PATCH",
        credentials: "include",
        headers: getAuthHeaders(true),
        body: JSON.stringify({ role }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "রোল পরিবর্তন ব্যর্থ হয়েছে");
      }
      setStatusMsg(`${user.email}-এর রোল ${role}-এ পরিবর্তন করা হয়েছে।`);
      await fetchData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "রোল পরিবর্তন ব্যর্থ হয়েছে");
    }
  };

  const handleToggleStatus = async (user: AdminUserRow) => {
    setError("");
    setStatusMsg("");
    const nextActive = !user.isActive;
    try {
      const res = await fetch(`/api/admin/users/${user.id}/status`, {
        method: "PATCH",
        credentials: "include",
        headers: getAuthHeaders(true),
        body: JSON.stringify({ isActive: nextActive }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে");
      }
      setStatusMsg(
        nextActive
          ? `${user.email} পুনরায় সক্রিয় করা হয়েছে।`
          : `${user.email} নিষ্ক্রিয় করা হয়েছে।`,
      );
      await fetchData();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে",
      );
    }
  };

  const handleUnlock = async (user: AdminUserRow) => {
    setError("");
    setStatusMsg("");
    try {
      const res = await fetch(`/api/admin/users/${user.id}/unlock`, {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(false),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "অ্যাকাউন্ট আনলক ব্যর্থ হয়েছে");
      }
      setStatusMsg(`${user.email} আনলক করা হয়েছে।`);
      await fetchData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "আনলক করতে সমস্যা হয়েছে");
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    setActionBusy(true);
    setError("");
    setStatusMsg("");
    const { type, user } = confirmAction;
    try {
      const res = await fetch(`/api/admin/users/${user.id}/${type}`, {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(false),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "অপারেশন ব্যর্থ হয়েছে");
      }
      setConfirmAction(null);
      setStatusMsg(
        type === "reset-totp"
          ? `${user.email}-এর TOTP রিসেট করা হয়েছে।`
          : `${user.email}-এর সকল সেশন থেকে লগআউট সম্পন্ন হয়েছে।`,
      );
      await fetchData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "অপারেশন ব্যর্থ হয়েছে");
      setConfirmAction(null);
    } finally {
      setActionBusy(false);
    }
  };

  const isSuperAdmin = actor?.role === "super_admin";

  const filteredUsers = users.filter(
    (u) =>
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      u.role.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 md:p-6 rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
        <div>
          <h1 className="text-xl md:text-2xl font-semibold text-[#0F2920] tracking-tight">
            অ্যাডমিন ব্যবহারকারী ব্যবস্থাপনা (Admin Users)
          </h1>
          <p className="text-xs text-[#3F564C] mt-1">
            অ্যাডমিন অ্যাকাউন্ট তৈরি, রোল নিয়ন্ত্রণ, লক আনলক, TOTP রিসেট ও সেশন
            ব্যবস্থাপনা করুন।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isSuperAdmin && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setCreateError("");
                setCreateOpen(true);
              }}
              data-testid="user-create-open-btn"
            >
              নতুন অ্যাডমিন তৈরি
            </Button>
          )}
          <Link
            href="/admin/totp-setup"
            className="inline-flex items-center gap-1.5 border border-[#007A3D]/30 bg-[#EBF5EF] hover:bg-[#D9EDE1] text-[#005C2E] text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors"
          >
            ২-ধাপ যাচাইকরণ সেটআপ
          </Link>
          <Button variant="secondary" size="sm" onClick={fetchData}>
            রিফ্রেশ
          </Button>
        </div>
      </div>

      {statusMsg && (
        <div
          className="bg-[#EBF5EF] border border-[#007A3D]/25 text-[#005C2E] px-4 py-3 rounded-xl text-sm flex items-center justify-between"
          data-testid="users-status-msg"
        >
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg("")}
            className="text-xs underline"
          >
            বন্ধ করুন
          </button>
        </div>
      )}

      {error && (
        <div
          className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm"
          data-testid="users-error-msg"
        >
          {error}
        </div>
      )}

      {/* Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-xs">
        <Input
          type="text"
          placeholder="ইমেইল বা রোল দিয়ে অনুসন্ধান করুন..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          data-testid="users-search-input"
        />
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-sm text-[#3F564C]">
            ব্যবহারকারীর তালিকা লোড হচ্ছে...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#3F564C]">
            কোনো অ্যাডমিন ব্যবহারকারী পাওয়া যায়নি।
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#0F2920]/10 bg-[#FAF7F1] text-xs font-semibold text-[#3F564C]">
                <th className="py-3 px-4">ইমেইল</th>
                <th className="py-3 px-4">রোল</th>
                <th className="py-3 px-4">অবস্থা</th>
                <th className="py-3 px-4">TOTP / নিরাপত্তা</th>
                <th className="py-3 px-4 text-right">কার্যক্রম</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0F2920]/8 text-sm">
              {filteredUsers.map((u) => {
                const isSelf = actor?.id === u.id;
                const locked =
                  u.isLocked ||
                  (u.lockedUntil
                    ? new Date(u.lockedUntil) > new Date()
                    : false);

                return (
                  <tr
                    key={u.id}
                    data-testid={`admin-user-row-${u.email}`}
                    className="hover:bg-[#FAF7F1]/60"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#0F2920]">
                        {u.email}{" "}
                        {isSelf && (
                          <span className="text-[11px] text-[#007A3D] font-semibold">
                            (আপনি)
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#3F564C]">
                        শেষ লগইন:{" "}
                        {u.lastLoginAt
                          ? new Date(u.lastLoginAt).toLocaleString("bn-BD")
                          : "এখনও লগইন করেননি"}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      {isSuperAdmin && !isSelf ? (
                        <Select
                          value={u.role}
                          onChange={(e) => handleRoleChange(u, e.target.value)}
                          options={ROLE_OPTIONS}
                          data-testid={`user-role-select-${u.email}`}
                        />
                      ) : (
                        <Badge variant="neutral">{u.role}</Badge>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant={u.isActive ? "success" : "error"}>
                          {u.isActive ? "সক্রিয়" : "নিষ্ক্রিয়"}
                        </Badge>
                        {locked && <Badge variant="error">লকড</Badge>}
                        {u.mustChangePassword && (
                          <Badge variant="warning">পাসওয়ার্ড পরিবর্তন বাকি</Badge>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <Badge variant={u.totpEnabled ? "success" : "warning"}>
                        {u.totpEnabled ? "TOTP সক্রিয়" : "TOTP সেটআপ বাকি"}
                      </Badge>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {locked && (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleUnlock(u)}
                            data-testid={`user-unlock-btn-${u.email}`}
                          >
                            আনলক
                          </Button>
                        )}
                        {!isSelf && (
                          <Button
                            variant={u.isActive ? "destructive" : "secondary"}
                            size="sm"
                            onClick={() => handleToggleStatus(u)}
                            data-testid={`user-status-btn-${u.email}`}
                          >
                            {u.isActive ? "নিষ্ক্রিয় করুন" : "সক্রিয় করুন"}
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setConfirmAction({ type: "reset-totp", user: u })
                          }
                          data-testid={`user-reset-totp-btn-${u.email}`}
                        >
                          TOTP রিসেট
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setConfirmAction({ type: "force-logout", user: u })
                          }
                          data-testid={`user-force-logout-btn-${u.email}`}
                        >
                          ফোর্স লগআউট
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Create Admin User Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="নতুন অ্যাডমিন তৈরি করুন"
        size="md"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          {createError && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-xs">
              {createError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#0F2920] mb-1">
              ইমেইল *
            </label>
            <Input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="admin@assunnah.org"
              required
              data-testid="create-user-email"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F2920] mb-1">
              রোল *
            </label>
            <Select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              options={ROLE_OPTIONS}
              data-testid="create-user-role"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F2920] mb-1">
              অস্থায়ী পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর) *
            </label>
            <Input
              type="password"
              value={tempPassword}
              onChange={(e) => setTempPassword(e.target.value)}
              minLength={8}
              required
              data-testid="create-user-password"
            />
            <p className="text-[11px] text-[#3F564C] mt-1">
              প্রথমবার লগইনে ব্যবহারকারীকে পাসওয়ার্ড পরিবর্তন ও TOTP সেটআপ করতে হবে।
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setCreateOpen(false)}
            >
              বাতিল
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={creating}
              data-testid="create-user-submit-btn"
            >
              {creating ? "তৈরি হচ্ছে..." : "তৈরি করুন"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Confirmation Modal for Reset TOTP / Force Logout */}
      <Modal
        isOpen={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={
          confirmAction?.type === "reset-totp"
            ? "TOTP রিসেট নিশ্চিতকরণ"
            : "ফোর্স লগআউট নিশ্চিতকরণ"
        }
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#0F2920]">
            {confirmAction?.type === "reset-totp" ? (
              <>
                আপনি কি নিশ্চিত যে <strong>{confirmAction.user.email}</strong>-এর
                ২-ধাপ যাচাইকরণ (TOTP) রিসেট করতে চান? ব্যবহারকারীকে পরবর্তী লগইনে
                পুনরায় TOTP সেটআপ করতে হবে।
              </>
            ) : (
              <>
                আপনি কি নিশ্চিত যে <strong>{confirmAction?.user.email}</strong>
                -এর সকল চলমান সেশন বাতিল (Force Logout) করতে চান?
              </>
            )}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmAction(null)}
            >
              বাতিল
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={actionBusy}
              onClick={handleConfirmAction}
              data-testid="user-action-confirm-btn"
            >
              {actionBusy ? "প্রক্রিয়াধীন..." : "নিশ্চিত করুন"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
