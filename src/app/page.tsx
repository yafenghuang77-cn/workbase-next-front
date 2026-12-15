import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { env } from '@/config/env';

import Account from './components/Account';
import {
  ArrowRightOutlined,
  CommentOutlined,
  FormOutlined,
  RocketOutlined,
} from './components/HomeIcons';
import styles from './page.module.less';

const Home = () => {
  const t = useTranslations('Home');
  const apps = [
    { key: 'deploy', Icon: RocketOutlined, url: env.DEPLOY_URL ?? '/deploy' },
    { key: 'survey', Icon: FormOutlined, url: env.SURVEY_URL ?? '/survey' },
    { key: 'chat', Icon: CommentOutlined, url: env.AI_CHAT_URL ?? '/chat' },
  ] as const;

  return (
    <main className={styles['home']}>
      <div className={styles['workspace']}>
        <div className={styles['brand']}>
          <span aria-hidden="true">W</span>Workbase
        </div>
        <Account sessionPath={env.SESSION_PATH} logoutPath={env.LOGOUT_PATH} />
        <h2>{t('apps')}</h2>
        <div className={styles['grid']}>
          {apps.map(({ key, Icon, url }) => (
            <article key={key}>
              <Icon aria-hidden="true" className={styles['icon']} />
              <h3>{t(key)}</h3>
              <p>{t(`${key}Info`)}</p>

              <Link href={url} aria-label={`${t('open')} · ${t(key)}`}>
                {t('open')} <ArrowRightOutlined aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
};
export default Home;
