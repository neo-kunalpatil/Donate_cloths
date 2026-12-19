import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { createDonation } from '../../services/blanketRunService';
import { MEDIA } from '../../lib/media';
import { MediaImage } from '../../components/MediaImage';
import {
  BLANKET_TYPES,
  isPositiveInt,
  isValidPhone,
  isValidPinCode,
  JACKET_SIZES,
  PICKUP_TIME_SLOTS,
  todayIso,
} from '../../lib/validation';
import type { ItemCondition, ItemType } from '../../types';

export function NewDonation() {
  const { activeActor, profile } = useAuth();
  const navigate = useNavigate();

  // Item details
  const [itemType, setItemType] = useState<ItemType>('BLANKET');
  const [blanketType, setBlanketType] = useState<string>(BLANKET_TYPES[0]);
  const [jacketSize, setJacketSize] = useState<string>(JACKET_SIZES[2]);
  const [condition, setCondition] = useState<ItemCondition>('GOOD');
  const [quantity, setQuantity] = useState('10');
  const [notes, setNotes] = useState('');

  // Structured pickup details (pre-filled from profile where available)
  const [contactPersonName, setContactPersonName] = useState(
    activeActor?.fullName || profile?.fullName || ''
  );
  const [contactPhone, setContactPhone] = useState(
    activeActor?.phone || profile?.phone || ''
  );
  const [houseNumber, setHouseNumber] = useState('');
  const [streetArea, setStreetArea] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState(activeActor?.city || profile?.city || '');
  const [stateName, setStateName] = useState(profile?.state || '');
  const [pinCode, setPinCode] = useState(profile?.pinCode || '');
  const [preferredPickupDate, setPreferredPickupDate] = useState('');
  const [preferredPickupTime, setPreferredPickupTime] = useState<string>(PICKUP_TIME_SLOTS[0]);
  const [pickupInstructions, setPickupInstructions] = useState('');

  // Confirmation & preview step
  const [cleanConfirmed, setCleanConfirmed] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const composedAddress = [
    houseNumber.trim(),
    streetArea.trim(),
    landmark.trim() ? `Near ${landmark.trim()}` : '',
    city.trim(),
    stateName.trim(),
    pinCode.trim(),
  ]
    .filter(Boolean)
    .join(', ');

  const validate = (): boolean => {
    setError('');
    if (!isPositiveInt(quantity) || Number(quantity) > 10000) {
      setError('Please enter a valid positive whole number quantity (1–10,000).');
      return false;
    }
    if (contactPersonName.trim().length < 2) {
      setError('Please enter the pickup contact person name.');
      return false;
    }
    if (!isValidPhone(contactPhone)) {
      setError('Please enter a valid contact mobile number (10–15 digits).');
      return false;
    }
    if (!houseNumber.trim() || !streetArea.trim()) {
      setError('Please provide both house/building number and street/area.');
      return false;
    }
    if (!city.trim() || !stateName.trim()) {
      setError('Please enter both city and state for pickup.');
      return false;
    }
    if (!isValidPinCode(pinCode)) {
      setError('Please enter a valid 6-digit PIN code.');
      return false;
    }
    if (preferredPickupDate && preferredPickupDate < todayIso()) {
      setError('Preferred pickup date cannot be in the past.');
      return false;
    }
    if (!cleanConfirmed) {
      setError('Please confirm that the donated items are clean and usable.');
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
      await createDonation(activeActor, {
        itemType,
        submittedQuantity: Number(quantity),
        condition,
        pickupAddress: composedAddress,
        contactPhone: contactPhone.trim(),
        preferredPickupDate,
        notes: notes.trim(),
        blanketType: itemType === 'BLANKET' ? blanketType : undefined,
        jacketSize: itemType === 'JACKET' ? jacketSize : undefined,
        contactPersonName: contactPersonName.trim(),
        houseNumber: houseNumber.trim(),
        streetArea: streetArea.trim(),
        landmark: landmark.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pinCode: pinCode.trim(),
        preferredPickupTime,
        pickupInstructions: pickupInstructions.trim(),
        cleanConfirmed,
      });
      toast.success('Donation submitted! Waiting for NGO Admin approval.');
      navigate('/dashboard/my-donations');
    } catch (err) {
      setShowPreview(false);
      setError(err instanceof Error ? err.message : 'Failed to submit donation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A]">
          New Donation
        </h1>
        <p className="mt-1 text-sm font-medium text-[#64748B]">
          Share clean winter blankets or jackets. Your exact address remains hidden until a
          volunteer claims your pickup run.
        </p>
      </div>

      {!showPreview ? (
        <form onSubmit={handleReview} className="space-y-6">
          {/* Section 1: Item Details */}
          <section className="space-y-5 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
            <h2 className="font-display text-lg font-extrabold text-[#0F172A]">
              1. Donation Item Details
            </h2>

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
              {itemType === 'BLANKET' ? (
                <div>
                  <label htmlFor="don-btype" className="block text-xs font-bold text-[#0F172A]">
                    Blanket Type <span className="text-[#DC2626]">*</span>
                  </label>
                  <select
                    id="don-btype"
                    value={blanketType}
                    onChange={(e) => setBlanketType(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  >
                    {BLANKET_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label htmlFor="don-jsize" className="block text-xs font-bold text-[#0F172A]">
                    Jacket Size <span className="text-[#DC2626]">*</span>
                  </label>
                  <select
                    id="don-jsize"
                    value={jacketSize}
                    onChange={(e) => setJacketSize(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  >
                    {JACKET_SIZES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="don-cond" className="block text-xs font-bold text-[#0F172A]">
                  Condition <span className="text-[#DC2626]">*</span>
                </label>
                <select
                  id="don-cond"
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as ItemCondition)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                >
                  <option value="NEW">New</option>
                  <option value="GOOD">Good / Gently Used</option>
                </select>
              </div>

              <div>
                <label htmlFor="don-qty" className="block text-xs font-bold text-[#0F172A]">
                  Quantity <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="don-qty"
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
            </div>

            <div>
              <label htmlFor="don-notes" className="block text-xs font-bold text-[#0F172A]">
                Item Description <span className="text-[#94A3B8]">(optional)</span>
              </label>
              <textarea
                id="don-notes"
                rows={2}
                maxLength={500}
                placeholder="Fabric details, packaging, color assortment..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>
          </section>

          {/* Section 2: Structured Pickup Details */}
          <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
            <h2 className="font-display text-lg font-extrabold text-[#0F172A]">
              2. Pickup Address &amp; Schedule
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="don-cperson" className="block text-xs font-bold text-[#0F172A]">
                  Contact Person <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="don-cperson"
                  type="text"
                  required
                  value={contactPersonName}
                  onChange={(e) => setContactPersonName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="don-phone" className="block text-xs font-bold text-[#0F172A]">
                  Mobile Number <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="don-phone"
                  type="tel"
                  required
                  placeholder="9823012345"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="don-house" className="block text-xs font-bold text-[#0F172A]">
                  House / Building No. <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="don-house"
                  type="text"
                  required
                  placeholder="Flat 402, Oakwood Residency"
                  value={houseNumber}
                  onChange={(e) => setHouseNumber(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="don-street" className="block text-xs font-bold text-[#0F172A]">
                  Street / Area <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="don-street"
                  type="text"
                  required
                  placeholder="Kothrud West, Paud Road"
                  value={streetArea}
                  onChange={(e) => setStreetArea(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="don-landmark" className="block text-xs font-bold text-[#0F172A]">
                  Landmark <span className="text-[#94A3B8]">(optional)</span>
                </label>
                <input
                  id="don-landmark"
                  type="text"
                  placeholder="Opposite City Park"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="don-city" className="block text-xs font-bold text-[#0F172A]">
                  City <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="don-city"
                  type="text"
                  required
                  placeholder="Pune"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="don-state" className="block text-xs font-bold text-[#0F172A]">
                  State <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="don-state"
                  type="text"
                  required
                  placeholder="Maharashtra"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="don-pin" className="block text-xs font-bold text-[#0F172A]">
                  PIN Code <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="don-pin"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  placeholder="411038"
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ''))}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="don-date" className="block text-xs font-bold text-[#0F172A]">
                  Preferred Pickup Date <span className="text-[#94A3B8]">(optional)</span>
                </label>
                <input
                  id="don-date"
                  type="date"
                  min={todayIso()}
                  value={preferredPickupDate}
                  onChange={(e) => setPreferredPickupDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="don-time" className="block text-xs font-bold text-[#0F172A]">
                  Preferred Pickup Time <span className="text-[#DC2626]">*</span>
                </label>
                <select
                  id="don-time"
                  value={preferredPickupTime}
                  onChange={(e) => setPreferredPickupTime(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                >
                  {PICKUP_TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="don-inst" className="block text-xs font-bold text-[#0F172A]">
                Pickup Instructions <span className="text-[#94A3B8]">(optional)</span>
              </label>
              <input
                id="don-inst"
                type="text"
                maxLength={300}
                placeholder="Ring bell at Gate B, items packed in 2 bags..."
                value={pickupInstructions}
                onChange={(e) => setPickupInstructions(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] p-4">
              <input
                type="checkbox"
                checked={cleanConfirmed}
                onChange={(e) => setCleanConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#1D5BF5]"
              />
              <span className="text-xs font-bold leading-relaxed text-[#1E3A8A]">
                I confirm that all donated blankets/jackets are clean, dry, and in usable
                condition for shelter guests.
              </span>
            </label>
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
              Review Donation Summary
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-5 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm md:p-8">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-[#1D5BF5]" />
            <div>
              <h2 className="font-display text-xl font-extrabold text-[#0F172A]">
                Donation Summary Preview
              </h2>
              <p className="text-xs font-medium text-[#64748B]">
                Please verify these details before submitting your donation request.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-2xl bg-[#F8FAFC] p-5 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs font-bold uppercase text-[#64748B]">Item</p>
              <p className="mt-0.5 font-extrabold text-[#0F172A]">
                {quantity} × {itemType === 'BLANKET' ? blanketType : `Jacket (${jacketSize})`}
              </p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-[#64748B]">Condition</p>
              <p className="mt-0.5 font-bold text-[#0F172A]">
                {condition === 'NEW' ? 'New' : 'Good / Gently Used'}
              </p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-[#64748B]">Contact</p>
              <p className="mt-0.5 font-bold text-[#0F172A]">
                {contactPersonName} · {contactPhone}
              </p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-[#64748B]">Preferred Slot</p>
              <p className="mt-0.5 font-bold text-[#0F172A]">
                {preferredPickupDate || 'Flexible date'} · {preferredPickupTime}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs font-bold uppercase text-[#64748B]">Pickup Address</p>
              <p className="mt-0.5 font-medium text-[#0F172A]">{composedAddress}</p>
            </div>
            {(notes || pickupInstructions) && (
              <div className="sm:col-span-2">
                <p className="text-xs font-bold uppercase text-[#64748B]">Notes &amp; Instructions</p>
                <p className="mt-0.5 font-medium text-[#475569]">
                  {[notes, pickupInstructions].filter(Boolean).join(' · ')}
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setShowPreview(false)}
              className="rounded-xl border border-[#CBD5E1] bg-white px-5 py-2.5 text-sm font-bold text-[#334155] hover:bg-[#F8FAFC]"
            >
              Edit Details
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmSubmit}
              className="rounded-xl bg-[#1D5BF5] px-6 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Confirm & Submit Donation'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
