import { useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { isValidPhone, isValidPinCode } from '../lib/validation';

export function ProfilePage() {
  const { profile, updateOwnProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [organizationName, setOrganizationName] = useState(profile?.organizationName || '');
  const [contactPerson, setContactPerson] = useState(profile?.contactPerson || '');
  const [shelterName, setShelterName] = useState(profile?.shelterName || '');
  const [shelterAddress, setShelterAddress] = useState(profile?.shelterAddress || '');
  const [city, setCity] = useState(profile?.city || '');
  const [stateName, setStateName] = useState(profile?.state || '');
  const [pinCode, setPinCode] = useState(profile?.pinCode || '');
  const [manualUnavailable, setManualUnavailable] = useState(Boolean(profile?.manualUnavailable));
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      toast.error('Please enter your full name.');
      return;
    }
    if (phone.trim() && !isValidPhone(phone)) {
      toast.error('Please enter a valid phone number (10–15 digits).');
      return;
    }
    if (pinCode.trim() && !isValidPinCode(pinCode)) {
      toast.error('Please enter a valid 6-digit PIN code.');
      return;
    }
    setSaving(true);
    try {
      await updateOwnProfile({
        fullName,
        phone,
        shelterName,
        shelterAddress,
        city,
        state: stateName,
        pinCode,
        organizationName,
        contactPerson,
        ...(profile?.role === 'volunteer' ? { manualUnavailable } : {}),
      });
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A]">
          My Profile
        </h1>
        <p className="mt-1 text-sm font-medium text-[#64748B]">
          Update your contact details so donations, pickups, and shelter requests pre-fill
          accurately. Role permissions are managed securely.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-[#0F172A]">Email</label>
            <input
              type="email"
              readOnly
              value={profile?.email || ''}
              className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-medium text-[#64748B]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#0F172A]">Assigned Role</label>
            <input
              type="text"
              readOnly
              value={(profile?.role || '').replace('_', ' ').toUpperCase()}
              className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-bold text-[#1D4ED8]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-bold text-[#0F172A]">
              Full Name
            </label>
            <input
              id="prof-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium text-[#0F172A] focus:border-[#1D5BF5] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="prof-phone" className="block text-xs font-bold text-[#0F172A]">
              Phone Number
            </label>
            <input
              id="prof-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium text-[#0F172A] focus:border-[#1D5BF5] focus:outline-none"
            />
          </div>
        </div>

        {profile?.role === 'donor' && (
          <div>
            <label htmlFor="prof-org" className="block text-xs font-bold text-[#0F172A]">
              Organization / Group Name <span className="text-[#94A3B8]">(optional)</span>
            </label>
            <input
              id="prof-org"
              type="text"
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium text-[#0F172A] focus:border-[#1D5BF5] focus:outline-none"
            />
          </div>
        )}

        {profile?.role === 'volunteer' && (
          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div>
              <p className="text-xs font-extrabold text-[#0F172A]">Volunteer Availability</p>
              <p className="mt-0.5 text-xs font-medium text-[#64748B]">
                Mark yourself Unavailable when you cannot accept new pickup or delivery assignments.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setManualUnavailable((prev) => !prev)}
              className={`shrink-0 rounded-xl px-4 py-2 text-xs font-extrabold transition-colors ${
                manualUnavailable
                  ? 'border border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F1F5F9]'
                  : 'bg-[#16A34A] text-white hover:bg-[#15803D]'
              }`}
            >
              {manualUnavailable ? 'Unavailable' : 'Available'}
            </button>
          </div>
        )}

        {profile?.role === 'shelter' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-shname" className="block text-xs font-bold text-[#0F172A]">
                Shelter Name
              </label>
              <input
                id="prof-shname"
                type="text"
                value={shelterName}
                onChange={(e) => setShelterName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium text-[#0F172A] focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="prof-cperson" className="block text-xs font-bold text-[#0F172A]">
                Contact Person
              </label>
              <input
                id="prof-cperson"
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium text-[#0F172A] focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="prof-shaddr" className="block text-xs font-bold text-[#0F172A]">
                Shelter Address
              </label>
              <input
                id="prof-shaddr"
                type="text"
                value={shelterAddress}
                onChange={(e) => setShelterAddress(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium text-[#0F172A] focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="prof-city" className="block text-xs font-bold text-[#0F172A]">
              City / Area
            </label>
            <input
              id="prof-city"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium text-[#0F172A] focus:border-[#1D5BF5] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="prof-state" className="block text-xs font-bold text-[#0F172A]">
              State
            </label>
            <input
              id="prof-state"
              type="text"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium text-[#0F172A] focus:border-[#1D5BF5] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="prof-pin" className="block text-xs font-bold text-[#0F172A]">
              PIN Code
            </label>
            <input
              id="prof-pin"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={pinCode}
              onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ''))}
              className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium text-[#0F172A] focus:border-[#1D5BF5] focus:outline-none"
            />
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#1D5BF5] px-6 py-2.5 text-sm font-extrabold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
