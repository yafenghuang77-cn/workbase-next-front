'use client';

import { useEffect, useState } from 'react';

import { LoadingOutlined, UserOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useTranslations } from 'next-intl';

import { logout, readSession, subscribeSessionChanges } from '@/api/session';
import { httpEvents } from '@/utils/http/events';

import styles from '../page.module.less';

export default function Account({
  sessionPath,
  logoutPath,
}: {
  sessionPath: string | undefined;
  logoutPath: string | undefined;
}) {
  const t = useTranslations('首页');
  const [name, setName] = useState<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'leaving' | 'failed'>(
    sessionPath ? 'loading' : 'ready',
  );
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!sessionPath) return;
    const controller = new AbortController();
    const { signal } = controller;
    readSession(sessionPath, signal)
      .then((user) => {
        if (!signal.aborted) {
          setName(user);
          setStatus('ready');
        }
      })
      .catch(() => {
        if (!signal.aborted) setStatus('error');
      });
    const clearSession = () => {
      controller.abort();
      setName(null);
      setStatus('ready');
    };
    httpEvents.onUnauthorized(clearSession);
    const unsubscribe = subscribeSessionChanges(() => {
      clearSession();
      setAttempt((value) => value + 1);
    });
    return () => {
      controller.abort();
      httpEvents.offUnauthorized(clearSession);
      unsubscribe();
    };
  }, [sessionPath, attempt]);

  function signOut() {
    if (!logoutPath || status === 'leaving') return;
    setStatus('leaving');
    logout(logoutPath)
      .then(() => {
        setName(null);
        setStatus('ready');
      })
      .catch(() => setStatus('failed'));
  }

  return (
    <>
      <div className={styles['account']}>
        <UserOutlined aria-hidden="true" />
        {status === 'loading' ? (
          t('正在获取用户信息…')
        ) : status === 'error' ? (
          <>
            <span role="alert">{t('用户信息加载失败')}</span>
            <Button
              onClick={() => {
                setStatus('loading');
                setAttempt((value) => value + 1);
              }}
            >
              {t('重新加载')}
            </Button>
          </>
        ) : (
          <span>{name ?? t('访客')}</span>
        )}
        {name && (
          // 不用 antd 的 loading：它要到下一帧才生效，
          // 失败后立即重试的点击会被吞掉
          <Button icon={status === 'leaving' ? <LoadingOutlined /> : undefined} onClick={signOut}>
            {t('退出登录')}
          </Button>
        )}
        {status === 'failed' && <span role="alert">{t('退出失败，请重试')}</span>}
      </div>
      <section className={styles['banner']}>
        <h1>{t('首页')}</h1>
        <p>{name ? t('你好，{name}', { name }) : t('欢迎来到 Workbase')}</p>
      </section>
    </>
  );
}
