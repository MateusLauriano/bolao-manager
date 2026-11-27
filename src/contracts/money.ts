const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export function moneyCents(value: bigint) {
  const magnitude = value < 0n ? -value : value;
  return money
    .formatToParts(value < 0n && magnitude < 100n ? -0 : value / 100n)
    .map((part) =>
      part.type === 'fraction' ? String(magnitude % 100n).padStart(2, '0') : part.value,
    )
    .join('');
}
