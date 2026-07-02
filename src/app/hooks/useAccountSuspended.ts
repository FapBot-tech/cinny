import { useSyncExternalStore } from 'react';
import { isAccountSuspended, subscribeAccountSuspended } from '../../client/accountSuspended';

export const useAccountSuspended = (): boolean =>
  useSyncExternalStore(subscribeAccountSuspended, isAccountSuspended);
