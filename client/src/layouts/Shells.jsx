import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../store/authStore';

function Item({ to, children }) {
  return (
    <NavLink
      to={to}
      end={to.split('/').length <= 2}
      className={({ isActive }) =>
        `rounded-full px-3 py-2 text-sm font-semibold ${isActive ? 'bg-ink text-white' : 'text-slate-600 hover:bg-white'}`
      }
    >
      {children}
    </NavLink>
  );
}

export function TopShell({ links }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line bg-mist/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <button
            className="text-lg font-extrabold tracking-tight"
            onClick={() => navigate(links[0].to)}
          >
            RideFlow
          </button>
          <nav className="hidden items-center gap-1 md:flex">
            {links.map((link) => (
              <Item key={link.to} to={link.to}>
                {link.label}
              </Item>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-slate-500 sm:block">{user?.firstName}</span>
            <button
              className="text-sm font-semibold"
              onClick={async () => {
                await logout();
                navigate('/');
              }}
            >
              Log out
            </button>
          </div>
        </div>
        <nav className="flex gap-2 overflow-auto px-4 pb-3 md:hidden">
          {links.map((link) => (
            <Item key={link.to} to={link.to}>
              {link.label}
            </Item>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}

export function AdminShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const links = [
    ['/admin', 'Overview'],
    ['/admin/riders', 'Riders'],
    ['/admin/drivers', 'Drivers'],
    ['/admin/vehicles', 'Vehicles'],
    ['/admin/rides', 'Rides'],
    ['/admin/live', 'Live map'],
    ['/admin/fares', 'Fares'],
    ['/admin/coupons', 'Coupons'],
    ['/admin/payments', 'Payments'],
    ['/admin/payouts', 'Payouts'],
    ['/admin/support', 'Support'],
    ['/admin/reviews', 'Reviews'],
    ['/admin/reports', 'Reports'],
    ['/admin/settings', 'Settings'],
  ];
  return (
    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
      <aside className="border-b border-line bg-white md:min-h-screen md:border-b-0 md:border-r">
        <div className="px-5 py-5 text-lg font-extrabold">RideFlow Admin</div>
        <nav className="flex gap-2 overflow-auto px-3 pb-4 md:block md:space-y-1 md:px-3">
          {links.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/admin'}
              className={({ isActive }) =>
                `block whitespace-nowrap rounded-2xl px-3 py-2 text-sm font-semibold ${isActive ? 'bg-ink text-white' : 'text-slate-600 hover:bg-mist'}`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div>
        <header className="flex items-center justify-between border-b border-line bg-white px-5 py-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-400">Signed in</p>
            <p className="font-semibold">
              {user?.firstName} {user?.lastName}
            </p>
          </div>
          <button
            className="text-sm font-semibold"
            onClick={async () => {
              await logout();
              navigate('/');
            }}
          >
            Log out
          </button>
        </header>
        <main className="px-4 py-6 md:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export const riderLinks = [
  { to: '/rider', label: 'Home' },
  { to: '/rider/book', label: 'Book' },
  { to: '/rider/history', label: 'Trips' },
  { to: '/rider/payments', label: 'Payments' },
  { to: '/rider/support', label: 'Support' },
  { to: '/rider/profile', label: 'Profile' },
];

export const driverLinks = [
  { to: '/driver', label: 'Dashboard' },
  { to: '/driver/documents', label: 'Documents' },
  { to: '/driver/earnings', label: 'Earnings' },
  { to: '/driver/history', label: 'Trips' },
  { to: '/driver/support', label: 'Support' },
  { to: '/driver/profile', label: 'Profile' },
];
