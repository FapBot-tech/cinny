import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { MatrixEndpoint } from 'neurone/lib/api/MatrixEndpoint';
import { parseMatrixResp, printMatrixError } from 'neurone/lib/matrix-request';
import { useClient } from './useClient';
import { useSpecVersions } from './useSpecVersions';

/**
 * MSC4133 extended profile fields used by this client. Other users read them
 * from the regular profile response (see useUserProfile).
 */
export enum ExtendedProfileField {
  Gender = 'in.cinny.gender',
  AboutMe = 'in.cinny.about_me',
}

/** Older builds wrote gender under this key; still read it as a fallback. */
export const LEGACY_GENDER_FIELD = 'im.cinny.gender';

const UNSTABLE_PREFIX = '/_matrix/client/unstable/uk.tcpip.msc4133';
const STABLE_PREFIX = '/_matrix/client/v3';

/** Same choice matrix-js-sdk made: v3 when the server supports stable MSC4133. */
export const useExtendedProfileApiPrefix = (): string => {
  const { versions, unstable_features: unstableFeatures } = useSpecVersions();
  if (versions.includes('v1.16') || unstableFeatures?.['uk.tcpip.msc4133.stable']) {
    return STABLE_PREFIX;
  }
  return UNSTABLE_PREFIX;
};

const fieldPath = (prefix: string, userId: string, field: string) =>
  `${prefix}/profile/${encodeURIComponent(userId)}/${encodeURIComponent(field)}`;

export const putExtendedProfileField: MatrixEndpoint<{
  pathParams: { prefix: string; userId: string; field: string };
  body: Record<string, unknown>;
}> = ({ pathParams, body }) => ({
  method: 'PUT',
  path: fieldPath(pathParams.prefix, pathParams.userId, pathParams.field),
  requireAuthentication: true,
  rateLimited: true,
  body: JSON.stringify(body),
});

export const deleteExtendedProfileField: MatrixEndpoint<{
  pathParams: { prefix: string; userId: string; field: string };
}> = ({ pathParams }) => ({
  method: 'DELETE',
  path: fieldPath(pathParams.prefix, pathParams.userId, pathParams.field),
  requireAuthentication: true,
  rateLimited: true,
});

/**
 * Returns a function that sets (or, with `undefined`, removes) one of the
 * logged-in user's extended profile fields and refreshes the cached profile.
 */
export const useSetExtendedProfileField = () => {
  const ct = useClient();
  const prefix = useExtendedProfileApiPrefix();
  const queryClient = useQueryClient();

  return useCallback(
    async (field: ExtendedProfileField, value: string | undefined) => {
      const { userId } = ct.session;
      const resp = await ct.requestAuthJSON(
        value === undefined
          ? deleteExtendedProfileField({ pathParams: { prefix, userId, field } })
          : putExtendedProfileField({
              pathParams: { prefix, userId, field },
              body: { [field]: value },
            })
      );
      const [err] = await parseMatrixResp(resp);
      // Deleting a field that was never set is not an error worth reporting.
      if (err && !(value === undefined && err.status === 404)) {
        throw new Error(printMatrixError(err));
      }
      await queryClient.invalidateQueries({ queryKey: ['profile', userId] });
    },
    [ct, prefix, queryClient]
  );
};
