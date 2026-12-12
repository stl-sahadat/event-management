import {useTranslations} from 'next-intl';

export default function NotFound() {
  const t = useTranslations('NotFound');
  return (
    <div className="container mx-auto px-4 py-16 text-center">
      <h1 className="text-4xl font-bold">404</h1>
      <p>{t('message')}</p>
    </div>
  );
}
