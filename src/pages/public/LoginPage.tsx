import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Heart,
  Home as HomeIcon,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { toast } from 'sonner';
import firebaseConfig from '../../../firebase-applet-config.json';
import { useAuth, type AuthActionError } from '../../context/AuthContext';
import { BrandLogo } from '../../components/BrandLogo';
import { MediaImage } from '../../components/MediaImage';
import { MEDIA } from '../../lib/media';
import {
  DONOR_CATEGORIES,
  isValidEmail,
  isValidPhone,
  isValidPinCode,
  SHELTER_CATEGORIES,
  VOLUNTEER_AVAILABILITY,
  VOLUNTEER_PREFERENCES,
  VOLUNTEER_TRANSPORT,
} from '../../lib/validation';
import type { PublicUserRole, UserRole } from '../../types';

interface LoginPageProps {
  defaultMode?: 'login' | 'register';
}

const ROLE_TABS: Array<{
  role: UserRole;
  label: string;
  icon: typeof Heart;
  headline: string;
  image: string;
}> = [
  {
    role: 'donor',
    label: 'Donor',
    icon: Heart,
    headline: 'Donate blankets & jackets and track every pickup.',
    image: MEDIA.donorBannerBlankets,
  },
  {
    role: 'volunteer',
    label: 'Volunteer',
    icon: Truck,
    headline: 'Collect winter donations and deliver warmth to shelters.',
    image: MEDIA.ngoVolunteersWinter,
  },
  {
    role: 'shelter',
    label: 'Shelter',
    icon: HomeIcon,
    headline: 'Request winter essentials and verify incoming deliveries.',
    image: MEDIA.communityWarmthHands,
  },
  {
    role: 'ngo_admin',
    label: 'Admin',
    icon: ShieldCheck,
    headline: 'Authorized coordinator access for operations & inventory.',
    image: MEDIA.heroBlanketStack,
  },
];

// Development / preview demo credential autofill only (never used to bypass real Firebase Auth)
const DEMO_CREDENTIALS: Record<UserRole, { email: string; password: string }> = {
  ngo_admin: { email: 'admin@blanketrun.demo', password: 'Admin@123' },
  donor: { email: 'donor@blanketrun.demo', password: 'Donor@123' },
  volunteer: { email: 'volunteer@blanketrun.demo', password: 'Volunteer@123' },
  shelter: { email: 'shelter@blanketrun.demo', password: 'Shelter@123' },
};

function isDevDemoEnvironment(): boolean {
  if (import.meta.env.DEV) return true;
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host.startsWith('ais-dev-');
}

function parseRole(raw: string | null): UserRole {
  if (raw === 'donor' || raw === 'volunteer' || raw === 'shelter' || raw === 'ngo_admin') {
    return raw;
  }
  return 'donor';
}

export function LoginPage({ defaultMode = 'login' }: LoginPageProps) {
  const {
    firebaseUser,
    profile,
    needsProfileSetup,
    authReady,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    registerAdminRequest,
    setPendingRole,
  } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialRole = parseRole(searchParams.get('role'));
  const paramMode = searchParams.get('mode');
  const registeredSuccess = searchParams.get('registered') === '1';
  const adminRequestSubmitted = searchParams.get('adminRequest') === '1';
  const initialMode: 'login' | 'register' =
    paramMode === 'register' || paramMode === 'login' ? paramMode : defaultMode;

  const [selectedRole, setSelectedRole] = useState<UserRole>(initialRole);
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');
  const [showFirebaseEnableHint, setShowFirebaseEnableHint] = useState(false);

  // Common auth fields
  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');

  // Donor fields
  const [donorCategory, setDonorCategory] = useState<string>(DONOR_CATEGORIES[0]);
  const [organizationName, setOrganizationName] = useState('');

  // Volunteer fields
  const [city, setCity] = useState('');
  const [volunteerPreference, setVolunteerPreference] = useState<string>(VOLUNTEER_PREFERENCES[2]);
  const [transportation, setTransportation] = useState('');
  const [availability, setAvailability] = useState('');

  // Shelter fields
  const [shelterName, setShelterName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [shelterCategory, setShelterCategory] = useState<string>(SHELTER_CATEGORIES[0]);
  const [shelterAddress, setShelterAddress] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [beneficiaryCount, setBeneficiaryCount] = useState('');
  const [additionalInfo, setAdditionalInfo] = useState('');

  // Admin registration request fields
  const [organizationAddress, setOrganizationAddress] = useState('');
  const [invitationCode, setInvitationCode] = useState('');

  const showDemoControls = isDevDemoEnvironment();

  useEffect(() => {
    const r = parseRole(searchParams.get('role'));
    setSelectedRole(r);
    const m = searchParams.get('mode');
    if (m === 'register' || m === 'login') setMode(m);
    const emailParam = searchParams.get('email');
    if (emailParam) setEmail(emailParam);
  }, [searchParams]);

  if (authReady && firebaseUser) {
    if (needsProfileSetup) {
      return <Navigate to="/setup-profile" replace />;
    }
    if (profile) {
      return (
        <Navigate
          to={profile.role === 'ngo_admin' ? '/admin/dashboard' : '/dashboard'}
          replace
        />
      );
    }
  }

  const isAdmin = selectedRole === 'ngo_admin';
  const effectiveMode = mode;
  const activeTab = ROLE_TABS.find((t) => t.role === selectedRole) ?? ROLE_TABS[0];
  const needsOrgName =
    selectedRole === 'donor' && donorCategory !== 'Individual' && donorCategory !== 'Family';

  const switchRole = (role: UserRole) => {
    setSelectedRole(role);
    setError('');
    setShowFirebaseEnableHint(false);
    setSearchParams({ role, mode }, { replace: true });
  };

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setError('');
    setShowFirebaseEnableHint(false);
    setSearchParams({ role: selectedRole, mode: next }, { replace: true });
  };

  const handleUseDemoAccount = () => {
    const creds = DEMO_CREDENTIALS[selectedRole];
    setError('');
    setShowFirebaseEnableHint(false);
    setMode('login');
    setSearchParams({ role: selectedRole, mode: 'login' }, { replace: true });
    setEmail(creds.email);
    setPassword(creds.password);
    toast.info(`Filled demo ${activeTab.label} credentials. Click Login to sign in.`);
  };

  const handleGoogleLogin = async () => {
    setError('');
    setShowFirebaseEnableHint(false);
    setGoogleBusy(true);
    try {
      if (selectedRole !== 'ngo_admin') {
        setPendingRole(selectedRole as PublicUserRole);
      }
      const res = await signInWithGoogle(selectedRole);
      if (res === 'NEEDS_SETUP') {
        toast.info('Please complete your role details to finish setting up your account.');
        navigate('/setup-profile');
      } else {
        if (!isAdmin && res.role !== selectedRole) {
          toast.info(
            `Signed in with your registered ${res.role.replace('_', ' ')} account.`
          );
        } else {
          toast.success(`Welcome back, ${res.fullName}!`);
        }
        navigate(res.role === 'ngo_admin' ? '/admin/dashboard' : '/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setShowFirebaseEnableHint(false);

    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (effectiveMode === 'login') {
      setBusy(true);
      try {
        const { profile: loggedIn, roleMismatch } = await signInWithEmail(
          email,
          password,
          selectedRole
        );
        if (roleMismatch) {
          toast.info(
            `You are registered as a ${loggedIn.role.replace('_', ' ')}. Opening your assigned dashboard.`
          );
        } else {
          toast.success(`Welcome back, ${loggedIn.fullName}!`);
        }
        navigate(loggedIn.role === 'ngo_admin' ? '/admin/dashboard' : '/dashboard');
      } catch (err) {
        const authErr = err as AuthActionError;
        setError(authErr.message || 'Unable to sign in.');
        if (authErr.isPasswordLoginDisabled) {
          setShowFirebaseEnableHint(true);
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    // Registration validation
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!isValidPhone(phone)) {
      setError('Please enter a valid mobile number (10–15 digits).');
      return;
    }

    if (selectedRole === 'donor') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (needsOrgName && !organizationName.trim()) {
        setError('Please enter your organization or group name.');
        return;
      }
    } else if (selectedRole === 'volunteer') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (!city.trim()) {
        setError('Please enter your city or service area.');
        return;
      }
    } else if (selectedRole === 'shelter') {
      if (!shelterName.trim()) {
        setError('Please enter the shelter or organization name.');
        return;
      }
      if (contactPerson.trim().length < 2) {
        setError('Please enter the primary contact person name.');
        return;
      }
      if (!shelterAddress.trim()) {
        setError('Please enter the complete shelter address.');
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
    } else if (selectedRole === 'ngo_admin') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (organizationName.trim().length < 2) {
        setError('Please enter your NGO or organization name.');
        return;
      }
      if (organizationAddress.trim().length < 5) {
        setError('Please enter the complete organization address.');
        return;
      }
      if (city.trim().length < 2) {
        setError('Please enter your city.');
        return;
      }
    }

    setBusy(true);
    try {
      const registeredEmail = email.trim().toLowerCase();
      if (selectedRole === 'ngo_admin') {
        await registerAdminRequest({
          fullName,
          organizationName,
          email: registeredEmail,
          phone,
          organizationAddress,
          city,
          password,
          invitationCodeHint: invitationCode,
        });
        toast.success(
          'Your admin access request has been submitted for approval by an authorized administrator.'
        );
        setPassword('');
        setConfirmPassword('');
        setInvitationCode('');
        setMode('login');
        setSearchParams(
          { role: 'ngo_admin', mode: 'login', adminRequest: '1', email: registeredEmail },
          { replace: true }
        );
        return;
      }

      const publicRole = selectedRole as PublicUserRole;
      await registerWithEmail({
        email: registeredEmail,
        password,
        role: publicRole,
        fullName: selectedRole === 'shelter' ? contactPerson : fullName,
        phone,
        donorCategory: selectedRole === 'donor' ? donorCategory : undefined,
        organizationName: selectedRole === 'donor' && needsOrgName ? organizationName : undefined,
        city: selectedRole !== 'donor' ? city : undefined,
        state: selectedRole === 'shelter' ? stateName : undefined,
        pinCode: selectedRole === 'shelter' ? pinCode : undefined,
        volunteerPreference: selectedRole === 'volunteer' ? volunteerPreference : undefined,
        transportation: selectedRole === 'volunteer' ? transportation : undefined,
        availability: selectedRole === 'volunteer' ? availability : undefined,
        shelterName: selectedRole === 'shelter' ? shelterName : undefined,
        shelterCategory: selectedRole === 'shelter' ? shelterCategory : undefined,
        shelterAddress: selectedRole === 'shelter' ? shelterAddress : undefined,
        contactPerson: selectedRole === 'shelter' ? contactPerson : undefined,
        beneficiaryCount:
          selectedRole === 'shelter' && beneficiaryCount
            ? Math.max(0, Math.floor(Number(beneficiaryCount)))
            : undefined,
        additionalInfo: selectedRole === 'shelter' ? additionalInfo : undefined,
      });

      toast.success(`${activeTab.label} account created successfully! Please log in.`);
      setPassword('');
      setConfirmPassword('');
      setMode('login');
      setSearchParams(
        { role: publicRole, mode: 'login', registered: '1', email: registeredEmail },
        { replace: true }
      );
    } catch (err) {
      const authErr = err as AuthActionError;
      setError(authErr.message || 'Unable to create account.');
      if (authErr.isPasswordLoginDisabled) {
        setShowFirebaseEnableHint(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const firebaseProvidersUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;

  return (
    <div className="grid min-h-screen grid-cols-1 bg-[#F4F7FC] lg:grid-cols-12">
      {/* Left Sticky Navy Split Panel with Blanket Imagery */}
      <aside className="hidden flex-col justify-between bg-[#0F172A] p-10 text-white lg:sticky lg:top-0 lg:col-span-5 lg:flex lg:h-screen">
        <Link to="/" className="w-fit">
          <BrandLogo size="lg" light />
        </Link>

        <div className="space-y-6">
          <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#1E293B] shadow-2xl">
            <MediaImage
              src={activeTab.image}
              alt={`${activeTab.label} winter relief imagery`}
              className="h-64 w-full object-cover"
            />
          </div>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#60A5FA]">
              {activeTab.label} Portal
            </p>
            <h1 className="mt-2 font-display text-3xl font-extrabold leading-tight">
              Share Warmth.
              <br />
              Deliver Hope.
            </h1>
            <p className="mt-3 text-sm font-medium leading-relaxed text-slate-300">
              {activeTab.headline}
            </p>
          </div>
        </div>

        <p className="text-xs font-medium text-slate-400">
          Blanket Run · Winter Donation &amp; Distribution Platform
        </p>
      </aside>

      {/* Right Scrollable Authentication Form */}
      <main className="flex flex-col items-center justify-start p-5 py-8 sm:p-8 lg:col-span-7 lg:justify-center">
        <div className="w-full max-w-xl rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-5 flex items-center justify-between gap-4">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#64748B] transition-colors hover:text-[#0F172A]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to home
            </Link>
            <div className="lg:hidden">
              <BrandLogo size="sm" light={false} />
            </div>
          </div>

          {/* Role Selector Tabs */}
          <div className="grid grid-cols-4 gap-2 rounded-2xl bg-[#F1F5F9] p-1.5">
            {ROLE_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = selectedRole === tab.role;
              return (
                <button
                  key={tab.role}
                  type="button"
                  onClick={() => switchRole(tab.role)}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-xs font-extrabold transition-all sm:flex-row sm:gap-1.5 ${
                    active
                      ? 'bg-white text-[#1D5BF5] shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
                {isAdmin
                  ? effectiveMode === 'register'
                    ? 'Request Admin Access'
                    : 'NGO Admin Login'
                  : effectiveMode === 'register'
                  ? `Register as ${activeTab.label}`
                  : `${activeTab.label} Login`}
              </h2>
              <p className="mt-1.5 text-sm font-medium text-[#64748B]">
                {isAdmin
                  ? effectiveMode === 'register'
                    ? 'Submit an official coordinator request. An existing verified admin must approve it before sign-in is enabled.'
                    : 'Sign in with your authorized coordinator account or request access below.'
                  : effectiveMode === 'register'
                  ? 'Create your account below or continue with Google.'
                  : 'Welcome back. Sign in to open your Blanket Run dashboard.'}
              </p>
            </div>

            {showDemoControls && (
              <button
                type="button"
                onClick={handleUseDemoAccount}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-bold text-[#1D5BF5] transition-colors hover:bg-[#DBEAFE]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Use Demo Account
              </button>
            )}
          </div>

          {registeredSuccess && effectiveMode === 'login' && !isAdmin && (
            <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-4 py-3 text-xs font-bold text-[#166534]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
              <span>
                Registration complete! Enter your password below to log in to your new{' '}
                {activeTab.label} account.
              </span>
            </div>
          )}

          {adminRequestSubmitted && effectiveMode === 'login' && isAdmin && (
            <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-4 py-3 text-xs font-bold text-[#166534]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
              <span>
                Your admin access request has been submitted for approval by an authorized
                administrator. You will be able to sign in after approval.
              </span>
            </div>
          )}

          {error && (
            <div className="mt-5 space-y-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-bold leading-relaxed text-[#B91C1C]">
              <p>{error}</p>
              {showFirebaseEnableHint && (
                <div className="border-t border-[#FECACA] pt-2 text-[11px] font-medium text-[#991B1B]">
                  <p>
                    Project ID: <strong className="font-mono">{firebaseConfig.projectId}</strong> ·
                    Enable <strong>Email/Password</strong> in Firebase Console so email login,
                    registration, and demo credentials authenticate against Firebase Auth.
                  </p>
                  <a
                    href={firebaseProvidersUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 font-extrabold text-[#B91C1C] underline hover:text-[#7F1D1D]"
                  >
                    Open Firebase Sign-in Providers
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Optional Google Sign-In */}
          <button
            type="button"
            disabled={googleBusy || busy}
            onClick={handleGoogleLogin}
            className="mt-5 flex w-full items-center justify-center gap-3 rounded-xl border border-[#CBD5E1] bg-white px-5 py-3 text-sm font-bold text-[#0F172A] shadow-xs transition-all hover:border-[#94A3B8] hover:bg-[#F8FAFC] disabled:opacity-60"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            {googleBusy ? 'Connecting to Google...' : 'Continue with Google'}
          </button>

          <div className="my-5 flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
            <div className="h-px flex-1 bg-[#E2E8F0]" />
            <span>or use email</span>
            <div className="h-px flex-1 bg-[#E2E8F0]" />
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            {/* Registration-only role-specific fields */}
            {effectiveMode === 'register' && selectedRole === 'donor' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="auth-fullname" className="block text-xs font-bold text-[#0F172A]">
                    Full Name <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Kunal Patil"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="auth-phone" className="block text-xs font-bold text-[#0F172A]">
                    Mobile Number <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9823012345"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="auth-donor-cat" className="block text-xs font-bold text-[#0F172A]">
                    Donor Category <span className="text-[#DC2626]">*</span>
                  </label>
                  <select
                    id="auth-donor-cat"
                    value={donorCategory}
                    onChange={(e) => setDonorCategory(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  >
                    {DONOR_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                {needsOrgName && (
                  <div className="sm:col-span-2">
                    <label htmlFor="auth-org" className="block text-xs font-bold text-[#0F172A]">
                      Organization / Group Name <span className="text-[#DC2626]">*</span>
                    </label>
                    <input
                      id="auth-org"
                      type="text"
                      required
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      placeholder="Greenfield Community Club"
                      className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                    />
                  </div>
                )}
              </div>
            )}

            {effectiveMode === 'register' && selectedRole === 'volunteer' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="auth-v-name" className="block text-xs font-bold text-[#0F172A]">
                    Full Name <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-v-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Sneha Desai"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="auth-v-phone" className="block text-xs font-bold text-[#0F172A]">
                    Mobile Number <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-v-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9823012345"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="auth-v-city" className="block text-xs font-bold text-[#0F172A]">
                    City / Service Area <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-v-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Pune · Kothrud"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="auth-v-pref" className="block text-xs font-bold text-[#0F172A]">
                    Volunteer Preference <span className="text-[#DC2626]">*</span>
                  </label>
                  <select
                    id="auth-v-pref"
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
                  <label htmlFor="auth-v-trans" className="block text-xs font-bold text-[#0F172A]">
                    Transportation <span className="text-[#94A3B8]">(optional)</span>
                  </label>
                  <select
                    id="auth-v-trans"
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
                  <label htmlFor="auth-v-avail" className="block text-xs font-bold text-[#0F172A]">
                    Availability <span className="text-[#94A3B8]">(optional)</span>
                  </label>
                  <select
                    id="auth-v-avail"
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
              </div>
            )}

            {effectiveMode === 'register' && selectedRole === 'shelter' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="auth-s-name" className="block text-xs font-bold text-[#0F172A]">
                    Shelter / Organization Name <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-s-name"
                    type="text"
                    required
                    value={shelterName}
                    onChange={(e) => setShelterName(e.target.value)}
                    placeholder="Hope Night Shelter"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="auth-s-contact" className="block text-xs font-bold text-[#0F172A]">
                    Contact Person <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-s-contact"
                    type="text"
                    required
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="Meera Kulkarni"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="auth-s-phone" className="block text-xs font-bold text-[#0F172A]">
                    Mobile Number <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-s-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9823012345"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="auth-s-cat" className="block text-xs font-bold text-[#0F172A]">
                    Shelter Category <span className="text-[#DC2626]">*</span>
                  </label>
                  <select
                    id="auth-s-cat"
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
                  <label htmlFor="auth-s-ben" className="block text-xs font-bold text-[#0F172A]">
                    Beneficiaries <span className="text-[#94A3B8]">(optional)</span>
                  </label>
                  <input
                    id="auth-s-ben"
                    type="number"
                    min="0"
                    value={beneficiaryCount}
                    onChange={(e) => setBeneficiaryCount(e.target.value)}
                    placeholder="e.g. 60"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="auth-s-addr" className="block text-xs font-bold text-[#0F172A]">
                    Complete Shelter Address <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-s-addr"
                    type="text"
                    required
                    value={shelterAddress}
                    onChange={(e) => setShelterAddress(e.target.value)}
                    placeholder="14 Riverbend Road, North Ward"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="auth-s-city" className="block text-xs font-bold text-[#0F172A]">
                    City <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-s-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Pune"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="auth-s-state" className="block text-xs font-bold text-[#0F172A]">
                    State <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-s-state"
                    type="text"
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="Maharashtra"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="auth-s-pin" className="block text-xs font-bold text-[#0F172A]">
                    PIN Code <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-s-pin"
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
                  <label htmlFor="auth-s-info" className="block text-xs font-bold text-[#0F172A]">
                    Additional Info <span className="text-[#94A3B8]">(optional)</span>
                  </label>
                  <input
                    id="auth-s-info"
                    type="text"
                    value={additionalInfo}
                    onChange={(e) => setAdditionalInfo(e.target.value)}
                    placeholder="Night shelter intake hours, etc."
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {effectiveMode === 'register' && selectedRole === 'ngo_admin' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="auth-a-name" className="block text-xs font-bold text-[#0F172A]">
                    Full Name <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-a-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Priya Sharma"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="auth-a-org" className="block text-xs font-bold text-[#0F172A]">
                    NGO / Organization Name <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-a-org"
                    type="text"
                    required
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    placeholder="Blanket Run Foundation"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="auth-a-phone" className="block text-xs font-bold text-[#0F172A]">
                    Mobile Number <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-a-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9823012345"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="auth-a-city" className="block text-xs font-bold text-[#0F172A]">
                    City <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-a-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Pune"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="auth-a-addr" className="block text-xs font-bold text-[#0F172A]">
                    Organization Address <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="auth-a-addr"
                    type="text"
                    required
                    value={organizationAddress}
                    onChange={(e) => setOrganizationAddress(e.target.value)}
                    placeholder="22 Relief Plaza, Shivajinagar"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="auth-a-code" className="block text-xs font-bold text-[#0F172A]">
                    Admin Invitation Code <span className="text-[#94A3B8]">(optional reference for review)</span>
                  </label>
                  <input
                    id="auth-a-code"
                    type="text"
                    maxLength={64}
                    value={invitationCode}
                    onChange={(e) => setInvitationCode(e.target.value)}
                    placeholder="Optional code provided by your NGO coordinator"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Email & Password Fields */}
            <div>
              <label htmlFor="auth-email" className="block text-xs font-bold text-[#0F172A]">
                {isAdmin ? 'Official Email Address' : 'Email Address'}{' '}
                <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={isAdmin ? 'coordinator@organization.org' : 'you@example.com'}
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>

            <div className={effectiveMode === 'register' ? 'grid grid-cols-1 gap-4 sm:grid-cols-2' : ''}>
              <div>
                <label htmlFor="auth-password" className="block text-xs font-bold text-[#0F172A]">
                  {isAdmin ? 'Admin Password' : 'Password'}{' '}
                  <span className="text-[#DC2626]">*</span>
                </label>
                <div className="relative mt-1">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={effectiveMode === 'register' ? 'new-password' : 'current-password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 pr-10 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {effectiveMode === 'register' && (
                <div>
                  <label htmlFor="auth-confirm" className="block text-xs font-bold text-[#0F172A]">
                    Confirm Password <span className="text-[#DC2626]">*</span>
                  </label>
                  <div className="relative mt-1">
                    <input
                      id="auth-confirm"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 pr-10 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label="Toggle confirm password visibility"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A]"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={busy || googleBusy}
              className="mt-2 w-full rounded-xl bg-[#1D5BF5] px-5 py-3 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {busy
                ? effectiveMode === 'register'
                  ? isAdmin
                    ? 'Submitting Request...'
                    : 'Creating Account...'
                  : 'Signing In...'
                : isAdmin
                ? effectiveMode === 'register'
                  ? 'Submit Admin Request'
                  : 'Admin Login'
                : effectiveMode === 'register'
                ? `Register as ${activeTab.label}`
                : `Login as ${activeTab.label}`}
            </button>
          </form>

          <p className="mt-5 text-center text-sm font-medium text-[#64748B]">
            {effectiveMode === 'register' ? (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-extrabold text-[#1D5BF5] hover:underline"
                >
                  Login
                </button>
              </>
            ) : (
              <>
                {isAdmin ? 'Need NGO Admin access?' : "Don't have an account?"}{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-extrabold text-[#1D5BF5] hover:underline"
                >
                  {isAdmin ? 'Request Access' : 'Register'}
                </button>
              </>
            )}
          </p>

          {isAdmin && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#DBEAFE] bg-[#EFF6FF] p-3.5 text-xs text-[#1E3A8A]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1D5BF5]" />
              <p className="font-medium">
                Admin access requires approval from an existing verified NGO Admin. Submitting a
                request does not grant administrator privileges automatically.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
