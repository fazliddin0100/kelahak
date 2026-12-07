import { cn } from '@/lib/utils';
import { type LucideIcon } from 'lucide-react';
import { ReactNode } from 'react';

export function SaSectionShell({
  title,
  description,
  icon: Icon,
  iconClassName = 'bg-slate-100 text-primary',
  children,
  actions,
  fill = false,
}: {
  title: string;
  description?: string;
  icon: LucideIcon;
  iconClassName?: string;
  children: ReactNode;
  actions?: ReactNode;
  /** Bo‘lim ekran balandligini egallaydi: sahifa aylanmaydi, ichki qism (masalan, jadval) o‘zi aylanadi */
  fill?: boolean;
}) {
  return (
    <div className={cn('mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6', fill && 'md:flex md:h-[calc(100dvh-4rem)] md:flex-col')}>
      <section className={cn('overflow-hidden rounded-xl border border-slate-200 bg-white', fill && 'md:flex md:min-h-0 md:flex-1 md:flex-col')}>
        <div className="flex shrink-0 flex-col gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-lg',
                iconClassName
              )}>
              <Icon className="size-5" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-800">{title}</h2>
              {description && (
                <p className="text-xs text-slate-500">{description}</p>
              )}
            </div>
          </div>
          {actions}
        </div>
        {children}
      </section>
    </div>
  );
}
