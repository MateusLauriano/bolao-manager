import type { ReactNode } from 'react';
import { defaultConsultationPeriod } from './consultation-period';

type Dates = ReturnType<typeof defaultConsultationPeriod>;

export function PeriodFilters({
  dates,
  onChange,
  onRestore = onChange,
  labels = ['De', 'Até'],
  children,
  apply,
}: {
  dates: Dates;
  onChange: (dates: Dates) => void;
  onRestore?: (dates: Dates) => void;
  labels?: [string, string];
  children?: ReactNode;
  apply?: ReactNode;
}) {
  return (
    <div className="period-filters">
      <div className="period-filter-fields">
        <label>
          {labels[0]}
          <input
            type="date"
            value={dates.from}
            onChange={(event) => onChange({ ...dates, from: event.target.value })}
          />
        </label>
        <label>
          {labels[1]}
          <input
            type="date"
            value={dates.to}
            onChange={(event) => onChange({ ...dates, to: event.target.value })}
          />
        </label>
        {children}
      </div>
      <div className="period-filter-actions">
        {apply}
        <button type="button" onClick={() => onRestore(defaultConsultationPeriod())}>
          <span aria-hidden="true">↺</span> Restaurar período
        </button>
      </div>
    </div>
  );
}
