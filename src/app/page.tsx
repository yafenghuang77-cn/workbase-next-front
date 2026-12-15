import { useTranslations } from 'next-intl';

import styles from './page.module.less';

const Home = () => {
  const t = useTranslations('Home');
  return (
    <main className={`${styles['home']} bg-zinc-50 font-sans dark:bg-black`}>
      <h1>{t('title')}</h1>
    </main>
  );
};

export default Home;
