// Module: Magic Link Status Page
// Purpose: Dedicated friendly Bangla recovery page for expired, used, or revoked smart magic links
// Key Features: State-based UI alerts, "ওটিপির মাধ্যমে নতুন লিংক পান" workflow, mobile recovery dispatch

'use client';

import React, { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { MagicStatusCard, MagicLinkStatusType } from '@/components/magic/MagicStatusCard';
import { OtpRecoverySection } from '@/components/magic/OtpRecoverySection';

function StatusContent() {
  const searchParams = useSearchParams();
  const rawStatus = (searchParams.get('status') || 'invalid') as MagicLinkStatusType;
  const initialMobile = searchParams.get('mobile') || '';
  const scope = searchParams.get('scope') || undefined;
  const purpose = searchParams.get('purpose') || undefined;
  const [showRecovery, setShowRecovery] = useState(false);

  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <MagicStatusCard
        status={rawStatus}
        onOpenRecovery={() => setShowRecovery(true)}
      />

      {showRecovery && (
        <OtpRecoverySection
          initialMobile={initialMobile}
          scope={scope}
          purpose={purpose}
        />
      )}
    </div>
  );
}

export default function MagicLinkStatusPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center text-gray-500">
          লোড হচ্ছে...
        </div>
      }
    >
      <StatusContent />
    </Suspense>
  );
}
