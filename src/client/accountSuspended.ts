/**
 * Tracks whether the homeserver reported this account as suspended
 * (M_USER_SUSPENDED, MSC3823). A suspended account can still read but every
 * write fails, so the UI shows a notice instead of the composer.
 */
type Listener = (suspended: boolean) => void;

let suspended = false;
const listeners = new Set<Listener>();

export const isAccountSuspended = (): boolean => suspended;

export const setAccountSuspended = (value: boolean) => {
  if (suspended === value) return;
  suspended = value;
  listeners.forEach((listener) => listener(value));
};

export const subscribeAccountSuspended = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const SUSPENDED_ERRCODE = 'M_USER_SUSPENDED';

/** Wraps fetch so that any M_USER_SUSPENDED response marks the account as suspended. */
export const suspendedAwareFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  if (response.status === 403 && !suspended) {
    response
      .clone()
      .json()
      .then((data: { errcode?: unknown }) => {
        if (data?.errcode === SUSPENDED_ERRCODE) setAccountSuspended(true);
      })
      .catch(() => undefined);
  }
  return response;
};
