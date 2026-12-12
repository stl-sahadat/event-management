"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { EmptyState, Skeleton } from "@/components/ui";
import CircularWizard from "../../_components/CircularWizard";
import { circularFetch, CircularListItem } from "../../_lib/circular-api";

export default function EditCircularPage() {
  const params = useParams<{ id: string }>();
  const [item, setItem] = useState<CircularListItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    circularFetch(`/admin/circulars/${params.id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) setError("সার্কুলার পাওয়া যায়নি।");
        else setItem(data);
      })
      .catch(() => setError("তথ্য লোড করতে ব্যর্থ হয়েছে।"))
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) return <Skeleton className="h-64 w-full" />;
  if (error || !item) {
    return (
      <EmptyState
        title="ত্রুটি"
        description={error || "সার্কুলার খুঁজে পাওয়া যায়নি।"}
      />
    );
  }
  return <CircularWizard mode="edit" initialCircular={item} />;
}
