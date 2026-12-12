"use client";

// Module: Event Management Admin
// Purpose: Manage participant contact inquiries and add internal coordinator notes for applicants.
// Key Features: Inquiries triage, status filter, applicant notes drawer, timestamped author attribution.

import React, { useState } from "react";
import { CloseIcon } from "./AdminIcons";
import { getCsrfToken } from "@/lib/csrf";

export interface Inquiry {
  id: string;
  senderName: string;
  email: string;
  mobile: string;
  subject: string;
  message: string;
  status: string;
  createdAt: string;
}

export interface Note {
  id: string;
  submissionId: string;
  authorName: string;
  note: string;
  createdAt: string;
}

interface Props {
  eventId: string;
  inquiries: Inquiry[];
}

export default function EventInquiriesAndNotes({
  eventId,
  inquiries: initialInquiries,
}: Props) {
  const [inquiries] = useState<Inquiry[]>(initialInquiries);
  const [filter, setFilter] = useState<string>("ALL");

  // Note creation modal state
  const [activeSubmissionId, setActiveSubmissionId] = useState<string>("");
  const [applicantNotes, setApplicantNotes] = useState<Note[]>([]);
  const [newNote, setNewNote] = useState<string>("");
  const [isSubmittingNote, setIsSubmittingNote] = useState<boolean>(false);
  const [isNotesModalOpen, setIsNotesModalOpen] = useState<boolean>(false);

  const filteredInquiries = inquiries.filter((inq) => {
    if (filter === "ALL") return true;
    return inq.status === filter;
  });

  const handleOpenNotes = async (submissionId: string) => {
    setActiveSubmissionId(submissionId);
    setIsNotesModalOpen(true);
    try {
      const res = await fetch(
        `/api/events/${eventId}/applicants/${submissionId}/notes`,
      );
      if (res.ok) {
        const data = await res.json();
        setApplicantNotes(data);
      }
    } catch {
      // Default to empty list
      setApplicantNotes([]);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNote.trim()) return;

    setIsSubmittingNote(true);
    try {
      const csrf = getCsrfToken();
      const res = await fetch(
        `/api/events/${eventId}/applicants/${activeSubmissionId}/notes`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...(csrf ? { "x-csrf-token": csrf } : {}),
          },
          body: JSON.stringify({ note: newNote }),
        },
      );
      if (res.ok) {
        const created = await res.json();
        setApplicantNotes([created, ...applicantNotes]);
        setNewNote("");
      }
    } catch (err) {
      console.error("Failed to create note:", err);
    } finally {
      setIsSubmittingNote(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Filter and Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-xs">
        <div>
          <h3 className="font-semibold text-[#0F2920]">
            Event Inquiries & Helpdesk
          </h3>
          <p className="text-xs text-[#3F564C]">
            Attendee questions and internal applicant remarks
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-[#3F564C]">
            Status:
          </label>
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="text-xs border border-[#0F2920]/15 rounded-lg p-1.5 bg-[#FAF7F1] text-[#0F2920] focus:outline-none focus:border-[#007A3D]"
          >
            <option value="ALL">All Inquiries</option>
            <option value="NEW">New</option>
            <option value="READ">Read</option>
            <option value="RESOLVED">Resolved</option>
          </select>
        </div>
      </div>

      {/* Inquiries Table */}
      <div className="bg-white border border-[#0F2920]/12 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#FAF7F1] text-left border-b border-[#0F2920]/12 text-xs text-[#264A3D] font-semibold">
                <th className="p-3">Sender</th>
                <th className="p-3">Contact</th>
                <th className="p-3">Subject & Message</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0F2920]/8">
              {filteredInquiries.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="p-6 text-center text-[#3F564C] text-xs"
                  >
                    No inquiries recorded for this filter.
                  </td>
                </tr>
              ) : (
                filteredInquiries.map((inq) => (
                  <tr key={inq.id} className="hover:bg-[#FAF7F1]/80 text-xs">
                    <td className="p-3 font-medium text-[#0F2920]">
                      {inq.senderName}
                    </td>
                    <td className="p-3 text-[#264A3D]">
                      <div>{inq.mobile}</div>
                      <div className="text-[11px] text-[#3F564C]">
                        {inq.email}
                      </div>
                    </td>
                    <td className="p-3 max-w-sm">
                      <div className="font-semibold text-[#0F2920]">
                        {inq.subject}
                      </div>
                      <div className="text-[#3F564C] line-clamp-2 mt-0.5">
                        {inq.message}
                      </div>
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          inq.status === "NEW"
                            ? "bg-[#FEF3C7] text-[#92400E]"
                            : inq.status === "RESOLVED"
                              ? "bg-[#EBF5EF] text-[#005C2E]"
                              : "bg-[#FAF7F1] text-[#264A3D]"
                        }`}
                      >
                        {inq.status}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => handleOpenNotes(inq.id)}
                        className="px-2.5 py-1 text-xs bg-[#FAF7F1] hover:bg-[#EBF5EF] text-[#0F2920] border border-[#0F2920]/15 rounded-md transition font-medium"
                      >
                        Internal Notes
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Internal Notes Modal */}
      {isNotesModalOpen && (
        <div className="fixed inset-0 bg-[#0B462C]/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#0F2920]/15 max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex justify-between items-center border-b border-[#0F2920]/10 pb-3">
              <h4 className="font-semibold text-[#0F2920] text-sm">
                Internal Applicant Notes
              </h4>
              <button
                onClick={() => setIsNotesModalOpen(false)}
                className="text-[#3F564C] hover:text-[#0F2920] p-1"
                aria-label="বন্ধ করুন"
              >
                <CloseIcon />
              </button>
            </div>

            <form onSubmit={handleAddNote} className="space-y-2">
              <textarea
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                rows={3}
                placeholder="Write private coordinator remark..."
                className="w-full text-xs border border-[#0F2920]/15 bg-[#FAF7F1] rounded-lg p-2.5 focus:bg-white focus:ring-2 focus:ring-[#007A3D]/20 focus:border-[#007A3D] focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isSubmittingNote || !newNote.trim()}
                  className="px-3.5 py-1.5 bg-[#007A3D] hover:bg-[#005C2E] disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors"
                >
                  {isSubmittingNote ? "Saving..." : "Add Note"}
                </button>
              </div>
            </form>

            <div className="border-t border-[#0F2920]/10 pt-3 space-y-2 max-h-48 overflow-y-auto">
              <span className="text-xs font-semibold text-[#3F564C]">
                Existing Remarks
              </span>
              {applicantNotes.length === 0 ? (
                <p className="text-xs text-[#3F564C]">No notes written yet.</p>
              ) : (
                applicantNotes.map((n) => (
                  <div
                    key={n.id}
                    className="bg-[#FAF7F1] p-2.5 rounded-lg border border-[#0F2920]/10 text-xs space-y-1"
                  >
                    <div className="flex justify-between text-[11px] text-[#3F564C]">
                      <span className="font-semibold text-[#0F2920]">
                        {n.authorName}
                      </span>
                      <span>{new Date(n.createdAt).toLocaleDateString()}</span>
                    </div>
                    <p className="text-[#1E3A2F]">{n.note}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
