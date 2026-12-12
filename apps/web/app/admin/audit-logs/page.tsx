"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Badge, Button, Input, Modal } from "@/components/ui";

interface AuditLogRow {
  id: string;
  adminId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  details: Record<string, unknown>;
  createdAt: string;
}

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (typeof window !== "undefined") {
    const token =
      localStorage.getItem("token") || localStorage.getItem("admin_token");
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Filters
  const [actor, setActor] = useState("");
  const [action, setAction] = useState("");
  const [entity, setEntity] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Detail modal
  const [selectedLog, setSelectedLog] = useState<AuditLogRow | null>(null);
  const [exporting, setExporting] = useState(false);

  const buildQueryString = useCallback(
    (targetPage: number) => {
      const params = new URLSearchParams();
      params.set("page", String(targetPage));
      params.set("limit", "25");
      if (actor.trim()) params.set("actor", actor.trim());
      if (action.trim()) params.set("action", action.trim());
      if (entity.trim()) params.set("entity", entity.trim());
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
      return params.toString();
    },
    [actor, action, entity, dateFrom, dateTo],
  );

  const fetchLogs = useCallback(
    async (targetPage = 1) => {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(
          `/api/admin/audit-logs?${buildQueryString(targetPage)}`,
          {
            credentials: "include",
            headers: getAuthHeaders(),
          },
        );
        if (!res.ok) {
          throw new Error(
            res.status === 403
              ? "অডিট লগ দেখার অনুমতি আপনার নেই (audit.view প্রয়োজন)।"
              : "অডিট লগ লোড করতে ব্যর্থ হয়েছে",
          );
        }
        const json = await res.json();
        setLogs(Array.isArray(json.data) ? json.data : []);
        setPage(json.page || targetPage);
        setTotalPages(json.totalPages || 1);
        setTotal(json.total || 0);
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "অডিট লগ লোড করতে সমস্যা হয়েছে",
        );
      } finally {
        setLoading(false);
      }
    },
    [buildQueryString],
  );

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await fetch("/api/admin/audit-logs?page=1&limit=25", {
          credentials: "include",
          headers: getAuthHeaders(),
        });
        if (!res.ok) {
          throw new Error(
            res.status === 403
              ? "অডিট লগ দেখার অনুমতি আপনার নেই (audit.view প্রয়োজন)।"
              : "অডিট লগ লোড করতে ব্যর্থ হয়েছে",
          );
        }
        const json = await res.json();
        if (active) {
          setLogs(Array.isArray(json.data) ? json.data : []);
          setPage(json.page || 1);
          setTotalPages(json.totalPages || 1);
          setTotal(json.total || 0);
        }
      } catch (err: unknown) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "অডিট লগ লোড করতে সমস্যা হয়েছে",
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

  const handleExportCsv = async () => {
    setExporting(true);
    setError("");
    try {
      const res = await fetch(
        `/api/admin/audit-logs/export?${buildQueryString(1)}`,
        {
          credentials: "include",
          headers: getAuthHeaders(),
        },
      );
      if (!res.ok) {
        throw new Error("CSV এক্সপোর্ট ব্যর্থ হয়েছে");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "audit-logs.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      await fetchLogs(page);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "CSV এক্সপোর্ট ব্যর্থ হয়েছে");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 md:p-6 rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
        <div>
          <h1 className="text-xl md:text-2xl font-semibold text-[#0F2920]">
            সিস্টেম অডিট লগ (Audit Logs)
          </h1>
          <p className="text-xs text-[#3F564C] mt-1">
            সকল প্রশাসনিক কার্যক্রম ও নিরাপত্তা ইভেন্টের অপরিবর্তনীয় (Append-only)
            রেকর্ড। মোট রেকর্ড: {total}টি।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            disabled={exporting}
            onClick={handleExportCsv}
            data-testid="audit-export-csv-btn"
          >
            {exporting ? "এক্সপোর্ট হচ্ছে..." : "CSV এক্সপোর্ট"}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => fetchLogs(page)}>
            রিফ্রেশ
          </Button>
        </div>
      </div>

      {error && (
        <div
          className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm"
          data-testid="audit-error-msg"
        >
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-xs grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-3 items-end">
        <div>
          <label className="block text-[11px] font-semibold text-[#3F564C] mb-1">
            অ্যাক্টর (ইমেইল/আইডি)
          </label>
          <Input
            value={actor}
            onChange={(e) => setActor(e.target.value)}
            placeholder="admin@..."
            data-testid="audit-filter-actor"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#3F564C] mb-1">
            কার্যক্রম (Action)
          </label>
          <Input
            value={action}
            onChange={(e) => setAction(e.target.value)}
            placeholder="SETTINGS_UPDATED"
            data-testid="audit-filter-action"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#3F564C] mb-1">
            এনটিটি (Entity)
          </label>
          <Input
            value={entity}
            onChange={(e) => setEntity(e.target.value)}
            placeholder="SystemSetting / AdminUser"
            data-testid="audit-filter-entity"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#3F564C] mb-1">
            শুরুর তারিখ
          </label>
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#3F564C] mb-1">
            শেষের তারিখ
          </label>
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
        </div>
        <div className="flex gap-2">
          <Button
            variant="primary"
            size="sm"
            onClick={() => fetchLogs(1)}
            data-testid="audit-filter-apply-btn"
          >
            খুঁজুন
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setActor("");
              setAction("");
              setEntity("");
              setDateFrom("");
              setDateTo("");
              fetchLogs(1);
            }}
          >
            রিসেট
          </Button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-sm text-[#3F564C]">
            অডিট লগ লোড হচ্ছে...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#3F564C]">
            কোনো অডিট রেকর্ড পাওয়া যায়নি।
          </div>
        ) : (
          <table
            className="w-full text-left border-collapse text-sm"
            data-testid="audit-logs-table"
          >
            <thead>
              <tr className="border-b border-[#0F2920]/10 bg-[#FAF7F1] text-xs font-semibold text-[#3F564C]">
                <th className="py-3 px-4">সময়</th>
                <th className="py-3 px-4">অ্যাক্টর</th>
                <th className="py-3 px-4">কার্যক্রম</th>
                <th className="py-3 px-4">এনটিটি</th>
                <th className="py-3 px-4 text-right">বিস্তারিত</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0F2920]/8">
              {logs.map((row) => {
                const det =
                  row.details && typeof row.details === "object"
                    ? (row.details as Record<string, unknown>)
                    : {};
                return (
                  <tr key={row.id} className="hover:bg-[#FAF7F1]/60">
                    <td className="py-3 px-4 text-xs whitespace-nowrap text-[#3F564C]">
                      {new Date(row.createdAt).toLocaleString("bn-BD")}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-medium text-[#0F2920]">
                        {row.actorEmail}
                      </div>
                      <div className="text-[11px] text-[#3F564C]">
                        {row.actorRole}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant="neutral">{row.action}</Badge>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#3F564C]">
                      {det.entityType ? String(det.entityType) : "—"}
                      {det.entityId
                        ? ` (${String(det.entityId).slice(0, 12)})`
                        : ""}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setSelectedLog(row)}
                        data-testid={`audit-detail-btn-${row.id}`}
                      >
                        বিস্তারিত
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-[#0F2920]/10 text-xs text-[#3F564C]">
          <span>
            পৃষ্ঠা {page} / {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => fetchLogs(page - 1)}
            >
              পূর্ববর্তী
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => fetchLogs(page + 1)}
            >
              পরবর্তী
            </Button>
          </div>
        </div>
      </div>

      {/* Detail Modal */}
      <Modal
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="অডিট লগ বিস্তারিত"
        size="lg"
      >
        {selectedLog && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2 bg-[#FAF7F1] p-3 rounded-xl">
              <div>
                <strong>ID:</strong> {selectedLog.id}
              </div>
              <div>
                <strong>সময়:</strong>{" "}
                {new Date(selectedLog.createdAt).toLocaleString("bn-BD")}
              </div>
              <div>
                <strong>অ্যাক্টর:</strong> {selectedLog.actorEmail} (
                {selectedLog.actorRole})
              </div>
              <div>
                <strong>কার্যক্রম:</strong> {selectedLog.action}
              </div>
            </div>
            <div>
              <strong className="block mb-1">Details Payload:</strong>
              <pre
                className="bg-[#0F2920] text-[#EBF5EF] p-3 rounded-xl overflow-x-auto text-[11px]"
                data-testid="audit-detail-json"
              >
                {JSON.stringify(selectedLog.details, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
