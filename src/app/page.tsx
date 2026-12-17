import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { appLink } from '@/utils/urls';

import Account from './components/Account';
import {
  ArrowRightOutlined,
  CommentOutlined,
  FormOutlined,
  RocketOutlined,
} from './components/HomeIcons';
import styles from './page.module.less';

const Home = () => {
  const t = useTranslations('首页');
  const apps = [
    {
      key: 'deploy',
      title: t('前端发布平台'),
      description: t('构建前端项目，发布到目标环境，追踪每次发布记录。'),
      Icon: RocketOutlined,
      url: appLink(process.env['DEPLOY_URL'], '/deploy'),
    },
    {
      key: 'survey',
      title: t('问卷设计编排'),
      description: t('设计题目，编排问卷逻辑，预览答题流程。'),
      Icon: FormOutlined,
      url: appLink(process.env['SURVEY_URL'], '/survey'),
    },
    {
      key: 'chat',
      title: t('AI 对话'),
      description: t('与 AI 讨论想法、梳理资料，生成内容初稿。'),
      Icon: CommentOutlined,
      url: appLink(process.env['AI_CHAT_URL'], '/chat'),
    },
  ] as const;

  return (
    <main className={styles['home']}>
      <div className={styles['workspace']}>
        <div className={styles['brand']}>
          <span aria-hidden="true">W</span>Workbase
        </div>
        <Account
          sessionPath={process.env['SESSION_PATH'] || undefined}
          logoutPath={process.env['LOGOUT_PATH'] || undefined}
        />
        <h2>{t('应用中心')}</h2>
        <div className={styles['grid']}>
          {apps.map(({ key, Icon, url, title, description }) => (
            <article key={key}>
              <Icon aria-hidden="true" className={styles['icon']} />
              <h3>{title}</h3>
              <p>{description}</p>

              <Link href={url} aria-label={`${t('进入应用')} · ${title}`}>
                {t('进入应用')} <ArrowRightOutlined aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
};
export default Home;
