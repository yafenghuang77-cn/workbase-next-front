import { getRequestConfig } from 'next-intl/server';

import { getAppLocale, messages } from './messages';

export default getRequestConfig(() => {
  const locale = getAppLocale();
  return { locale, messages: messages[locale], timeZone: 'UTC' };
});
