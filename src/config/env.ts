import { z } from 'zod';

const path = z.string().regex(/^\/(?![/\\])[^\s\\]*$/);
const destination = z.union([path, z.url({ protocol: /^https?$/ })]).optional();

const httpUrl = z.url({ protocol: /^https?$/ });
const origins = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  )
  .pipe(
    z.array(
      httpUrl
        .refine((value) => {
          const url = new URL(value);
          return url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password;
        }, '可信源只允许协议、主机和端口')
        .transform((value) => new URL(value).origin),
    ),
  )
  .optional();

const environment = z
  .object({
    APP_LOCALE: z.enum(['zh-CN', 'en-US']).default('zh-CN'),
    API_BASE_URL: httpUrl.optional(),
    NEXT_PUBLIC_API_BASE_URL: httpUrl.optional(),
    TRUSTED_API_ORIGINS: origins,
    NEXT_PUBLIC_TRUSTED_API_ORIGINS: origins,
    LOGIN_PATH: path.optional(),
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
  NEXT_PUBLIC_API_BASE_URL: process.env['NEXT_PUBLIC_API_BASE_URL'],
  TRUSTED_API_ORIGINS: process.env['TRUSTED_API_ORIGINS'],
  NEXT_PUBLIC_TRUSTED_API_ORIGINS: process.env['NEXT_PUBLIC_TRUSTED_API_ORIGINS'],
  LOGIN_PATH: process.env['LOGIN_PATH'],
  SESSION_PATH: process.env['SESSION_PATH'],
  LOGOUT_PATH: process.env['LOGOUT_PATH'],
  DEPLOY_URL: process.env['DEPLOY_URL'],
  SURVEY_URL: process.env['SURVEY_URL'],
  AI_CHAT_URL: process.env['AI_CHAT_URL'],
});
