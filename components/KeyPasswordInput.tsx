'use client';

import { Input } from '@/components/ui/input';
import { useId, useState, type ComponentProps } from 'react';

/**
 * E-IMZO kalit paroli: brauzer saqlangan parolni (masalan, tizim parolini) o'zi qo'ymasligi uchun.
 * - autocomplete="new-password" — brauzer saqlangan parolni taklif qilmaydi va to'ldirmaydi;
 * - user maydonga bosmaguncha readOnly — sahifa ochilganda avtomatik to'ldirish ishlamaydi;
 * - nomi har safar boshqacha — parol menejeri maydonni «tanimaydi».
 */
export default function KeyPasswordInput({
  value,
  onChange,
  ...rest
}: Omit<ComponentProps<typeof Input>, 'type' | 'autoComplete' | 'name' | 'readOnly' | 'value' | 'onChange'> & {
  value: string;
  onChange: (v: string) => void;
}) {
  const name = `mzk-${useId().replace(/[^a-z0-9]/gi, '')}`;
  const [editable, setEditable] = useState(false);
  return (
    <Input
      {...rest}
      type="password"
      name={name}
      autoComplete="new-password"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      data-lpignore="true"
      data-1p-ignore="true"
      data-form-type="other"
      readOnly={!editable}
      onFocus={(e) => {
        setEditable(true);
        rest.onFocus?.(e);
      }}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
