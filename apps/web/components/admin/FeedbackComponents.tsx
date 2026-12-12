"use client";

// Module: Administrative Feedback Components
// Purpose: Reusable accessible dialogs and notifications with calm institutional design

import React, { useEffect } from "react";
import { CheckIcon, CloseIcon } from "./AdminIcons";

interface DialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
}

export function ConfirmationDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "নিশ্চিত করুন",
  cancelLabel = "বাতিল",
  isDestructive = false,
}: DialogProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) onClose();
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-[#0B462C]/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl shadow-xl border border-[#0F2920]/15 max-w-md w-full p-6 space-y-4">
        <div className="flex items-start gap-3.5">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center text-base font-semibold shrink-0 ${
              isDestructive
                ? "bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]"
                : "bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/25"
            }`}
          >
            {isDestructive ? "!" : "i"}
          </div>
          <div>
            <h2 className="font-semibold text-base text-[#0F2920] tracking-tight">
              {title}
            </h2>
            <p className="mt-1 text-xs text-[#3F564C] leading-relaxed">
              {message}
            </p>
          </div>
        </div>

        <div className="flex justify-end items-center gap-2.5 pt-2 border-t border-[#0F2920]/10">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-semibold text-[#1E3A2F] hover:bg-[#FAF7F1] rounded-lg border border-[#0F2920]/15 transition cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 text-xs font-semibold text-white rounded-lg shadow-xs transition cursor-pointer ${
              isDestructive
                ? "bg-[#B91C1C] hover:bg-[#991B1B]"
                : "bg-[#007A3D] hover:bg-[#005C2E]"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Toast({
  message,
  type,
  onClose,
}: {
  message: string;
  type: "success" | "error" | "info";
  onClose?: () => void;
}) {
  return (
    <div
      role="status"
      className={`fixed bottom-5 right-5 z-50 py-3 px-4 rounded-xl shadow-lg border flex items-center gap-2.5 text-xs font-semibold ${
        type === "success"
          ? "bg-[#0B462C] text-white border-[#F2B84B]/40"
          : type === "error"
            ? "bg-[#7F1D1D] text-white border-[#991B1B]"
            : "bg-[#0F2920] text-white border-[#007A3D]/40"
      }`}
    >
      {type === "success" ? (
        <CheckIcon />
      ) : type === "error" ? (
        <CloseIcon />
      ) : (
        <span>i</span>
      )}
      <span>{message}</span>
      {onClose && (
        <button
          onClick={onClose}
          className="ml-2 text-white/70 hover:text-white"
          aria-label="Close"
        >
          <CloseIcon className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
