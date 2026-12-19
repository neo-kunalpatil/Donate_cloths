import { Check } from 'lucide-react';
import type { DistributionStatus } from '../types';

const STEPS: { key: string; label: string }[] = [
  { key: 'REQUEST_SUBMITTED', label: 'Request Submitted' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'STOCK_RESERVED', label: 'Stock Reserved' },
  { key: 'DISTRIBUTION_STARTED', label: 'Distribution Started' },
  { key: 'VOLUNTEER_ASSIGNED', label: 'Volunteer Assigned' },
  { key: 'IN_TRANSIT', label: 'In Transit' },
  { key: 'DELIVERED', label: 'Delivered' },
  { key: 'SHELTER_CONFIRMED', label: 'Shelter Confirmed' },
  { key: 'COMPLETED', label: 'Completed' },
];

function getActiveStepIndex(status: DistributionStatus): number {
  switch (status) {
    case 'AWAITING_VOLUNTEER_ASSIGNMENT':
    case 'ALLOCATED':
      return 3;
    case 'VOLUNTEER_ASSIGNED':
    case 'ACCEPTED':
      return 4;
    case 'IN_TRANSIT':
      return 5;
    case 'AWAITING_CONFIRMATION':
      return 6;
    case 'DISCREPANCY':
      return 7;
    case 'COMPLETED':
      return 8;
    default:
      return 0;
  }
}

export function DistributionTimeline({ status }: { status: DistributionStatus }) {
  if (status === 'CANCELLED') {
    return (
      <p className="text-xs font-bold text-[#64748B]">
        Distribution cancelled before dispatch; reserved stock was released.
      </p>
    );
  }

  const activeIdx = getActiveStepIndex(status);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 pt-1">
        {STEPS.map((step, idx) => {
          const done = activeIdx >= idx;
          const current = activeIdx === idx;
          const isWarn = status === 'DISCREPANCY' && idx === 7;
          return (
            <div key={step.key} className="flex items-center gap-1.5 shrink-0">
              <div
                className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                  isWarn
                    ? 'bg-[#DC2626] text-white'
                    : done
                      ? 'bg-[#16A34A] text-white'
                      : 'bg-[#E2E8F0] text-[#64748B]'
                } ${current ? 'ring-2 ring-[#2563EB]/30' : ''}`}
              >
                {done && !isWarn ? <Check className="h-3 w-3" /> : idx + 1}
              </div>
              <span
                className={`text-[11px] font-bold whitespace-nowrap ${
                  isWarn
                    ? 'text-[#B91C1C]'
                    : done
                      ? 'text-[#0F172A]'
                      : 'text-[#94A3B8]'
                }`}
              >
                {step.label}
              </span>
              {idx < STEPS.length - 1 && (
                <div
                  className={`h-0.5 w-4 rounded-full ${
                    activeIdx > idx ? 'bg-[#16A34A]' : 'bg-[#E2E8F0]'
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>
      {status === 'DISCREPANCY' && (
        <p className="text-xs font-bold text-[#B91C1C]">
          Quantity discrepancy flagged by shelter — awaiting admin resolution.
        </p>
      )}
    </div>
  );
}
