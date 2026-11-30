import {
  Children,
  forwardRef,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

type ParsedOption = {
  value: string;
  label: ReactNode;
  disabled?: boolean;
};

function parseOptions(children: ReactNode): ParsedOption[] {
  const out: ParsedOption[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child) || child.type !== 'option') return;
    const props = child.props as {
      value?: string;
      disabled?: boolean;
      children?: ReactNode;
    };
    out.push({
      value: String(props.value ?? ''),
      label: props.children ?? props.value ?? '',
      disabled: props.disabled,
    });
  });
  return out;
}

function emitChange(
  onChange: SelectHTMLAttributes<HTMLSelectElement>['onChange'],
  value: string,
) {
  if (!onChange) return;
  onChange({
    target: { value },
    currentTarget: { value },
  } as React.ChangeEvent<HTMLSelectElement>);
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children' | 'size'> {
  children: ReactNode;
  /** sm = shorter for settings rows; md default */
  size?: 'sm' | 'md';
}

export const Select = forwardRef<HTMLButtonElement, SelectProps>(function Select(
  {
    className,
    children,
    value,
    defaultValue,
    onChange,
    disabled,
    id,
    name,
    size = 'md',
    'aria-label': ariaLabel,
    ...rest
  },
  ref,
) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);

  const options = useMemo(() => parseOptions(children), [children]);
  const isControlled = value !== undefined;
  const [uncontrolledValue, setUncontrolledValue] = useState(String(defaultValue ?? options[0]?.value ?? ''));
  const currentValue = isControlled ? String(value ?? '') : uncontrolledValue;

  const selected = options.find((o) => o.value === currentValue) ?? options[0];
  const selectedLabel = selected?.label ?? currentValue;

  const enabledOptions = useMemo(
    () => options.map((o, i) => ({ ...o, index: i })).filter((o) => !o.disabled),
    [options],
  );

  const setValue = useCallback(
    (next: string) => {
      if (!isControlled) setUncontrolledValue(next);
      emitChange(onChange, next);
      setOpen(false);
      setHighlightIndex(-1);
    },
    [isControlled, onChange],
  );

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    const rect = trigger.getBoundingClientRect();
    const gap = 4;
    const maxH = 240;
    const spaceBelow = window.innerHeight - rect.bottom - gap;
    const spaceAbove = rect.top - gap;
    const openUp = spaceBelow < Math.min(maxH, 160) && spaceAbove > spaceBelow;

    menu.style.position = 'fixed';
    menu.style.left = `${rect.left}px`;
    menu.style.width = `${Math.max(rect.width, 160)}px`;
    menu.style.maxHeight = `${maxH}px`;
    menu.style.zIndex = '9999';

    if (openUp) {
      menu.style.top = `${rect.top - gap}px`;
      menu.style.transform = 'translateY(-100%)';
      menu.style.maxHeight = `${Math.min(maxH, spaceAbove)}px`;
    } else {
      menu.style.top = `${rect.bottom + gap}px`;
      menu.style.transform = '';
      menu.style.maxHeight = `${Math.min(maxH, spaceBelow)}px`;
    }
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPosition();
  }, [open, updateMenuPosition, options.length]);

  useEffect(() => {
    if (!open) return;
    const onScrollOrResize = () => updateMenuPosition();
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const root = rootRef.current;
      const menu = menuRef.current;
      if (!root) return;
      const target = e.target as Node;
      if (root.contains(target) || menu?.contains(target)) return;
      setOpen(false);
      setHighlightIndex(-1);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setHighlightIndex(-1);
        return;
      }
      if (!enabledOptions.length) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightIndex((i) => {
          const cur = i < 0 ? enabledOptions.findIndex((o) => o.value === currentValue) : i;
          const pos = enabledOptions.findIndex((o) => o.index === (cur < 0 ? enabledOptions[0].index : cur));
          const next = pos < 0 ? 0 : (pos + 1) % enabledOptions.length;
          return enabledOptions[next]?.index ?? -1;
        });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightIndex((i) => {
          const cur = i < 0 ? enabledOptions.findIndex((o) => o.value === currentValue) : i;
          const pos = enabledOptions.findIndex((o) => o.index === (cur < 0 ? enabledOptions[0].index : cur));
          const next = pos < 0 ? enabledOptions.length - 1 : (pos - 1 + enabledOptions.length) % enabledOptions.length;
          return enabledOptions[next]?.index ?? -1;
        });
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const idx =
          highlightIndex >= 0
            ? highlightIndex
            : options.findIndex((o) => o.value === currentValue);
        const opt = options[idx];
        if (opt && !opt.disabled) setValue(opt.value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, enabledOptions, highlightIndex, currentValue, options, setValue]);

  const openList = () => {
    if (disabled) return;
    setOpen(true);
    const idx = options.findIndex((o) => o.value === currentValue);
    setHighlightIndex(idx >= 0 ? idx : (enabledOptions[0]?.index ?? -1));
  };

  const mergeRef = (node: HTMLButtonElement | null) => {
    triggerRef.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) (ref as MutableRefObject<HTMLButtonElement | null>).current = node;
  };

  const menu =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            id={listId}
            role="listbox"
            className="overflow-y-auto overscroll-contain rounded-2xl border border-ark-border/25 bg-ark-surface py-1 shadow-[0_18px_40px_-24px_rgb(17_17_17_/_0.4)] [scrollbar-width:thin]"
          >
            {options.map((opt, index) => {
              const isSelected = opt.value === currentValue;
              const isHighlighted = index === highlightIndex;
              return (
                <button
                  key={`${opt.value}-${index}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  className={cn(
                    'flex w-full items-center gap-2 px-3 py-2 text-left text-sm outline-none transition',
                    opt.disabled && 'cursor-not-allowed opacity-40',
                    !opt.disabled &&
                      (isHighlighted
                        ? 'bg-ark-surface-high text-ark-text'
                        : 'text-ark-muted hover:bg-ark-surface-high/60'),
                    isSelected && !opt.disabled && 'text-ark-text',
                  )}
                  onMouseEnter={() => !opt.disabled && setHighlightIndex(index)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => !opt.disabled && setValue(opt.value)}
                >
                  <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                  {isSelected ? (
                    <Check className="size-4 shrink-0 text-ark-text" strokeWidth={2} aria-hidden />
                  ) : (
                    <span className="size-4 shrink-0" aria-hidden />
                  )}
                </button>
              );
            })}
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={rootRef} className={cn('relative min-w-0', className?.includes('w-full') && 'w-full')}>
      {name ? <input type="hidden" name={name} value={currentValue} readOnly /> : null}
      <button
        ref={mergeRef}
        type="button"
        id={id}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        className={cn(
          'box-border flex w-full min-w-0 items-center justify-between gap-2 rounded-md border border-ark-border/35 bg-ark-surface px-3 text-left text-ark-text outline-none transition',
          'focus-visible:border-ark-text/45 focus-visible:ring-1 focus-visible:ring-ark-text/20',
          size === 'sm' ? 'h-8 text-xs' : 'h-10 text-sm',
          disabled && 'cursor-not-allowed opacity-50',
          className,
        )}
        onClick={() => (open ? setOpen(false) : openList())}
        {...(rest as object)}
      >
        <span className="min-w-0 flex-1 truncate">{selectedLabel}</span>
        <ChevronDown
          className={cn('size-4 shrink-0 text-ark-muted transition', open && 'rotate-180')}
          strokeWidth={2}
          aria-hidden
        />
      </button>
      {menu}
    </div>
  );
});

/** Support `<option>` children parsed by Select, not rendered standalone */
export function Option(_props: { value: string; children?: ReactNode; disabled?: boolean }) {
  return null as unknown as ReactElement;
}
