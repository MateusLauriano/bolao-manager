import { useRef } from 'react';
import { parseMoneyInput } from './format';

const digits = (value: string) => value.replace(/\D/g, '');

function formatDigits(value: string) {
  const padded = value.replace(/^0+(?=\d)/, '').padStart(3, '0');
  const whole = padded.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return whole + ',' + padded.slice(-2);
}

function caretWithDigitsAfter(value: string, after: number) {
  let caret = value.length;
  while (caret > 0 && after > 0) {
    caret -= 1;
    if (/\d/.test(value[caret])) after -= 1;
  }
  return caret;
}

export function MoneyField({
  label,
  name = 'amount',
  required = true,
  initialCents,
}: {
  label: string;
  name?: string;
  required?: boolean;
  initialCents?: number;
}) {
  const initial = initialCents === undefined ? '' : formatDigits(String(initialCents));
  const previous = useRef(initial);

  function update(input: HTMLInputElement, raw: string, caret: number, inputType = '') {
    const deleting = inputType.startsWith('delete');
    const before = digits(raw.slice(0, caret));
    const after = digits(raw.slice(caret));
    let nextDigits = before + after;
    let digitsAfterCaret = after.length;

    // If the browser deleted only a separator, delete the adjacent digit as well.
    if (
      deleting &&
      raw.length < previous.current.length &&
      nextDigits === digits(previous.current)
    ) {
      if (inputType === 'deleteContentBackward') {
        nextDigits = before.slice(0, -1) + after;
      } else if (inputType === 'deleteContentForward') {
        nextDigits = before + after.slice(1);
        digitsAfterCaret = Math.max(0, after.length - 1);
      }
    }

    // The leading zeroes inserted by the mask must not prevent clearing the field.
    const next =
      nextDigits && (!deleting || /[1-9]/.test(nextDigits)) ? formatDigits(nextDigits) : '';
    input.value = next;
    previous.current = next;
    const position = caretWithDigitsAfter(next, digitsAfterCaret);
    input.setSelectionRange(position, position);
  }

  return (
    <label>
      {label}
      <span className="currency-entry">
        <span aria-hidden="true">R$</span>
        <input
          aria-label={label + ' (R$)'}
          name={name}
          type="text"
          inputMode="numeric"
          placeholder="0,00"
          defaultValue={initial}
          required={required}
          onChange={(event) => {
            const input = event.currentTarget;
            update(
              input,
              input.value,
              input.selectionStart ?? input.value.length,
              (event.nativeEvent as InputEvent).inputType,
            );
          }}
          onPaste={(event) => {
            event.preventDefault();
            const text = event.clipboardData.getData('text/plain').trim();
            const input = event.currentTarget;
            const start = input.selectionStart ?? 0;
            const end = input.selectionEnd ?? start;
            const partial = start > 0 || end < input.value.length;
            const cents = parseMoneyInput(text);
            if (cents === undefined) return;
            const insertion = partial && /^\d+$/.test(text) ? text : String(cents);
            update(
              input,
              input.value.slice(0, start) + insertion + input.value.slice(end),
              start + insertion.length,
            );
          }}
        />
      </span>
    </label>
  );
}
