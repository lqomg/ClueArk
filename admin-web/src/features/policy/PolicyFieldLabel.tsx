import { QuestionCircleOutlined } from '@ant-design/icons';
import { Tooltip } from 'antd';
import { getPolicyLabel, getPolicyTooltip } from '@/shared/constants/policy-labels';

type Props = {
  /** Platform settings field key, e.g. policy.lookbackDays */
  labelKey: string;
  /** Defaults to `${labelKey}Tooltip` */
  tooltipKey?: string;
};

export function PolicyFieldLabel({ labelKey, tooltipKey }: Props) {
  const tipKey = tooltipKey ?? `${labelKey}Tooltip`;
  const label = getPolicyLabel(labelKey);
  const tip = getPolicyTooltip(tipKey);

  return (
    <span className="inline-flex max-w-full items-center gap-1.5">
      <span>{label}</span>
      {tip ? (
        <Tooltip
          title={<span className="block max-w-sm whitespace-pre-wrap text-xs leading-relaxed">{tip}</span>}
          placement="topLeft"
        >
          <QuestionCircleOutlined
            className="shrink-0 cursor-help text-neutral-400 hover:text-neutral-600"
            aria-label={label}
            onClick={(e) => e.preventDefault()}
          />
        </Tooltip>
      ) : null}
    </span>
  );
}
