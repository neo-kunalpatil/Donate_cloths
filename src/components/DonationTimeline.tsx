import { Check } from 'lucide-react';
import type { DonationStatus } from '../types';

const STEPS: { key: DonationStatus; label: string }[] = [
  { key: 'PENDING', label: 'Submitted' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'PICKUP_ASSIGNED', label: 'Pickup Assigned' },
  { key: 'PICKED_UP', label: 'Picked Up' },
  { key: 'COLLECTED', label: 'Warehouse' },
];

export function DonationTimeline({ status }: { status: DonationStatus }) {
  if (status === 'REJECTED' || status === 'CANCELLED') {
    return (
      <p className="text-xs font-bold text-[#B91C1C]">
        {status === 'REJECTED' ? 'Rejected during review' : 'Cancelled by donor or admin'}
      </p>
    );
  }

  const activeIdx = STEPS.findIndex((s) => s.key === status);

  return (
    <div className="flex items-center gap-1.5 overflow-x-auto py-1">
      {STEPS.map((step, idx) => {
        const done = activeIdx >= idx;
        const current = activeIdx === idx;
        return (
          <div key={step.key} className="flex items-center gap-1.5 shrink-0">
            <div
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                done
                  ? 'bg-[#16A34A] text-white'
                  : 'bg-[#E2E8F0] text-[#64748B]'
              } ${current ? 'ring-2 ring-[#2563EB]/30' : ''}`}
            >
              {done ? <Check className="h-3 w-3" /> : idx + 1}
            </div>
            <span
              className={`text-[11px] font-bold whitespace-nowrap ${
                done ? 'text-[#0F172A]' : 'text-[#94A3B8]'
              }`}
            >
              {step.label}
            </span>
            {idx < STEPS.length - 1 && (
              <div className={`h-0.5 w-4 rounded-full ${activeIdx > idx ? 'bg-[#16A34A]' : 'bg-[#E2E8F0]'}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}
