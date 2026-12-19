import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { createShelterRequest } from '../../services/blanketRunService';
import { MEDIA } from '../../lib/media';
import { MediaImage } from '../../components/MediaImage';
import {
  BENEFICIARY_CATEGORIES,
  isPositiveInt,
  isValidPhone,
  todayIso,
} from '../../lib/validation';
import type { ItemType, UrgencyLevel } from '../../types';

export function NewRequest() {
  const { activeActor, profile } = useAuth();
  const navigate = useNavigate();

  const [itemType, setItemType] = useState<ItemType>('BLANKET');
  const [quantity, setQuantity] = useState('25');
  const [beneficiaryCount, setBeneficiaryCount] = useState(
    profile?.beneficiaryCount ? String(profile.beneficiaryCount) : ''
  );
  const [beneficiaryCategory, setBeneficiaryCategory] = useState<string>(
    BENEFICIARY_CATEGORIES[5]
  );
  const [urgency, setUrgency] = useState<UrgencyLevel>('HIGH');
  const [criticalExplanation, setCriticalExplanation] = useState('');
  const [requiredByDate, setRequiredByDate] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState(
    activeActor?.shelterAddress || profile?.shelterAddress || ''
  );
  const [contactPerson, setContactPerson] = useState(
    activeActor?.contactPerson || profile?.contactPerson || activeActor?.fullName || ''
  );
  const [contactPhone, setContactPhone] = useState(
    activeActor?.phone || profile?.phone || ''
  );
  const [reason, setReason] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');

  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const shelterName = activeActor?.shelterName || activeActor?.fullName || '';

  const validate = (): boolean => {
    setError('');
    if (!isPositiveInt(quantity) || Number(quantity) > 10000) {
      setError('Please enter a valid positive whole number quantity (1–10,000).');
      return false;
    }
    if (urgency === 'CRITICAL' && criticalExplanation.trim().length < 8) {
      setError('Please explain why this requirement is marked Critical.');
      return false;
    }
    if (requiredByDate && requiredByDate < todayIso()) {
      setError('Required-by date cannot be in the past.');
      return false;
    }
    if (deliveryAddress.trim().length < 6) {
      setError('Please enter a complete delivery address.');
      return false;
    }
    if (contactPerson.trim().length < 2) {
      setError('Please enter the shelter contact person name.');
      return false;
    }
    if (!isValidPhone(contactPhone)) {
      setError('Please enter a valid contact mobile number (10–15 digits).');
      return false;
    }
    if (reason.trim().length < 5) {
      setError('Please share a brief reason for this requirement.');
      return false;
    }
    return true;
  };

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (validate()) setShowPreview(true);
  };

  const handleConfirmSubmit = async () => {
    if (!activeActor || submitting) return;
    setError('');
    setSubmitting(true);
    try {
      await createShelterRequest(activeActor, {
        itemType,
        requestedQuantity: Number(quantity),
        urgency,
        deliveryAddress: deliveryAddress.trim(),
        notes: reason.trim(),
        beneficiaryCount: beneficiaryCount
          ? Math.max(0, Math.floor(Number(beneficiaryCount)))
          : undefined,
        beneficiaryCategory,
        requiredByDate,
        contactPerson: contactPerson.trim(),
        contactPhone: contactPhone.trim(),
        reason: reason.trim(),
        criticalExplanation: urgency === 'CRITICAL' ? criticalExplanation.trim() : '',
        deliveryInstructions: deliveryInstructions.trim(),
      });
      toast.success('Request submitted! Waiting for NGO Admin stock review.');
      navigate('/dashboard/my-requests');
    } catch (err) {
      setShowPreview(false);
      setError(err instanceof Error ? err.message : 'Failed to submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A]">
          New Shelter Request
        </h1>
        <p className="mt-1 text-sm font-medium text-[#64748B]">
          Submit your shelter&apos;s winter essentials need. Stock is reserved once reviewed and
          approved by the NGO coordinator.
        </p>
      </div>

      {!showPreview ? (
        <form onSubmit={handleReview} className="space-y-6">
          <section className="space-y-5 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
            <h2 className="font-display text-lg font-extrabold text-[#0F172A]">
              1. Requirement Details
            </h2>

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">Shelter Name</label>
              <input
                type="text"
                readOnly
                value={shelterName}
                className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-bold text-[#475569]"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              {(
                [
                  { type: 'BLANKET' as const, label: 'Blankets', img: MEDIA.foldedBlueBlanket },
                  { type: 'JACKET' as const, label: 'Jackets', img: MEDIA.winterPufferJacket },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.type}
                  type="button"
                  onClick={() => setItemType(opt.type)}
                  className={`flex items-center gap-3.5 rounded-2xl border-2 p-3 text-left transition-all ${
                    itemType === opt.type
                      ? 'border-[#1D5BF5] bg-[#EFF6FF]'
                      : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <MediaImage
                    src={opt.img}
                    alt={opt.label}
                    className="h-14 w-14 rounded-xl object-cover"
                  />
                  <span className="font-display text-base font-extrabold text-[#0F172A]">
                    {opt.label}
                  </span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="req-qty" className="block text-xs font-bold text-[#0F172A]">
                  Quantity Needed <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="req-qty"
                  type="number"
                  min={1}
                  max={10000}
                  step={1}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-bold tabular-nums focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="req-ben" className="block text-xs font-bold text-[#0F172A]">
                  Beneficiary Count <span className="text-[#94A3B8]">(optional)</span>
                </label>
                <input
                  id="req-ben"
                  type="number"
                  min={0}
                  value={beneficiaryCount}
                  onChange={(e) => setBeneficiaryCount(e.target.value)}
                  placeholder="e.g. 50"
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="req-bcat" className="block text-xs font-bold text-[#0F172A]">
                  Beneficiary Category <span className="text-[#DC2626]">*</span>
                </label>
                <select
                  id="req-bcat"
                  value={beneficiaryCategory}
                  onChange={(e) => setBeneficiaryCategory(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                >
                  {BENEFICIARY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="req-urg" className="block text-xs font-bold text-[#0F172A]">
                  Urgency Level <span className="text-[#DC2626]">*</span>
                </label>
                <select
                  id="req-urg"
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value as UrgencyLevel)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-bold focus:border-[#1D5BF5] focus:outline-none"
                >
                  <option value="NORMAL">Normal</option>
                  <option value="HIGH">High</option>
                  <option value="CRITICAL">Critical</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="req-date" className="block text-xs font-bold text-[#0F172A]">
                  Required By Date <span className="text-[#94A3B8]">(optional)</span>
                </label>
                <input
                  id="req-date"
                  type="date"
                  min={todayIso()}
                  value={requiredByDate}
                  onChange={(e) => setRequiredByDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
            </div>

            {urgency === 'CRITICAL' && (
              <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4">
                <label htmlFor="req-crit" className="block text-xs font-bold text-[#991B1B]">
                  Critical Urgency Explanation <span className="text-[#DC2626]">*</span>
                </label>
                <textarea
                  id="req-crit"
                  rows={2}
                  required
                  maxLength={300}
                  placeholder="Describe immediate cold wave risk, emergency arrivals, or shortage..."
                  value={criticalExplanation}
                  onChange={(e) => setCriticalExplanation(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#FCA5A5] bg-white px-3.5 py-2 text-sm font-medium focus:border-[#DC2626] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label htmlFor="req-reason" className="block text-xs font-bold text-[#0F172A]">
                Reason for Requirement <span className="text-[#DC2626]">*</span>
              </label>
              <textarea
                id="req-reason"
                rows={2}
                required
                maxLength={500}
                placeholder="Increased overnight occupancy, replacing worn-out blankets..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
            <h2 className="font-display text-lg font-extrabold text-[#0F172A]">
              2. Delivery Contact &amp; Location
            </h2>

            <div>
              <label htmlFor="req-addr" className="block text-xs font-bold text-[#0F172A]">
                Delivery Address <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="req-addr"
                type="text"
                required
                placeholder="14 Riverbend Road, North Ward"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="req-cperson" className="block text-xs font-bold text-[#0F172A]">
                  Contact Person <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="req-cperson"
                  type="text"
                  required
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="req-cphone" className="block text-xs font-bold text-[#0F172A]">
                  Contact Mobile <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="req-cphone"
                  type="tel"
                  required
                  placeholder="9823012345"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="req-inst" className="block text-xs font-bold text-[#0F172A]">
                Delivery Instructions <span className="text-[#94A3B8]">(optional)</span>
              </label>
              <input
                id="req-inst"
                type="text"
                maxLength={300}
                placeholder="Intake gate hours, unloading assistance..."
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>
          </section>

          {error && (
            <p className="rounded-xl bg-[#FEE2E2] px-4 py-3 text-xs font-bold text-[#B91C1C]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="rounded-xl border border-[#CBD5E1] bg-white px-5 py-2.5 text-sm font-bold text-[#334155] hover:bg-[#F8FAFC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#1D5BF5] px-6 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-[#1D4ED8]"
            >
              Review Request Summary
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-5 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm md:p-8">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-[#1D5BF5]" />
            <div>
              <h2 className="font-display text-xl font-extrabold text-[#0F172A]">
                Request Summary Preview
              </h2>
              <p className="text-xs font-medium text-[#64748B]">
                Double-check your shelter requirement before sending it to the NGO team.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-2xl bg-[#F8FAFC] p-5 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs font-bold uppercase text-[#64748B]">Shelter</p>
              <p className="mt-0.5 font-extrabold text-[#0F172A]">{shelterName}</p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-[#64748B]">Requirement</p>
              <p className="mt-0.5 font-extrabold text-[#0F172A]">
                {quantity} {itemType === 'BLANKET' ? 'Blankets' : 'Jackets'} ({urgency})
              </p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-[#64748B]">Beneficiaries</p>
              <p className="mt-0.5 font-bold text-[#0F172A]">
                {beneficiaryCategory}
                {beneficiaryCount ? ` (${beneficiaryCount} people)` : ''}
              </p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-[#64748B]">Required By</p>
              <p className="mt-0.5 font-bold text-[#0F172A]">
                {requiredByDate || 'As soon as available'}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs font-bold uppercase text-[#64748B]">Delivery Address</p>
              <p className="mt-0.5 font-medium text-[#0F172A]">{deliveryAddress}</p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-[#64748B]">Contact</p>
              <p className="mt-0.5 font-bold text-[#0F172A]">
                {contactPerson} · {contactPhone}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs font-bold uppercase text-[#64748B]">Reason</p>
              <p className="mt-0.5 font-medium text-[#475569]">{reason}</p>
              {urgency === 'CRITICAL' && criticalExplanation && (
                <p className="mt-1 text-xs font-bold text-[#B91C1C]">
                  Critical: {criticalExplanation}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setShowPreview(false)}
              className="rounded-xl border border-[#CBD5E1] bg-white px-5 py-2.5 text-sm font-bold text-[#334155] hover:bg-[#F8FAFC]"
            >
              Edit Request
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmSubmit}
              className="rounded-xl bg-[#1D5BF5] px-6 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Confirm & Submit Request'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
