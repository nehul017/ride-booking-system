export function Button({ children, variant = 'primary', className = '', ...props }) {
  const styles = {
    primary: 'bg-ink text-white hover:bg-black',
    tide: 'bg-tide text-white hover:bg-teal-800',
    ghost: 'bg-white text-ink border border-line hover:bg-mist',
    danger: 'bg-white text-red-700 border border-red-200 hover:bg-red-50',
  };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Field({ label, error, children }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-semibold text-ink">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : null}
    </label>
  );
}

export const inputClass =
  'w-full rounded-2xl border border-line bg-white px-3.5 py-3 text-sm outline-none ring-tide/30 focus:ring-4';

export function Card({ children, className = '' }) {
  return (
    <section className={`rounded-3xl border border-line bg-white shadow-card ${className}`}>
      {children}
    </section>
  );
}

export function Badge({ children, tone = 'slate' }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-700',
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-800',
    red: 'bg-red-50 text-red-700',
    tide: 'bg-teal-50 text-tide',
  };
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function Spinner({ label = 'Loading' }) {
  return (
    <div className="flex items-center gap-3 text-sm text-slate-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-ink" />
      {label}
    </div>
  );
}

export function Empty({ title, body }) {
  return (
    <div className="rounded-3xl border border-dashed border-line bg-white px-6 py-12 text-center">
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">{body}</p>
    </div>
  );
}

export function Alert({ children, tone = 'red' }) {
  const tones = {
    red: 'bg-red-50 text-red-700',
    green: 'bg-emerald-50 text-emerald-800',
    amber: 'bg-amber-50 text-amber-900',
  };
  return <div className={`rounded-2xl px-4 py-3 text-sm ${tones[tone]}`}>{children}</div>;
}

export function statusTone(status) {
  if (['completed', 'paid', 'approved', 'active'].includes(status)) return 'green';
  if (['cancelled', 'expired', 'failed', 'rejected', 'suspended'].includes(status)) return 'red';
  if (['searching', 'pending', 'processing'].includes(status)) return 'amber';
  return 'tide';
}
