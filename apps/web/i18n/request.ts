import {getRequestConfig} from 'next-intl/server';

interface RequestConfigParams {
  requestLocale?: Promise<string | undefined> | string;
  locale?: string;
}

export default getRequestConfig(async (params) => {
  const typedParams = params as unknown as RequestConfigParams;
  const reqLocale = typedParams.requestLocale ? await typedParams.requestLocale : typedParams.locale;
  const locale = reqLocale && ['bn', 'en', 'ar'].includes(reqLocale) ? reqLocale : 'bn';
  const bnMessages = (await import(`../messages/bn.json`)).default;
  const enMessages = locale === 'en' || locale === 'ar' ? (await import(`../messages/en.json`)).default : null;
  const arMessages = locale === 'ar' ? (await import(`../messages/ar.json`)).default : null;

  return {
    locale,
    timeZone: 'Asia/Dhaka',
    messages:
      locale === 'ar' && arMessages && enMessages
        ? { ...bnMessages, ...enMessages, ...arMessages }
        : enMessages
          ? { ...bnMessages, ...enMessages }
          : bnMessages,
  };
});

