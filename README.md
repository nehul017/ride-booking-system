# RideFlow

A ride-hailing platform with rider, driver, and admin web apps, a Node.js API, MongoDB, and Socket.IO.

Fares, driver assignment, and payment state are decided on the server. The browser can request a trip. It cannot set the price or assign itself a driver.

## Stack

- React 18, Vite, React Router, Tailwind, Zustand, React Hook Form, Zod, Recharts, Socket.IO client
- Express, Mongoose, JWT access tokens with rotating refresh cookies, Helmet, rate limits, Zod
- Socket.IO rooms limited to the signed-in user, a ride the user is part of, or admins
- Stripe PaymentIntents when a secret key is configured; a clearly marked development recorder otherwise
- Google Places and Directions when `GOOGLE_MAPS_API_KEY` is set; a local US place list and distance estimate otherwise

## Run locally

MongoDB must be listening on `127.0.0.1:27017`, or start one with Docker:

```bash
docker compose up -d
```

```bash
cp .env.example .env
npm install --prefix server
npm install --prefix client
npm run seed --prefix server
npm run dev --prefix server
npm run dev --prefix client
```

Open http://localhost:5173. API docs are at http://localhost:4000/api/docs.

The seed creates an approved driver for each category, online near Midtown Manhattan.

| Portal         | Email                         | Password          |
| -------------- | ----------------------------- | ----------------- |
| Admin          | admin@rideflow.local          | ChangeMeAdmin123! |
| Rider          | rider@rideflow.local          | Rider123!         |
| Economy driver | economy.driver@rideflow.local | Driver123!        |
| Comfort driver | comfort.driver@rideflow.local | Driver123!        |
| Premium driver | premium.driver@rideflow.local | Driver123!        |
| SUV driver     | suv.driver@rideflow.local     | Driver123!        |

Promo code: `WELCOME10`.

Book a Manhattan pickup such as Times Square to Central Park so the seeded drivers fall inside the match radius. A driver on another machine can press **Use Midtown demo location** before going online.

## Tests

```bash
npm test --prefix server
```

Covers the fare formula, ride status transitions, and two drivers accepting one ride at the same time.

## Integrations that are wired but inactive without credentials

| Integration     | Without credentials                                                                                            | With credentials                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Google Maps     | Local place search and an estimated driving distance                                                           | Places autocomplete and Directions                                 |
| Stripe          | `PAYMENT_PROVIDER=dev` records a paid receipt. No card is charged or stored.                                   | PaymentIntents and signed webhooks                                 |
| Resend / Twilio | Verification and reset tokens are returned only when `EXPOSE_DEV_TOKENS=true` and `NODE_ENV` is not production | Email or SMS is sent and the token is not included in the response |
| Stripe Connect  | Payouts are an admin ledger                                                                                    | Not executed in this build                                         |

Do not treat the development payment button as a live charge.

## Ride flow

1. The rider picks two places. `POST /api/fares/estimate` prices every category.
2. `POST /api/rides` recalculates the fare and ignores any price sent by the client.
3. Dispatch finds approved, online drivers in that vehicle category inside the configured radius, with no active ride, sorted by distance.
4. The nearest batch gets a Socket.IO offer that expires. Rejection or timeout offers the next drivers. The radius grows until the retry limit.
5. Accept uses `findOneAndUpdate` on a ride that is still `searching` and unassigned, then a second atomic update that only one free driver profile can win.
6. The rider sees the driver, vehicle, and a 4-digit PIN. The driver does not receive the PIN.
7. The driver marks arrival, submits the PIN, then completes the trip.
8. The final fare uses actual tracked distance when the GPS trail is long enough, otherwise the booked route, and creates a payment.

Phone numbers are not shown on a trip. Contact is an in-app message, and a call button only sends a private notification.

## Project layout

```
client/src          React portals
server/src          API, models, dispatch, fares, sockets
docs/openapi.yaml   API reference
docs/DEPLOYMENT.md  Production notes
```

Fare numbers shipped in the seed are demonstration values, not current US market rates.
