import Link from 'next/link';
import { useTranslations } from 'next-intl';

export default function ApplicationPage({ name }: { name: 'deploy' | 'survey' | 'chat' }) {
  const t = useTranslations('首页');
  const titles = {
    deploy: t('前端发布平台'),
    survey: t('问卷设计编排'),
    chat: t('AI 对话'),
  };
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <Link href="/" className="underline underline-offset-4">
        ← {t('首页')}
      </Link>
      <h1 className="mt-6 text-2xl font-semibold">{titles[name]}</h1>
    </main>
  );
}
