import { Link } from 'react-router-dom';

export function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F7FC] p-6 text-center">
      <p className="font-display text-6xl font-extrabold text-[#1D5BF5]">404</p>
      <h1 className="mt-3 font-display text-2xl font-extrabold text-[#0F172A]">
        Page not found
      </h1>
      <p className="mt-1 text-sm font-medium text-[#64748B]">
        The page you are looking for does not exist or has moved.
      </p>
      <Link
        to="/"
        className="mt-6 rounded-xl bg-[#1D5BF5] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1D4ED8]"
      >
        Return Home
      </Link>
    </div>
  );
}
