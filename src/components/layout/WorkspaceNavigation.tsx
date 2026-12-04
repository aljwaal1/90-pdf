'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Files, House, PanelsTopLeft, Settings, Wrench } from 'lucide-react';
import type { Locale } from '@/lib/i18n/config';

const destinations = [
  { path: '', name: 'home', icon: House },
  { path: '/tools', name: 'tools', icon: Wrench },
  { path: '/studio', name: 'studio', icon: PanelsTopLeft },
  { path: '/files', name: 'files', icon: Files },
  { path: '/settings', name: 'settings', icon: Settings },
] as const;

export function isWorkspaceHub(pathname: string, locale: Locale): boolean {
  const clean = pathname.replace(/\/+$/, '');
  const home = `/${locale}`;
  return clean === home || [`${home}/tools`, `${home}/files`, `${home}/settings`].includes(clean) ||
    clean.startsWith(`${home}/tools/category/`);
}

export function WorkspaceNavigation({ locale }: { locale: Locale }) {
  const pathname = (usePathname() ?? '').replace(/\/+$/, '');
  const t = useTranslations('workspace.navigation');
  if (!isWorkspaceHub(pathname, locale)) return null;

  return (
    <>
      {/* Reserve the height only where the bar exists. Editor and tool pages keep their workspace. */}
      <div className="h-[calc(4.1rem+var(--app-safe-bottom))] md:hidden" aria-hidden="true" />
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[hsl(var(--color-border))] bg-[hsl(var(--color-background))] px-1 pb-[var(--app-safe-bottom)] md:hidden" aria-label={t('label')} data-workspace-nav>
        <div className="mx-auto grid min-h-[4rem] max-w-lg grid-cols-5 sm:gap-1">
          {destinations.map(({ path, name, icon: Icon }) => {
            const href = `/${locale}${path}`;
            const active = pathname === href || (path !== '' && pathname.startsWith(`${href}/`));
            return (
              <Link key={name} href={href} aria-current={active ? 'page' : undefined}
                className={`m-0.5 flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 text-center text-[0.6875rem] font-semibold leading-tight focus-visible:outline-2 ${active ? 'bg-[hsl(var(--color-primary)/0.12)] text-[hsl(var(--color-primary))]' : 'text-[hsl(var(--color-muted-foreground))]'}`}>
                <Icon size={20} aria-hidden="true" className="shrink-0" />
                <span>{t(name)}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
