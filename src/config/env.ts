import { z } from 'zod';

const environment = z.object({
  APP_LOCALE: z.enum(['zh-CN', 'en-US']).default('zh-CN'),
});

export const env = environment.parse({ APP_LOCALE: process.env['APP_LOCALE'] });
