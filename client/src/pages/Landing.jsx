import { Link } from 'react-router-dom';
import { Button } from '../components/ui';

const steps = [
  [
    'Set the route',
    'Pick a pickup and destination. The fare is calculated on the server from distance, time, fees, surge, and tax.',
  ],
  [
    'Match a nearby driver',
    'Eligible online drivers in the chosen category receive the request. The first valid acceptance wins.',
  ],
  [
    'Ride with a live pin',
    'Track the car, start the trip with a one-time PIN, then pay and rate when you arrive.',
  ],
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-mist">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <span className="text-xl font-extrabold tracking-tight">RideFlow</span>
        <div className="flex gap-2">
          <Link to="/login">
            <Button variant="ghost">Rider log in</Button>
          </Link>
          <Link to="/driver/login">
            <Button>Drive</Button>
          </Link>
        </div>
      </header>
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-tide">
            US ride-hailing platform
          </p>
          <h1 className="mt-3 text-5xl font-extrabold leading-[1.05] tracking-tight md:text-6xl">
            A cleaner way to book, drive, and run the fleet.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-slate-600">
            Rider, driver, and admin portals on one real-time platform. Fares, matching, and
            payments are decided by the API, not the browser.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/register">
              <Button className="px-6 py-3">Create rider account</Button>
            </Link>
            <Link to="/driver/register">
              <Button variant="ghost" className="px-6 py-3">
                Apply to drive
              </Button>
            </Link>
          </div>
          <p className="mt-6 text-sm text-slate-500">
            Demonstration pricing, not live US market rates. Google Maps and Stripe activate when
            their keys are configured.
          </p>
        </div>
        <div className="rounded-[32px] bg-ink p-6 text-white shadow-card">
          <div className="rounded-3xl bg-white/10 p-5">
            <p className="text-sm text-white/70">Economy · Midtown</p>
            <p className="mt-2 text-3xl font-extrabold">Times Square</p>
            <p className="text-white/70">to Central Park</p>
            <div className="mt-6 grid grid-cols-3 gap-3 text-sm">
              <div>
                <p className="text-white/50">Distance</p>
                <p className="font-semibold">2.4 mi</p>
              </div>
              <div>
                <p className="text-white/50">Time</p>
                <p className="font-semibold">11 min</p>
              </div>
              <div>
                <p className="text-white/50">Estimate</p>
                <p className="font-semibold">$9–$14</p>
              </div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
            {['Economy', 'Comfort', 'Premium'].map((name) => (
              <div key={name} className="rounded-2xl bg-white px-3 py-4 text-ink">
                <p className="font-bold">{name}</p>
                <p className="text-xs text-slate-500">4 seats</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-5 pb-16 md:grid-cols-3">
        {steps.map(([title, body]) => (
          <article key={title} className="rounded-3xl border border-line bg-white p-6">
            <h2 className="text-xl font-bold">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{body}</p>
          </article>
        ))}
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-5 pb-20 md:grid-cols-3">
        {[
          ['/login', 'Riders', 'Book, track, pay, and review.'],
          ['/driver/login', 'Drivers', 'Go online, accept trips, and see earnings.'],
          ['/admin/login', 'Admins', 'Approve drivers, tune fares, and watch live trips.'],
        ].map(([to, title, body]) => (
          <Link key={to} to={to} className="rounded-3xl bg-white p-6 shadow-card">
            <h3 className="text-lg font-bold">{title}</h3>
            <p className="mt-2 text-sm text-slate-500">{body}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
