import { useEffect } from 'react';
import { putStatus } from 'neurone/lib/api/matrix/client/v3/presence';
import { useClient } from '../hooks/useClient';
import { useSetting } from '../state/hooks/settings';
import { setSyncPresence } from '../../client/sync';

/** Applies the "Status updates" setting to the sync loop and to the server. */
export function PresenceSync() {
  const ct = useClient();
  const [sendPresence] = useSetting('sendPresence');

  useEffect(() => {
    const presence = sendPresence ? 'online' : 'offline';
    setSyncPresence(presence);
    ct.requestAuthJSON(
      putStatus({ pathParams: { userId: ct.session.userId }, body: { presence } })
    ).catch(() => undefined);
  }, [ct, sendPresence]);

  return null;
}
