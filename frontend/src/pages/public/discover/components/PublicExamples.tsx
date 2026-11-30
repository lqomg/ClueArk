import { Building2, Cpu, Landmark, UserRound, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WebTranslationKey } from '@/i18n/locales/en';

const EXAMPLES: ReadonlyArray<{
  category: WebTranslationKey;
  title: WebTranslationKey;
  desc: WebTranslationKey;
  prompt: WebTranslationKey;
  icon: LucideIcon;
}> = [
  {
    category: 'home.hengExample5Category',
    title: 'home.hengExample5Title',
    desc: 'home.hengExample5Desc',
    prompt: 'home.hengExample5Prompt',
    icon: UserRound,
  },
  {
    category: 'home.hengExample4Category',
    title: 'home.hengExample4Title',
    desc: 'home.hengExample4Desc',
    prompt: 'home.hengExample4Prompt',
    icon: Cpu,
  },
  {
    category: 'home.hengExample2Category',
    title: 'home.hengExample2Title',
    desc: 'home.hengExample2Desc',
    prompt: 'home.hengExample2Prompt',
    icon: Building2,
  },
  {
    category: 'home.hengExample3Category',
    title: 'home.hengExample3Title',
    desc: 'home.hengExample3Desc',
    prompt: 'home.hengExample3Prompt',
    icon: Landmark,
  },
];

type Props = {
  /** Example click: fill create intent (guests see login first) */
  onSelect?: (prompt: string) => void;
};

export function PublicExamples({ onSelect }: Props) {
  const { t } = useTranslation();

  return (
    <section id="examples" className="mx-auto w-full max-w-[1120px] scroll-mt-28">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
          {t('public.examplesEyebrow')}
        </p>
        <h2 className="mt-1.5 text-[16px] font-semibold tracking-tight text-neutral-900 sm:text-[17px]">
          {t('public.examplesTitle')}
        </h2>
      </div>

      <ul className="mt-5 grid gap-3 sm:mt-6 sm:grid-cols-2 sm:gap-4">
        {EXAMPLES.map((example) => {
          const Icon = example.icon;
          return (
            <li key={example.title}>
              <button
                type="button"
                onClick={() => onSelect?.(t(example.prompt))}
                className="flex h-full w-full items-start gap-3 rounded-2xl border border-neutral-100 bg-white p-4 text-left transition hover:border-neutral-300 hover:shadow-[0_8px_24px_rgba(15,23,42,0.06)] sm:gap-3.5 sm:p-5"
              >
              <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-neutral-50 text-neutral-500">
                <Icon className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-neutral-400">{t(example.category)}</p>
                <p className="mt-0.5 text-[14px] font-medium leading-5 tracking-[-0.01em] text-neutral-900">
                  {t(example.title)}
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-neutral-500">{t(example.desc)}</p>
              </div>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
