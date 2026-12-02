import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#f4f6f9] text-[#0b0f17] flex flex-col items-center justify-center p-6 text-center font-sans">
      <div className="max-w-md space-y-4">
        <span className="font-mono text-xs uppercase tracking-widest text-blue-600 font-bold">
          404 · Page Not Found
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-[#0b0f17]">
          Opportunity or Route Not Found
        </h1>
        <p className="text-xs text-[#5b6475] leading-relaxed">
          The requested path does not exist on your personal career board canvas.
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center justify-center px-4 py-2 bg-[#0b0f17] text-[#f4f6f9] rounded-xl text-xs font-mono uppercase tracking-wider hover:bg-slate-800 transition-colors shadow-2xs"
          >
            Return to Board Canvas
          </Link>
        </div>
      </div>
    </div>
  );
}
