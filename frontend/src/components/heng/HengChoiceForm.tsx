import { useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { HengQuestion } from '@/api/heng';
import { cn } from '@/lib/cn';

const OTHER_ID = '__other__';

type Props = {
  questions: HengQuestion[];
  disabled?: boolean;
  onChoose: (text: string) => void;
};

/**
 * Option A: compact chip grid form (no exam-style box or long progress bar).
 * - Unmount when answered or not current round (disabled); avoid dead half-screen forms in history.
 * - Two-column compact chips with high-contrast selected state.
 */
export function HengChoiceForm({ questions, disabled, onChoose }: Props) {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [otherText, setOtherText] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);

  const locked = Boolean(disabled) || sent;
  const total = questions.length;
  const current = questions[step];
  const isLast = step >= total - 1;

  useEffect(() => {
    if (!disabled) setSent(false);
  }, [disabled]);

  const selected = current ? (picked[current.id] ?? []) : [];
  const otherOn = selected.includes(OTHER_ID);
  const otherValue = current ? (otherText[current.id] ?? '') : '';
  const canAdvance =
    selected.length > 0 && (!otherOn || otherValue.trim().length > 0);

  const hint = useMemo(() => {
    if (!current) return '';
    if (current.hint) return current.hint;
    return current.selection === 'multi'
      ? t('home.hengChoiceMultiHint')
      : t('home.hengChoiceSingleHint');
  }, [current, t]);

  // Collapse after historical answered or sent round; no dead form
  if (!current || locked) return null;

  const selectSingle = (optionId: string) => {
    setPicked((prev) => ({ ...prev, [current.id]: [optionId] }));
  };

  const toggleMulti = (optionId: string) => {
    setPicked((prev) => {
      const cur = prev[current.id] ?? [];
      const nextIds = cur.includes(optionId)
        ? cur.filter((id) => id !== optionId)
        : [...cur, optionId];
      return { ...prev, [current.id]: nextIds };
    });
  };

  const labelFor = (question: HengQuestion, optionId: string) => {
    if (optionId === OTHER_ID) {
      const text = (otherText[question.id] ?? '').trim();
      return text || t('home.hengChoiceOther');
    }
    return (
      question.options.find((option) => option.id === optionId)?.label ?? optionId
    );
  };

  const buildPayload = (answers: Record<string, string[]>) =>
    questions
      .flatMap((question) => {
        const ids = answers[question.id] ?? [];
        const labels = ids.map((id) => labelFor(question, id)).filter(Boolean);
        return labels.length ? [`${question.prompt}：${labels.join('、')}`] : [];
      })
      .join('\n');

  const submit = (answers: Record<string, string[]>, fallback?: string) => {
    const text = buildPayload(answers);
    const payload = text || fallback;
    if (!payload) return;
    setSent(true);
    onChoose(payload);
  };

  const goNext = () => {
    if (!canAdvance) return;
    if (!isLast) {
      setStep((s) => s + 1);
      return;
    }
    submit(picked);
  };

  const skip = () => {
    if (!isLast) {
      setStep((s) => s + 1);
      return;
    }
    submit(picked, t('home.hengChoiceSkipMessage'));
  };

  return (
    <div className="mt-3.5 rounded-2xl border border-[#EAEBE6] bg-[#FAFAF7]/90 p-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[14px] font-semibold leading-snug tracking-tight text-[#1F2320]">
            {current.prompt}
          </h3>
          {hint ? (
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#8A918B]">
              {hint}
            </p>
          ) : null}
        </div>
        {total > 1 ? (
          <div className="flex shrink-0 items-center gap-1 pt-0.5" aria-label={`${step + 1} / ${total}`}>
            {questions.map((q, idx) => (
              <span
                key={q.id || idx}
                className={cn(
                  'h-1.5 rounded-full transition-all',
                  idx === step
                    ? 'w-4 bg-[#4A5748]'
                    : idx < step
                      ? 'w-1.5 bg-[#8FA08F]'
                      : 'w-1.5 bg-[#DCDFD8]',
                )}
              />
            ))}
          </div>
        ) : null}
      </div>

      <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {current.options.map((opt) => {
          const on = selected.includes(opt.id);
          return (
            <li key={opt.id}>
              <button
                type="button"
                onClick={() =>
                  current.selection === 'multi'
                    ? toggleMulti(opt.id)
                    : selectSingle(opt.id)
                }
                className={cn(
                  'group flex h-full w-full items-start justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all',
                  on
                    ? 'border-[#5C6B5A] bg-white shadow-[0_1px_3px_rgba(31,35,32,0.06)] ring-1 ring-[#5C6B5A]/20'
                    : 'border-[#E5E7E1] bg-white/80 hover:border-[#C8CEC4] hover:bg-white',
                )}
              >
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      'block text-[13px] font-medium leading-snug',
                      on ? 'text-[#1F2320]' : 'text-[#2C312D]',
                    )}
                  >
                    {opt.label}
                  </span>
                  {opt.detail ? (
                    <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-snug text-[#7A817B]">
                      {opt.detail}
                    </span>
                  ) : null}
                </span>
                <ChoiceIndicator on={on} />
              </button>
            </li>
          );
        })}
        <li className={cn(otherOn ? 'sm:col-span-2' : '')}>
          <button
            type="button"
            onClick={() =>
              current.selection === 'multi'
                ? toggleMulti(OTHER_ID)
                : selectSingle(OTHER_ID)
            }
            className={cn(
              'flex h-full w-full items-start justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all',
              otherOn
                ? 'border-[#5C6B5A] bg-white shadow-[0_1px_3px_rgba(31,35,32,0.06)] ring-1 ring-[#5C6B5A]/20'
                : 'border-dashed border-[#D8DCD4] bg-transparent hover:border-[#BFC6BA] hover:bg-white/70',
            )}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-medium leading-snug text-[#2C312D]">
                {t('home.hengChoiceOther')}
              </span>
              <span className="mt-0.5 block text-[11.5px] leading-snug text-[#8A918B]">
                {t('home.hengChoiceOtherHint')}
              </span>
            </span>
            <ChoiceIndicator on={otherOn} />
          </button>
          {otherOn ? (
            <input
              type="text"
              value={otherValue}
              maxLength={120}
              placeholder={t('home.hengChoiceOtherPlaceholder')}
              onChange={(event) =>
                setOtherText((prev) => ({
                  ...prev,
                  [current.id]: event.target.value,
                }))
              }
              className="mt-2 w-full rounded-xl border border-[#CED4CA] bg-white px-3 py-2 text-[13px] text-[#1F2320] outline-none placeholder:text-[#A3AAA4] focus:border-[#5C6B5A]"
            />
          ) : null}
        </li>
      </ul>

      <div className="mt-3 flex items-center justify-between gap-2">
        {step > 0 ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="rounded-full px-2.5 py-1 text-[12px] text-[#7A817B] transition-colors hover:text-[#1F2320]"
          >
            {t('common.back')}
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={skip}
            className="rounded-full px-3 py-1 text-[12.5px] text-[#7A817B] transition-colors hover:bg-black/[0.04] hover:text-[#1F2320]"
          >
            {t('home.hengChoiceSkip')}
          </button>
          <button
            type="button"
            disabled={!canAdvance}
            onClick={goNext}
            className={cn(
              'rounded-full px-3.5 py-1 text-[12.5px] font-medium transition-all',
              'bg-[#1F2320] text-white hover:bg-[#323833]',
              'disabled:cursor-not-allowed disabled:bg-[#D5D8D2] disabled:text-white/80',
            )}
          >
            {isLast ? t('home.hengChoiceConfirm') : t('home.hengChoiceNext')}
          </button>
        </div>
      </div>
    </div>
  );
}

function ChoiceIndicator({ on }: { on: boolean }) {
  return (
    <span
      className={cn(
        'mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border transition-colors',
        on
          ? 'border-[#5C6B5A] bg-[#5C6B5A] text-white'
          : 'border-[#D2D6CE] bg-white text-transparent',
      )}
      aria-hidden
    >
      <Check className="size-2.5" strokeWidth={3} />
    </span>
  );
}
