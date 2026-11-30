import { sanitizeCnMobileInput } from '@/lib/phone';
import { getAuthFormTone, type AuthFormTone } from '@/components/auth/AuthBrandingLayout';

export function CnPhoneField({
  id,
  value,
  onChange,
  placeholder,
  required,
  tone = 'brand',
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  tone?: AuthFormTone;
}) {
  const styles = getAuthFormTone(tone);

  return (
    <div className={styles.phoneWrapClass}>
      <span className={styles.phonePrefixClass}>+86</span>
      <input
        id={id}
        type="tel"
        className={styles.phoneInputClass}
        value={value}
        onChange={(e) => onChange(sanitizeCnMobileInput(e.target.value))}
        autoComplete="tel"
        inputMode="numeric"
        placeholder={placeholder}
        required={required}
      />
    </div>
  );
}
