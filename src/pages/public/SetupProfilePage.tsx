import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Heart, Home as HomeIcon, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { BrandLogo } from '../../components/BrandLogo';
import {
  DONOR_CATEGORIES,
  isValidPhone,
  isValidPinCode,
  SHELTER_CATEGORIES,
  VOLUNTEER_AVAILABILITY,
  VOLUNTEER_PREFERENCES,
  VOLUNTEER_TRANSPORT,
} from '../../lib/validation';
import type { PublicUserRole } from '../../types';

export function SetupProfilePage() {
  const {
    firebaseUser,
    profile,
    needsProfileSetup,
    pendingRole,
    authReady,
    completeProfileSetup,
  } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState<PublicUserRole>(pendingRole || 'donor');
  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [phone, setPhone] = useState('');

  // Donor
  const [donorCategory, setDonorCategory] = useState<string>(DONOR_CATEGORIES[0]);
  const [organizationName, setOrganizationName] = useState('');

  // Volunteer
  const [city, setCity] = useState('');
  const [volunteerPreference, setVolunteerPreference] = useState<string>(VOLUNTEER_PREFERENCES[2]);
  const [transportation, setTransportation] = useState('');
  const [availability, setAvailability] = useState('');

  // Shelter
  const [shelterName, setShelterName] = useState('');
  const [contactPerson, setContactPerson] = useState(firebaseUser?.displayName || '');
  const [shelterCategory, setShelterCategory] = useState<string>(SHELTER_CATEGORIES[0]);
  const [shelterAddress, setShelterAddress] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [beneficiaryCount, setBeneficiaryCount] = useState('');
  const [additionalInfo, setAdditionalInfo] = useState('');

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (authReady && !firebaseUser) return <Navigate to="/login" replace />;
  if (authReady && profile && !needsProfileSetup) {
    return (
      <Navigate
        to={profile.role === 'ngo_admin' ? '/admin/dashboard' : '/dashboard'}
        replace
      />
    );
  }

  const needsOrgName =
    role === 'donor' && donorCategory !== 'Individual' && donorCategory !== 'Family';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isValidPhone(phone)) {
      setError('Please enter a valid mobile number (10–15 digits).');
      return;
    }

    if (role === 'donor') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (needsOrgName && !organizationName.trim()) {
        setError('Please enter your organization or group name.');
        return;
      }
    } else if (role === 'volunteer') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (!city.trim()) {
        setError('Please enter your city or service area.');
        return;
      }
    } else if (role === 'shelter') {
      if (!shelterName.trim() || !shelterAddress.trim()) {
        setError('Please enter both your shelter name and complete address.');
        return;
      }
      if (contactPerson.trim().length < 2) {
        setError('Please enter a contact person name.');
        return;
      }
      if (!city.trim() || !stateName.trim()) {
        setError('Please enter both city and state.');
        return;
      }
      if (!isValidPinCode(pinCode)) {
        setError('Please enter a valid 6-digit PIN code.');
        return;
      }
    }

    setSaving(true);
    try {
      await completeProfileSetup({
        fullName: role === 'shelter' ? contactPerson : fullName,
        phone,
        role,
        donorCategory: role === 'donor' ? donorCategory : undefined,
        organizationName: role === 'donor' && needsOrgName ? organizationName : undefined,
        city: role !== 'donor' ? city : undefined,
        state: role === 'shelter' ? stateName : undefined,
        pinCode: role === 'shelter' ? pinCode : undefined,
        volunteerPreference: role === 'volunteer' ? volunteerPreference : undefined,
        transportation: role === 'volunteer' ? transportation : undefined,
        availability: role === 'volunteer' ? availability : undefined,
        shelterName: role === 'shelter' ? shelterName : undefined,
        shelterCategory: role === 'shelter' ? shelterCategory : undefined,
        shelterAddress: role === 'shelter' ? shelterAddress : undefined,
        contactPerson: role === 'shelter' ? contactPerson : undefined,
        beneficiaryCount:
          role === 'shelter' && beneficiaryCount
            ? Math.max(0, Math.floor(Number(beneficiaryCount)))
            : undefined,
        additionalInfo: role === 'shelter' ? additionalInfo : undefined,
      });
      toast.success('Welcome to Blanket Run!');
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F7FC] p-5">
      <div className="w-full max-w-xl rounded-3xl border border-[#E2E8F0] bg-white p-7 shadow-sm md:p-9">
        <div className="mb-5 flex justify-center">
          <BrandLogo size="md" light={false} />
        </div>

        <h1 className="text-center font-display text-2xl font-extrabold text-[#0F172A]">
          Complete Your Profile
        </h1>
        <p className="mt-1 text-center text-sm font-medium text-[#64748B]">
          Confirm your role and add a few quick details before entering your dashboard.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            {(
              [
                { value: 'donor' as const, label: 'Donor', icon: Heart },
                { value: 'volunteer' as const, label: 'Volunteer', icon: Truck },
                { value: 'shelter' as const, label: 'Shelter', icon: HomeIcon },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setRole(opt.value);
                    setError('');
                  }}
                  className={`flex flex-col items-center gap-2 rounded-2xl border-2 px-3 py-3.5 transition-all ${
                    role === opt.value
                      ? 'border-[#1D5BF5] bg-[#EFF6FF] text-[#1D5BF5]'
                      : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="text-xs font-extrabold">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {role !== 'shelter' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="setup-name" className="block text-xs font-bold text-[#0F172A]">
                  Full Name <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="setup-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="setup-phone" className="block text-xs font-bold text-[#0F172A]">
                  Mobile Number <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="setup-phone"
                  type="tel"
                  required
                  placeholder="9823012345"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>

              {role === 'donor' && (
                <>
                  <div>
                    <label htmlFor="setup-dcat" className="block text-xs font-bold text-[#0F172A]">
                      Donor Category <span className="text-[#DC2626]">*</span>
                    </label>
                    <select
                      id="setup-dcat"
                      value={donorCategory}
                      onChange={(e) => setDonorCategory(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                    >
                      {DONOR_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  {needsOrgName && (
                    <div className="sm:col-span-2">
                      <label htmlFor="setup-org" className="block text-xs font-bold text-[#0F172A]">
                        Organization / Group Name <span className="text-[#DC2626]">*</span>
                      </label>
                      <input
                        id="setup-org"
                        type="text"
                        required
                        value={organizationName}
                        onChange={(e) => setOrganizationName(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                      />
                    </div>
                  )}
                </>
              )}

              {role === 'volunteer' && (
                <>
                  <div>
                    <label htmlFor="setup-city" className="block text-xs font-bold text-[#0F172A]">
                      City / Service Area <span className="text-[#DC2626]">*</span>
                    </label>
                    <input
                      id="setup-city"
                      type="text"
                      required
                      placeholder="Pune · Kothrud"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="setup-vpref" className="block text-xs font-bold text-[#0F172A]">
                      Volunteer Preference <span className="text-[#DC2626]">*</span>
                    </label>
                    <select
                      id="setup-vpref"
                      value={volunteerPreference}
                      onChange={(e) => setVolunteerPreference(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                    >
                      {VOLUNTEER_PREFERENCES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="setup-trans" className="block text-xs font-bold text-[#0F172A]">
                      Transportation <span className="text-[#94A3B8]">(optional)</span>
                    </label>
                    <select
                      id="setup-trans"
                      value={transportation}
                      onChange={(e) => setTransportation(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                    >
                      <option value="">Select mode</option>
                      {VOLUNTEER_TRANSPORT.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="setup-avail" className="block text-xs font-bold text-[#0F172A]">
                      Availability <span className="text-[#94A3B8]">(optional)</span>
                    </label>
                    <select
                      id="setup-avail"
                      value={availability}
                      onChange={(e) => setAvailability(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                    >
                      <option value="">Select availability</option>
                      {VOLUNTEER_AVAILABILITY.map((a) => (
                        <option key={a} value={a}>
                          {a}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>
          )}

          {role === 'shelter' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="setup-shname" className="block text-xs font-bold text-[#0F172A]">
                  Shelter / Organization Name <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="setup-shname"
                  type="text"
                  required
                  placeholder="Hope Night Shelter"
                  value={shelterName}
                  onChange={(e) => setShelterName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="setup-cperson" className="block text-xs font-bold text-[#0F172A]">
                  Contact Person <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="setup-cperson"
                  type="text"
                  required
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="setup-sphone" className="block text-xs font-bold text-[#0F172A]">
                  Mobile Number <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="setup-sphone"
                  type="tel"
                  required
                  placeholder="9823012345"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="setup-scat" className="block text-xs font-bold text-[#0F172A]">
                  Shelter Category <span className="text-[#DC2626]">*</span>
                </label>
                <select
                  id="setup-scat"
                  value={shelterCategory}
                  onChange={(e) => setShelterCategory(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                >
                  {SHELTER_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="setup-sben" className="block text-xs font-bold text-[#0F172A]">
                  Beneficiaries <span className="text-[#94A3B8]">(optional)</span>
                </label>
                <input
                  id="setup-sben"
                  type="number"
                  min="0"
                  value={beneficiaryCount}
                  onChange={(e) => setBeneficiaryCount(e.target.value)}
                  placeholder="e.g. 60"
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="setup-shaddr" className="block text-xs font-bold text-[#0F172A]">
                  Complete Shelter Address <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="setup-shaddr"
                  type="text"
                  required
                  placeholder="14 Riverbend Road, North Ward"
                  value={shelterAddress}
                  onChange={(e) => setShelterAddress(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="setup-scity" className="block text-xs font-bold text-[#0F172A]">
                  City <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="setup-scity"
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="setup-sstate" className="block text-xs font-bold text-[#0F172A]">
                  State <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="setup-sstate"
                  type="text"
                  required
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="setup-spin" className="block text-xs font-bold text-[#0F172A]">
                  PIN Code <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="setup-spin"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="411001"
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="setup-sinfo" className="block text-xs font-bold text-[#0F172A]">
                  Additional Info <span className="text-[#94A3B8]">(optional)</span>
                </label>
                <input
                  id="setup-sinfo"
                  type="text"
                  value={additionalInfo}
                  onChange={(e) => setAdditionalInfo(e.target.value)}
                  placeholder="Intake notes, gate info"
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-[#FEE2E2] px-4 py-2.5 text-xs font-bold text-[#B91C1C]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-[#1D5BF5] px-5 py-3 text-sm font-extrabold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            {saving ? 'Saving Profile...' : 'Continue to Dashboard'}
          </button>
        </form>
      </div>
    </div>
  );
}
