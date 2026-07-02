import React, { ReactNode } from 'react';
import { Box, Dialog, Text, config } from 'folds';
import { MatrixError } from 'neurone/lib/matrix-request';
import { useClient } from '../hooks/useClient';
import { useObservableValue } from '../hooks/useObservableValue';
import { ErrorCode } from '../cs-errorcode';
import { SplashScreen } from './splash-screen';

export const isDeactivatedError = (error: unknown): error is MatrixError =>
  !!error &&
  !(error instanceof Error) &&
  ((error as MatrixError).data?.errcode === ErrorCode.M_USER_DEACTIVATED ||
    (error as MatrixError).status === 401);

export const isSuspendedError = (error: unknown): error is MatrixError =>
  !!error &&
  !(error instanceof Error) &&
  (error as MatrixError).data?.errcode === ErrorCode.M_USER_SUSPENDED;

export function UserDeactivatedDialog() {
  return (
    <Dialog variant="Surface">
      <Box style={{ padding: config.space.S400 }} direction="Column" gap="400">
        <Box direction="Column" gap="200">
          <Text size="H4">Account Deactivated</Text>
          <Text priority="400">
            Your account has been deactivated. <br />
          </Text>
          <Text priority="400">
            Should&apos;ve read the guidelines:{' '}
            <a href="https://moderation.faprealm.com/rules">
              https://moderation.faprealm.com/rules
            </a>
          </Text>
        </Box>
      </Box>
    </Dialog>
  );
}

/**
 * Shows the deactivated dialog instead of the client once sync reports
 * that the account was deactivated (or its access is revoked).
 */
export function UserDeactivatedGuard({ children }: { children: ReactNode }) {
  const ct = useClient();
  const syncValue = useObservableValue(ct.sync.observable);
  const [syncError] = syncValue ?? [];

  if (isDeactivatedError(syncError)) {
    return (
      <SplashScreen>
        <Box direction="Column" grow="Yes" alignItems="Center" justifyContent="Center" gap="400">
          <UserDeactivatedDialog />
        </Box>
      </SplashScreen>
    );
  }

  return children;
}
