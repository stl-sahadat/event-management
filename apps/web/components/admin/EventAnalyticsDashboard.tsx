"use client";

// Module: Event Management Admin
// Purpose: Live dashboard displaying analytics, timeline, demographic distribution, screening results, and message metrics.
// Key Features: Metric cards, capacity progress bar, timeline bar chart, district/category distributions.

import React from "react";
import { RefreshIcon } from "./AdminIcons";

export interface AnalyticsData {
  eventId: string;
  eventTitle: string;
  totalSeats: number;
  seatsFilled: number;
  occupancyPercentage: number;
  totalApplications: number;
  applicationsTimeline: { date: string; count: number }[];
  districtDistribution: { district: string; count: number }[];
  categoryDistribution: { category: string; count: number }[];
  screeningResults: {
    eligible: number;
    waitlist: number;
    notEligible: number;
    pending: number;
  };
  messagesDelivery: {
    total: number;
    sent: number;
    delivered: number;
    failed: number;
  };
}

interface Props {
  data: AnalyticsData;
  isLoading?: boolean;
  onRefresh?: () => void;
}

export default function EventAnalyticsDashboard({
  data,
  isLoading,
  onRefresh,
}: Props) {
  const maxTimelineCount = Math.max(
    ...data.applicationsTimeline.map((t) => t.count),
    1,
  );
  const maxDistrictCount = Math.max(
    ...data.districtDistribution.map((d) => d.count),
    1,
  );

  return (
    <div className="space-y-6">
      {/* Top Bar Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-xs">
        <div>
          <h2 className="text-xl font-semibold text-[#0F2920]">
            {data.eventTitle}
          </h2>
          <p className="text-xs text-[#3F564C]">
            Live Event Operations & Screening Intelligence
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={isLoading}
          className="px-3.5 py-2 bg-[#EBF5EF] text-[#005C2E] hover:bg-[#D9EFE2] border border-[#007A3D]/25 rounded-lg text-xs font-semibold transition flex items-center gap-2"
        >
          <span
            className={isLoading ? "animate-spin inline-flex" : "inline-flex"}
          >
            <RefreshIcon className="w-3.5 h-3.5" />
          </span>
          {isLoading ? "Updating..." : "Refresh Metrics"}
        </button>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Applications */}
        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-xs">
          <span className="text-xs font-semibold text-[#3F564C]">
            Total Applications
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-semibold text-[#0F2920]">
              {data.totalApplications}
            </span>
            <span className="text-xs px-2 py-0.5 bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/20 rounded-md font-medium">
              Verified
            </span>
          </div>
          <p className="mt-1 text-xs text-[#3F564C]">
            All submitted applicant forms
          </p>
        </div>

        {/* Card 2: Seats Filled & Capacity */}
        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-xs">
          <span className="text-xs font-semibold text-[#3F564C]">
            Seat Occupancy
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-semibold text-[#0F2920]">
              {data.seatsFilled}{" "}
              <span className="text-sm font-normal text-[#3F564C]">
                / {data.totalSeats}
              </span>
            </span>
            <span className="text-xs font-semibold text-[#005C2E]">
              {data.occupancyPercentage}%
            </span>
          </div>
          <div className="w-full bg-[#FAF7F1] border border-[#0F2920]/10 rounded-full h-2 mt-2 overflow-hidden">
            <div
              className={`h-2 rounded-full transition-all duration-500 ${
                data.occupancyPercentage >= 100
                  ? "bg-[#B91C1C]"
                  : "bg-[#007A3D]"
              }`}
              style={{ width: `${Math.min(data.occupancyPercentage, 100)}%` }}
            />
          </div>
        </div>

        {/* Card 3: Screening Pipeline */}
        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-xs">
          <span className="text-xs font-semibold text-[#3F564C]">
            Screening Pipeline
          </span>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <div className="bg-[#EBF5EF] text-[#005C2E] p-1.5 rounded font-medium">
              Eligible:{" "}
              <span className="font-semibold">
                {data.screeningResults.eligible}
              </span>
            </div>
            <div className="bg-[#FEF3C7] text-[#92400E] p-1.5 rounded font-medium">
              Waitlist:{" "}
              <span className="font-semibold">
                {data.screeningResults.waitlist}
              </span>
            </div>
            <div className="bg-[#FEF2F2] text-[#991B1B] p-1.5 rounded font-medium">
              Rejected:{" "}
              <span className="font-semibold">
                {data.screeningResults.notEligible}
              </span>
            </div>
            <div className="bg-[#FAF7F1] text-[#264A3D] p-1.5 rounded font-medium">
              Pending:{" "}
              <span className="font-semibold">
                {data.screeningResults.pending}
              </span>
            </div>
          </div>
        </div>

        {/* Card 4: Messages Delivery */}
        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-xs">
          <span className="text-xs font-semibold text-[#3F564C]">
            Notifications Sent
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-semibold text-[#0F2920]">
              {data.messagesDelivery.total}
            </span>
            <span className="text-xs px-2 py-0.5 bg-[#EBF5EF] text-[#005C2E] rounded font-medium">
              {data.messagesDelivery.delivered} Delivered
            </span>
          </div>
          <div className="mt-2 flex gap-3 text-xs text-[#3F564C]">
            <span>Sent: {data.messagesDelivery.sent}</span>
            <span className="text-[#991B1B] font-semibold">
              Failed: {data.messagesDelivery.failed}
            </span>
          </div>
        </div>
      </div>

      {/* Analytics Visual Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Applications Over Time */}
        <div className="bg-white p-5 rounded-xl border border-[#0F2920]/12 shadow-xs">
          <h3 className="font-semibold text-[#0F2920] mb-1">
            Applications Over Time
          </h3>
          <p className="text-xs text-[#3F564C] mb-4">
            Daily volume of incoming registrations
          </p>

          {data.applicationsTimeline.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-[#3F564C] text-sm">
              No applications recorded yet.
            </div>
          ) : (
            <div className="h-44 flex items-end gap-2 pt-6 overflow-x-auto pb-2">
              {data.applicationsTimeline.map((item, idx) => {
                const heightPercent = Math.round(
                  (item.count / maxTimelineCount) * 100,
                );
                return (
                  <div
                    key={idx}
                    className="flex-1 flex flex-col items-center min-w-[32px] group relative"
                  >
                    <span className="text-[11px] text-[#0F2920] opacity-0 group-hover:opacity-100 transition absolute -top-5 font-semibold">
                      {item.count}
                    </span>
                    <div
                      className="w-full bg-[#007A3D] hover:bg-[#005C2E] rounded-t transition"
                      style={{ height: `${Math.max(heightPercent, 8)}%` }}
                    />
                    <span className="text-[11px] text-[#3F564C] mt-1 whitespace-nowrap">
                      {item.date.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Geographic & Category Distribution */}
        <div className="bg-white p-5 rounded-xl border border-[#0F2920]/12 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="font-semibold text-[#0F2920] mb-1">
              District Distribution
            </h3>
            <p className="text-xs text-[#3F564C] mb-3">
              Top participating regions
            </p>

            {data.districtDistribution.length === 0 ? (
              <p className="text-xs text-[#3F564C] py-4 text-center">
                No district data available.
              </p>
            ) : (
              <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                {data.districtDistribution.slice(0, 5).map((d, i) => (
                  <div key={i} className="text-xs">
                    <div className="flex justify-between mb-0.5 text-[#1E3A2F]">
                      <span>{d.district}</span>
                      <span className="font-semibold">{d.count}</span>
                    </div>
                    <div className="w-full bg-[#FAF7F1] rounded-full h-1.5">
                      <div
                        className="bg-[#007A3D] h-1.5 rounded-full"
                        style={{
                          width: `${Math.round((d.count / maxDistrictCount) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-[#0F2920]/10 pt-3 mt-4">
            <span className="text-xs font-semibold text-[#264A3D]">
              Applicant Categories:
            </span>
            <div className="flex flex-wrap gap-2 mt-2">
              {data.categoryDistribution.map((c, i) => (
                <span
                  key={i}
                  className="px-2.5 py-1 bg-[#FAF7F1] border border-[#0F2920]/10 text-[#1E3A2F] text-xs rounded-md font-medium"
                >
                  {c.category}:{" "}
                  <span className="font-semibold text-[#0F2920]">
                    {c.count}
                  </span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
