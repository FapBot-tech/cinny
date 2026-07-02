import { useEffect, useState } from 'react';
import { parseMatrixResp } from 'neurone/lib/matrix-request';
import { getWhoami } from 'neurone/lib/api/matrix/client/v3/account';
import { useClient } from './useClient';
import { ClientContext } from '../../client/context';

const checkIsAdmin = async (ct: ClientContext): Promise<boolean> => {
  const { userId } = ct.session;

  // Synapse admin detection: /_synapse/admin/v1/users/$userId/admin
  try {
    const resp = await ct.requestAuthJSON({
      method: 'GET',
      path: `/_synapse/admin/v1/users/${encodeURIComponent(userId)}/admin`,
      requireAuthentication: true,
    });
    const [err, result] = await parseMatrixResp<{ admin?: boolean }>(resp);
    if (!err) return !!result.admin;
  } catch {
    // fall through to whoami
  }

  // Fallback: some servers report is_admin on whoami.
  try {
    const resp = await ct.requestAuthJSON(getWhoami({}));
    const [err, result] = await parseMatrixResp<{ is_admin?: boolean }>(resp);
    if (!err) return !!result.is_admin;
  } catch {
    // ignore
  }

  return false;
};

// The answer does not change during a session, so ask the server once per client.
const adminCache = new WeakMap<ClientContext, Promise<boolean>>();

export function useIsAdmin() {
  const ct = useClient();
  const [isAdmin, setIsAdmin] = useState<boolean>(false);

  useEffect(() => {
    let mounted = true;

    let check = adminCache.get(ct);
    if (!check) {
      check = checkIsAdmin(ct);
      adminCache.set(ct, check);
    }
    check.then((admin) => {
      if (mounted) setIsAdmin(admin);
    });

    return () => {
      mounted = false;
    };
  }, [ct]);

  return isAdmin;
}
