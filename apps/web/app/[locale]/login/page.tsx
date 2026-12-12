'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/bn/trainee/login');
  }, [router]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center text-gray-500">
      ট্রেইনি পোর্টালে নিয়ে যাওয়া হচ্ছে...
    </div>
  );
}
