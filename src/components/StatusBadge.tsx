import { formatStatusLabel } from '../lib/format';

const STATUS_STYLES: Record<string, string> = {
  COLLECTED: 'bg-[#DCFCE7] text-[#15803D]',
  COMPLETED: 'bg-[#DCFCE7] text-[#15803D]',
  NEW: 'bg-[#DCFCE7] text-[#15803D]',
  PENDING: 'bg-[#FEF3C7] text-[#B45309]',
  PICKED_UP: 'bg-[#FEF3C7] text-[#B45309]',
  AWAITING_CONFIRMATION: 'bg-[#FEF3C7] text-[#B45309]',
  HIGH: 'bg-[#FEF3C7] text-[#B45309]',
  APPROVED: 'bg-[#DBEAFE] text-[#1D4ED8]',
  PARTIALLY_APPROVED: 'bg-[#DBEAFE] text-[#1D4ED8]',
  PICKUP_ASSIGNED: 'bg-[#DBEAFE] text-[#1D4ED8]',
  DELIVERY_ASSIGNED: 'bg-[#DBEAFE] text-[#1D4ED8]',
  IN_TRANSIT: 'bg-[#DBEAFE] text-[#1D4ED8]',
  ASSIGNED: 'bg-[#DBEAFE] text-[#1D4ED8]',
  ACCEPTED: 'bg-[#DBEAFE] text-[#1D4ED8]',
  IN_PROGRESS: 'bg-[#DBEAFE] text-[#1D4ED8]',
  AVAILABLE: 'bg-[#E0E7FF] text-[#3730A3]',
  DELIVERED: 'bg-[#DCFCE7] text-[#15803D]',
  REJECTED: 'bg-[#FEE2E2] text-[#B91C1C]',
  FAILED: 'bg-[#FEE2E2] text-[#B91C1C]',
  DISCREPANCY: 'bg-[#FEE2E2] text-[#B91C1C]',
  CRITICAL: 'bg-[#FEE2E2] text-[#B91C1C]',
  CANCELLED: 'bg-[#F1F5F9] text-[#475569]',
  NORMAL: 'bg-[#F1F5F9] text-[#475569]',
  GOOD: 'bg-[#DBEAFE] text-[#1D4ED8]',
  ALLOCATED: 'bg-[#F1F5F9] text-[#334155]',
  AWAITING_VOLUNTEER_ASSIGNMENT: 'bg-[#E0E7FF] text-[#3730A3]',
  VOLUNTEER_ASSIGNED: 'bg-[#DBEAFE] text-[#1D4ED8]',
  REQUESTED: 'bg-[#E0E7FF] text-[#3730A3]',
  Available: 'bg-[#DCFCE7] text-[#15803D]',
  Assigned: 'bg-[#DBEAFE] text-[#1D4ED8]',
  Busy: 'bg-[#FEF3C7] text-[#B45309]',
  Unavailable: 'bg-[#F1F5F9] text-[#64748B]',
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const style = STATUS_STYLES[status] || 'bg-[#F1F5F9] text-[#475569]';
  return (
    <span
      className={`inline-flex items-center justify-center rounded-md px-2.5 py-1 text-xs font-bold whitespace-nowrap shrink-0 ${style}`}
    >
      {label || formatStatusLabel(status)}
    </span>
  );
}
