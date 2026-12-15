import { getRequestConfig } from 'next-intl/server';

import { env } from '@/config/env';

import { messages } from './messages';

export default getRequestConfig(() => ({
  locale: env.APP_LOCALE,
  messages: messages[env.APP_LOCALE],
  timeZone: 'UTC',
}));
