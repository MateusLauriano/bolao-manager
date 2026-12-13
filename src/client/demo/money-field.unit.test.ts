import { createElement } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MoneyField } from './MoneyField';
import { parseMoneyInput } from './format';

afterEach(cleanup);

function field(initialCents?: number) {
  render(createElement(MoneyField, { label: 'Valor', initialCents }));
  return screen.getByRole<HTMLInputElement>('textbox', { name: 'Valor (R$)' });
}

function edit(input: HTMLInputElement, value: string, caret: number, inputType: string) {
  fireEvent.input(input, {
    target: { value, selectionStart: caret, selectionEnd: caret },
    inputType,
  });
}

function paste(input: HTMLInputElement, value: string) {
  fireEvent.paste(input, { clipboardData: { getData: () => value } });
}

describe('campo monetário', () => {
  it('formata cada dígito em centavos e solicita teclado numérico', () => {
    const input = field();
    expect(input.inputMode).toBe('numeric');
    for (const [digit, expected] of [
      ['1', '0,01'],
      ['5', '0,15'],
      ['0', '1,50'],
      ['0', '15,00'],
      ['0', '150,00'],
      ['0', '1.500,00'],
    ]) {
      const raw = input.value + digit;
      edit(input, raw, raw.length, 'insertText');
      expect(input.value).toBe(expected);
    }
    expect(parseMoneyInput(input.value)).toBe(150000);
  });

  it('carrega os centavos existentes e permite modificar uma seleção', () => {
    const input = field(150055);
    expect(input.value).toBe('1.500,55');
    input.setSelectionRange(6, 8);
    edit(input, '1.500,2', 7, 'insertText');
    expect(input.value).toBe('150,02');
    input.setSelectionRange(0, input.value.length);
    edit(input, '1034', 4, 'insertText');
    expect(input.value).toBe('10,34');
  });

  it('remove dígitos junto a separadores e pode limpar o campo', () => {
    const input = field(1234);
    edit(input, '1234', 2, 'deleteContentBackward');
    expect(input.value).toBe('1,34');
    expect(input.selectionStart).toBe(2);
    edit(input, '1,3', 3, 'deleteContentBackward');
    expect(input.value).toBe('0,13');
    edit(input, '0,1', 3, 'deleteContentBackward');
    expect(input.value).toBe('0,01');
    edit(input, '0,0', 3, 'deleteContentBackward');
    expect(input.value).toBe('');
  });

  it('cola reais formatados, substitui parte do campo e rejeita colagem inválida', () => {
    const input = field();
    paste(input, 'R$ 1.234,56');
    expect(input.value).toBe('1.234,56');
    input.setSelectionRange(6, 8);
    paste(input, '09');
    expect(input.value).toBe('1.234,09');
    input.select();
    paste(input, '-10,00');
    expect(input.value).toBe('1.234,09');
    paste(input, '15.5');
    expect(input.value).toBe('15,50');
    expect(parseMoneyInput(input.value)).toBe(1550);
  });

  it('converte até o maior inteiro seguro sem arredondar', () => {
    expect(parseMoneyInput('90.071.992.547.409,91')).toBe(Number.MAX_SAFE_INTEGER);
    expect(parseMoneyInput('90.071.992.547.409,92')).toBeUndefined();
    expect(parseMoneyInput('1,001')).toBeUndefined();
  });
});
