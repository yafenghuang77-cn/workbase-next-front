import Link from 'next/link';

export default function ApplicationPage({ name }: { name: 'deploy' | 'survey' | 'chat' }) {
  const titles = {
    deploy: '前端发布平台',
    survey: '问卷设计编排',
    chat: 'AI 对话',
  };
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <Link href="/" className="underline underline-offset-4">
        ← 首页
      </Link>
      <h1 className="mt-6 text-2xl font-semibold">{titles[name]}</h1>
    </main>
  );
}
