import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-50 to-indigo-50 flex flex-col items-center justify-center p-4">
      <Link
        href="/"
        className="mb-8 flex items-center gap-2"
      >
        <div className="h-9 w-9 rounded-xl bg-brand-600 flex items-center justify-center">
          <span className="text-white font-bold">T</span>
        </div>
        <span className="font-bold text-gray-900 text-xl">TutorHub</span>
      </Link>
      {children}
    </div>
  );
}
