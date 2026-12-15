import Link from 'next/link';
import { useTranslations } from 'next-intl';

export default function ApplicationPage({ name }: { name: 'deploy' | 'survey' | 'chat' }) {
  const t = useTranslations('Home');
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <Link href="/" className="underline underline-offset-4">
        ← {t('title')}
      </Link>
      <h1 className="mt-6 text-2xl font-semibold">{t(name)}</h1>
    </main>
  );
}
