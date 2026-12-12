'use client';
import {useTranslations} from 'next-intl';

export default function Error({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('Error');
  return (
    <div className="container mx-auto px-4 py-16 text-center">
      <h1 className="text-4xl font-bold">{t('title')}</h1>
      <button onClick={() => reset()} className="bg-primary text-white px-4 py-2 rounded mt-4">{t('retry')}</button>
    </div>
  );
}
