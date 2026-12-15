import { z } from 'zod';

const path = z.string().regex(/^\/(?![/\\])[^\s\\]*$/);
const destination = z.union([path, z.url({ protocol: /^https?$/ })]).optional();

const environment = z
  .object({
    APP_LOCALE: z.enum(['zh-CN', 'en-US']).default('zh-CN'),
    API_BASE_URL: z.string().url().optional(),
    SESSION_PATH: path.optional(),
    LOGOUT_PATH: path.optional(),
    DEPLOY_URL: destination,
    SURVEY_URL: destination,
    AI_CHAT_URL: destination,
  })
  .refine(
    (value) => Boolean(value.SESSION_PATH) === Boolean(value.LOGOUT_PATH),
    'SESSION_PATH and LOGOUT_PATH must be configured together',
  );

export const env = environment.parse({
  APP_LOCALE: process.env['APP_LOCALE'],
  API_BASE_URL: process.env['API_BASE_URL'],
  SESSION_PATH: process.env['SESSION_PATH'],
  LOGOUT_PATH: process.env['LOGOUT_PATH'],
  DEPLOY_URL: process.env['DEPLOY_URL'],
  SURVEY_URL: process.env['SURVEY_URL'],
  AI_CHAT_URL: process.env['AI_CHAT_URL'],
});
