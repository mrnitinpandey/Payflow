import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 text-center">
      <h1 className="text-4xl font-bold text-[#101828]">404</h1>
      <p className="mt-2 text-sm text-[#64748B]">The page you are looking for does not exist.</p>
      <Link
        href="/"
        className="mt-6 rounded-lg bg-[#101828] px-4 py-2 text-sm font-semibold text-white hover:bg-[#172554]"
      >
        Back to Home
      </Link>
    </div>
  );
}
