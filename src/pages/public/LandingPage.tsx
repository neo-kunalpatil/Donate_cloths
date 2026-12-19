import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ClipboardCheck,
  Heart,
  Home as HomeIcon,
  Layers,
  Mail,
  MapPin,
  Menu,
  PackageCheck,
  Phone,
  ShieldCheck,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { MediaImage } from '../../components/MediaImage';
import { MEDIA } from '../../lib/media';
import { fetchPlatformStats } from '../../services/blanketRunService';
import type { PlatformStats } from '../../types';

const ROLE_CARDS = [
  {
    key: 'donor',
    title: 'Donor',
    description: 'Donate blankets and jackets and track their distribution.',
    cta: 'Become a Donor',
    href: '/login?role=donor&mode=register',
    image: MEDIA.ngoDonorGiving,
    icon: Heart,
    accentBg: 'bg-[#EFF6FF]',
    accentText: 'text-[#1D5BF5]',
    hoverBorder: 'hover:border-[#1D5BF5]',
  },
  {
    key: 'volunteer',
    title: 'Volunteer',
    description: 'Collect donations and deliver warmth to shelters.',
    cta: 'Join as Volunteer',
    href: '/login?role=volunteer&mode=register',
    image: MEDIA.ngoVolunteersWinter,
    icon: Truck,
    accentBg: 'bg-[#ECFDF5]',
    accentText: 'text-[#059669]',
    hoverBorder: 'hover:border-[#059669]',
  },
  {
    key: 'shelter',
    title: 'Shelter',
    description: 'Request winter essentials and track deliveries.',
    cta: 'Register Shelter',
    href: '/login?role=shelter&mode=register',
    image: MEDIA.ngoShelterCare,
    icon: HomeIcon,
    accentBg: 'bg-[#FFF7ED]',
    accentText: 'text-[#EA580C]',
    hoverBorder: 'hover:border-[#EA580C]',
  },
  {
    key: 'ngo_admin',
    title: 'NGO Admin',
    description: 'Manage donations, inventory, volunteers and distributions.',
    cta: 'Admin Login',
    href: '/login?role=ngo_admin&mode=login',
    image: MEDIA.heroBlanketStack,
    icon: ShieldCheck,
    accentBg: 'bg-[#F1F5F9]',
    accentText: 'text-[#0F172A]',
    hoverBorder: 'hover:border-[#0F172A]',
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Donation',
    desc: 'Donors submit blankets or jackets with condition and pickup preferences.',
    icon: Heart,
    tone: 'bg-[#EFF6FF] text-[#1D5BF5]',
  },
  {
    step: '02',
    title: 'Collection',
    desc: 'Volunteers claim approved runs and pick up items from donors safely.',
    icon: Truck,
    tone: 'bg-[#ECFDF5] text-[#059669]',
  },
  {
    step: '03',
    title: 'Inventory',
    desc: 'Warehouse handovers log every blanket and jacket into verified stock.',
    icon: Layers,
    tone: 'bg-[#F3E8FF] text-[#7C3AED]',
  },
  {
    step: '04',
    title: 'Shelter Request',
    desc: 'Registered shelters submit winter needs based on urgency and count.',
    icon: ClipboardCheck,
    tone: 'bg-[#FFF7ED] text-[#EA580C]',
  },
  {
    step: '05',
    title: 'Distribution',
    desc: 'Volunteers deliver supplies and shelters confirm exact received quantities.',
    icon: PackageCheck,
    tone: 'bg-[#EFF6FF] text-[#1D5BF5]',
  },
];

export function LandingPage() {
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    void fetchPlatformStats().then((data) => {
      if (data) setStats(data);
    });
  }, []);

  const navLinks = [
    { label: 'Home', href: '#home' },
    { label: 'About', href: '#about' },
    { label: 'How It Works', href: '#how-it-works' },
    { label: 'Get Involved', href: '#get-involved' },
  ];

  const impactCards = [
    {
      label: 'Blankets Donated',
      value: stats?.blanketsDonated ?? null,
      accent: 'text-[#1D5BF5]',
      bg: 'bg-[#EFF6FF]',
    },
    {
      label: 'Jackets Donated',
      value: stats?.jacketsDonated ?? null,
      accent: 'text-[#059669]',
      bg: 'bg-[#ECFDF5]',
    },
    {
      label: 'Completed Deliveries',
      value: stats?.completedDeliveries ?? null,
      accent: 'text-[#7C3AED]',
      bg: 'bg-[#F3E8FF]',
    },
    {
      label: 'Shelters Supported',
      value: stats?.sheltersSupported ?? null,
      accent: 'text-[#EA580C]',
      bg: 'bg-[#FFF7ED]',
    },
  ];

  return (
    <div id="home" className="min-h-screen bg-[#FFFFFF] text-[#0F172A]">
      {/* Sticky NGO Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-6 px-5 sm:px-6 lg:px-8">
          <Link to="/" className="shrink-0 whitespace-nowrap">
            <BrandLogo size="sm" light={false} />
          </Link>

          <nav className="hidden items-center gap-8 text-sm font-bold text-[#475569] md:flex">
            {navLinks.map((item) => (
              <a
                key={item.label}
                href={item.href}
                className="whitespace-nowrap transition-colors hover:text-[#1D5BF5]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden shrink-0 items-center gap-3 md:flex">
            <Link
              to="/login"
              className="rounded-xl px-4 py-2 text-sm font-bold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] whitespace-nowrap"
            >
              Login
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5BF5] px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition-all hover:bg-[#1D4ED8] hover:shadow-md whitespace-nowrap"
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] text-[#0F172A] md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[#E2E8F0] bg-white px-5 py-4 md:hidden">
            <nav className="flex flex-col gap-3">
              {navLinks.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm font-bold text-[#334155] hover:bg-[#F1F5F9]"
                >
                  {item.label}
                </a>
              ))}
              <div className="mt-2 grid grid-cols-2 gap-3 border-t border-[#E2E8F0] pt-4">
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl border border-[#CBD5E1] px-4 py-2.5 text-center text-sm font-bold text-[#0F172A]"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl bg-[#1D5BF5] px-4 py-2.5 text-center text-sm font-extrabold text-white"
                >
                  Get Started
                </Link>
              </div>
            </nav>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[#E2E8F0] bg-gradient-to-br from-[#F8FAFF] via-white to-[#EFF6FF]">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-5 py-14 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-20">
          <div className="lg:col-span-6">
            <h1 className="font-display text-4xl font-extrabold leading-[1.06] tracking-tight text-[#0F172A] sm:text-5xl lg:text-[58px] text-balance">
              Share Warmth.
              <br />
              <span className="text-[#1D5BF5]">Deliver Hope.</span>
            </h1>

            <p className="mt-5 max-w-xl text-base font-medium leading-relaxed text-[#475569] sm:text-lg">
              Blanket Run connects generous donors, dedicated volunteers, NGO coordinators, and
              local shelters so every donated blanket and winter jacket reaches someone in need
              with complete transparency.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                to="/login?role=donor&mode=register"
                className="group inline-flex items-center gap-2 rounded-xl bg-[#1D5BF5] px-6 py-3.5 text-sm font-extrabold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#1D4ED8] hover:shadow-lg"
              >
                Donate Now
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
              <Link
                to="/login?role=volunteer&mode=register"
                className="inline-flex items-center gap-2 rounded-xl border-2 border-[#0F172A] bg-white px-6 py-3 text-sm font-extrabold text-[#0F172A] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#0F172A] hover:text-white"
              >
                Become a Volunteer
              </Link>
            </div>

            <div className="mt-9 grid grid-cols-3 gap-4 border-t border-[#E2E8F0] pt-6 max-w-lg">
              <div>
                <p className="font-display text-lg font-extrabold text-[#0F172A]">4 Roles</p>
                <p className="text-xs font-medium text-[#64748B]">One connected flow</p>
              </div>
              <div>
                <p className="font-display text-lg font-extrabold text-[#0F172A]">Verified</p>
                <p className="text-xs font-medium text-[#64748B]">Handover &amp; receipts</p>
              </div>
              <div>
                <p className="font-display text-lg font-extrabold text-[#0F172A]">Protected</p>
                <p className="text-xs font-medium text-[#64748B]">Private donor details</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="grid grid-cols-12 gap-4">
              <div className="col-span-12 overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white shadow-xl">
                <MediaImage
                  src={MEDIA.ngoVolunteersWinter}
                  alt="Volunteers packing warm blankets and winter jackets for community delivery"
                  className="h-64 w-full object-cover sm:h-80 lg:h-[340px]"
                />
              </div>
              <div className="col-span-6 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-md">
                <MediaImage
                  src={MEDIA.heroBlanketStack}
                  alt="Clean neatly folded winter blankets ready for distribution"
                  className="h-32 w-full object-cover sm:h-36"
                />
              </div>
              <div className="col-span-6 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-md">
                <MediaImage
                  src={MEDIA.ngoDonorGiving}
                  alt="Community donor handing warm winter clothing to a volunteer"
                  className="h-32 w-full object-cover sm:h-36"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Our Impact (Strictly live database metrics) */}
      <section id="impact" className="bg-[#0F172A] py-14 text-white">
        <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-white">
                Our Impact
              </h2>
              <p className="mt-1.5 text-sm font-medium text-slate-300">
                Real-time community totals recorded directly across verified donations and shelter
                deliveries.
              </p>
            </div>
            <Link
              to="/login?role=donor&mode=register"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#93C5FD] transition-colors hover:text-white"
            >
              Add your contribution
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {impactCards.map((card) => (
              <div
                key={card.label}
                className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm transition-transform duration-200 hover:-translate-y-0.5 hover:bg-white/[0.08]"
              >
                <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  {card.label}
                </p>
                <p className="mt-3 font-display text-4xl font-extrabold tabular-nums text-white">
                  {card.value !== null ? card.value.toLocaleString() : '—'}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Our Mission */}
      <section id="about" className="border-b border-[#E2E8F0] bg-white py-20">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-5 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="grid grid-cols-2 gap-4 lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-[#E2E8F0] shadow-md">
              <MediaImage
                src={MEDIA.ngoDonorGiving}
                alt="Donor passing folded winter blankets to a volunteer"
                className="h-64 w-full object-cover sm:h-72"
              />
            </div>
            <div className="mt-8 overflow-hidden rounded-3xl border border-[#E2E8F0] shadow-md">
              <MediaImage
                src={MEDIA.ngoShelterCare}
                alt="Warm winter supplies arriving at a community shelter"
                className="h-64 w-full object-cover sm:h-72"
              />
            </div>
          </div>

          <div className="lg:col-span-6">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-4xl">
              Our Mission
            </h2>
            <p className="mt-4 text-base font-medium leading-relaxed text-[#475569]">
              Every winter, thousands of families and individuals in temporary shelters face harsh
              cold without adequate blankets or warm jackets—while generous households often have
              clean, unused winter wear sitting idle because coordination is slow and fragmented.
            </p>
            <p className="mt-3.5 text-base font-medium leading-relaxed text-[#475569]">
              Blanket Run solves this gap by replacing scattered messages and unverified handoffs
              with one structured relief pipeline. Donors know their items were collected,
              volunteers know exactly where to go after claiming a run, NGO teams manage real
              stock levels, and shelters receive the exact winter essentials they requested.
            </p>

            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
                <Users className="h-6 w-6 text-[#1D5BF5]" />
                <h3 className="mt-3 font-display text-base font-extrabold text-[#0F172A]">
                  Community Driven
                </h3>
                <p className="mt-1 text-sm font-medium text-[#475569]">
                  Uniting individuals, local volunteers, and neighborhood shelters in real time.
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
                <ShieldCheck className="h-6 w-6 text-[#1D5BF5]" />
                <h3 className="mt-3 font-display text-base font-extrabold text-[#0F172A]">
                  Accountable Logistics
                </h3>
                <p className="mt-1 text-sm font-medium text-[#475569]">
                  Every handover, stock reservation, and shelter receipt is logged step by step.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works — 5 Connected Steps */}
      <section id="how-it-works" className="border-b border-[#E2E8F0] bg-[#F4F7FC] py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-4xl">
              How It Works
            </h2>
            <p className="mt-3 text-base font-medium text-[#475569]">
              A transparent five-stage journey that moves every donated blanket and jacket from a
              donor’s home into the hands of a shelter guest.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {WORKFLOW_STEPS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="relative flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-[#BFDBFE] hover:shadow-md"
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-xl ${item.tone}`}
                    >
                      <Icon className="h-6 w-6" />
                    </div>
                    <span className="font-display text-xl font-extrabold tabular-nums text-[#CBD5E1]">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-5 font-display text-lg font-extrabold text-[#0F172A]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm font-medium leading-relaxed text-[#475569]">
                    {item.desc}
                  </p>
                  {idx < WORKFLOW_STEPS.length - 1 && (
                    <ArrowRight className="absolute -right-3.5 top-1/2 hidden h-5 w-5 -translate-y-1/2 text-[#94A3B8] lg:block" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Choose Your Role — 4 Interactive Role Cards */}
      <section id="get-involved" className="bg-white py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-4xl">
              Choose Your Role
            </h2>
            <p className="mt-3 text-base font-medium text-[#475569]">
              Join Blanket Run in the role that fits you best. Each portal is tailored with the
              exact tools and tracking you need.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {ROLE_CARDS.map((role) => {
              const Icon = role.icon;
              return (
                <Link
                  key={role.key}
                  to={role.href}
                  className={`group flex flex-col overflow-hidden rounded-3xl border-2 border-[#E2E8F0] bg-white shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl ${role.hoverBorder}`}
                >
                  <div className="relative h-44 overflow-hidden bg-[#F1F5F9]">
                    <MediaImage
                      src={role.image}
                      alt={`${role.title} role on Blanket Run`}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>

                  <div className="flex flex-1 flex-col p-6">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-xl ${role.accentBg} ${role.accentText}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>

                    <h3 className="mt-4 font-display text-xl font-extrabold text-[#0F172A]">
                      {role.title}
                    </h3>
                    <p className="mt-2 flex-1 text-sm font-medium leading-relaxed text-[#475569]">
                      {role.description}
                    </p>

                    <div className="mt-6 flex items-center justify-between border-t border-[#F1F5F9] pt-4 text-sm font-extrabold text-[#1D5BF5] transition-colors group-hover:text-[#0F172A]">
                      <span>{role.cta}</span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EFF6FF] transition-all duration-200 group-hover:translate-x-1 group-hover:bg-[#1D5BF5] group-hover:text-white">
                        <ArrowRight className="h-4 w-4" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#1E293B] bg-[#0F172A] text-slate-300">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-5 py-14 sm:px-6 md:grid-cols-12 lg:px-8">
          <div className="md:col-span-5">
            <BrandLogo size="md" light />
            <p className="mt-4 max-w-sm text-sm font-medium leading-relaxed text-slate-400">
              A transparent winter relief network connecting donors, volunteers, NGO coordinators,
              and local shelters to bring warmth where it matters most.
            </p>
          </div>

          <div className="md:col-span-2">
            <h4 className="font-display text-sm font-extrabold uppercase tracking-wider text-white">
              Quick Links
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm font-medium">
              {navLinks.map((item) => (
                <li key={item.label}>
                  <a href={item.href} className="transition-colors hover:text-white">
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-2">
            <h4 className="font-display text-sm font-extrabold uppercase tracking-wider text-white">
              Get Started
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm font-medium">
              <li>
                <Link to="/login?role=donor&mode=register" className="hover:text-white">
                  Donate Now
                </Link>
              </li>
              <li>
                <Link to="/login?role=volunteer&mode=register" className="hover:text-white">
                  Volunteer
                </Link>
              </li>
              <li>
                <Link to="/login?role=shelter&mode=register" className="hover:text-white">
                  Register Shelter
                </Link>
              </li>
              <li>
                <Link to="/login?role=ngo_admin&mode=login" className="hover:text-white">
                  Admin Login
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h4 className="font-display text-sm font-extrabold uppercase tracking-wider text-white">
              Contact
            </h4>
            <ul className="mt-4 space-y-3 text-sm font-medium text-slate-400">
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" />
                <span>Blanket Run Collection Center, Central Relief Hub, Sector 4</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 shrink-0 text-[#60A5FA]" />
                <span>support@blanketrun.org</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-[#60A5FA]" />
                <span>+91 98230 12345</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5 text-xs font-medium text-slate-400 sm:px-6 lg:px-8">
            <p>© {new Date().getFullYear()} Blanket Run. Share Warmth. Deliver Hope.</p>
            <p>Built for transparent winter donation coordination.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
