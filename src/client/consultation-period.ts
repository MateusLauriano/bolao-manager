const saoPauloDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' });

export function defaultConsultationPeriod(now = new Date()) {
  const to = saoPauloDate.format(now);
  // Do calendar arithmetic after resolving the local date, independent of offset changes.
  const start = new Date(to + 'T00:00:00Z');
  start.setUTCDate(start.getUTCDate() - 30);
  return { from: start.toISOString().slice(0, 10), to };
}
