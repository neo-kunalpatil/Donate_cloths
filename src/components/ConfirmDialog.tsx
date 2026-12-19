import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  loading?: boolean;
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  numberField?: {
    label: string;
    defaultValue: number;
    min: number;
    max: number;
    helperText?: string;
  };
  secondaryNumberField?: {
    label: string;
    defaultValue: number;
    min: number;
    max: number;
  };
  onCancel: () => void;
  onConfirm: (payload: { reason: string; value: number; secondaryValue: number }) => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  variant = 'primary',
  loading = false,
  requireReason = false,
  reasonLabel = 'Reason / Notes',
  reasonPlaceholder = 'Enter details...',
  numberField,
  secondaryNumberField,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const [reason, setReason] = useState('');
  const [value, setValue] = useState(numberField?.defaultValue ?? 0);
  const [secondaryValue, setSecondaryValue] = useState(secondaryNumberField?.defaultValue ?? 0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setValue(numberField?.defaultValue ?? 0);
      setSecondaryValue(secondaryNumberField?.defaultValue ?? 0);
      setError('');
    }
  }, [open, numberField?.defaultValue, secondaryNumberField?.defaultValue]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (requireReason && !reason.trim()) {
      setError('Please provide a reason before continuing.');
      return;
    }
    if (numberField) {
      if (!Number.isInteger(value) || value < numberField.min || value > numberField.max) {
        setError(`Enter a whole number between ${numberField.min} and ${numberField.max}.`);
        return;
      }
    }
    if (secondaryNumberField) {
      if (
        !Number.isInteger(secondaryValue) ||
        secondaryValue < secondaryNumberField.min ||
        secondaryValue > secondaryNumberField.max
      ) {
        setError(
          `Enter a whole number between ${secondaryNumberField.min} and ${secondaryNumberField.max}.`
        );
        return;
      }
    }
    setError('');
    onConfirm({ reason: reason.trim(), value, secondaryValue });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <h3 id="confirm-dialog-title" className="font-display text-xl font-bold text-[#0F172A]">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-2 text-sm text-[#475569]">{description}</p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {numberField && (
            <div>
              <label className="block text-sm font-bold text-[#0F172A]">
                {numberField.label}
              </label>
              <input
                type="number"
                min={numberField.min}
                max={numberField.max}
                step={1}
                value={value}
                onChange={(e) => setValue(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-base font-bold tabular-nums text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              />
              {numberField.helperText && (
                <p className="mt-1 text-xs font-medium text-[#64748B]">{numberField.helperText}</p>
              )}
            </div>
          )}

          {secondaryNumberField && (
            <div>
              <label className="block text-sm font-bold text-[#0F172A]">
                {secondaryNumberField.label}
              </label>
              <input
                type="number"
                min={secondaryNumberField.min}
                max={secondaryNumberField.max}
                step={1}
                value={secondaryValue}
                onChange={(e) => setSecondaryValue(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-base font-bold tabular-nums text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              />
            </div>
          )}

          {(requireReason || !numberField) && (
            <div>
              <label className="block text-sm font-bold text-[#0F172A]">
                {reasonLabel}
                {requireReason && <span className="ml-1 text-[#DC2626]">*</span>}
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={reasonPlaceholder}
                className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              />
            </div>
          )}

          {error && (
            <p className="rounded-lg bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#B91C1C]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-sm font-bold text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-50"
            >
              {cancelLabel}
            </button>
            <button
              type="submit"
              disabled={loading}
              className={`rounded-xl px-5 py-2.5 text-sm font-bold text-white transition-colors disabled:opacity-50 ${
                variant === 'danger'
                  ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                  : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
              }`}
            >
              {loading ? 'Processing...' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
