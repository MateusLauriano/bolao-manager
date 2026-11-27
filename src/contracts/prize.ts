// Round the quotient only when producing a display value in cents.
export function displayShare(prizeCents: number, participants: number) {
  const divisor = BigInt(participants) + 1n;
  return Number((2n * BigInt(prizeCents) + divisor) / (2n * divisor));
}
