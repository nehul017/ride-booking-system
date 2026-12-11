const TRANSITIONS = {
  searching: ['accepted', 'cancelled', 'expired'],
  accepted: ['arrived', 'cancelled'],
  arrived: ['in_progress', 'cancelled'],
  in_progress: ['completed'],
  completed: [],
  cancelled: [],
  expired: [],
};

export function assertTransition(from, to) {
  if (!TRANSITIONS[from]?.includes(to)) {
    const error = new Error(`Cannot move a ride from ${from} to ${to}`);
    error.statusCode = 409;
    throw error;
  }
}

export function riderCanCancel(status) {
  return ['searching', 'accepted', 'arrived'].includes(status);
}

export function driverCanCancel(status) {
  return ['accepted', 'arrived'].includes(status);
}
