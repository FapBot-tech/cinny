import React, { useCallback, useState, useEffect } from 'react';
import {
  Box,
  Checkbox,
  Text,
  Button,
  Overlay,
  OverlayBackdrop,
  OverlayCenter,
  Dialog,
  Header,
  Icon,
  IconButton,
  Icons,
  config,
  Spinner,
  color,
} from 'folds';
import FocusTrap from 'focus-trap-react';
import { postDeactivate, PostDeactivateOK } from 'neurone/lib/api/matrix/client/v3/account';
import { parseMatrixResp } from 'neurone/lib/matrix-request';
import { SequenceCard } from '../../../components/sequence-card';
import { SequenceCardStyle } from '../styles.css';
import { SettingTile } from '../../../components/setting-tile';
import { useClient } from '../../../hooks/useClient';
import { useUIAMatrixError } from '../../../hooks/useUIAFlows';
import { AsyncStatus, useAsyncCallback } from '../../../hooks/useAsyncCallback';
import { ActionUIA, ActionUIAFlowsLoader } from '../../../components/ActionUIA';

function DeactivateAccountForm({ onCancel }: { onCancel: () => void }) {
  const ct = useClient();
  const [erase, setErase] = useState(true);

  const [deactivateState, attemptDeactivate] = useAsyncCallback(
    useCallback(
      async (authDict: object | undefined) => {
        // The first request goes without auth; a 401 response carries the UIA flows.
        const resp = await ct.requestAuthJSON(postDeactivate({ body: { auth: authDict, erase } }));
        return parseMatrixResp<PostDeactivateOK>(resp);
      },
      [ct, erase]
    )
  );

  const [respError, deactivateResult] =
    deactivateState.status === AsyncStatus.Success ? deactivateState.data : [];
  const [ongoingAuthData, matrixError] = useUIAMatrixError(respError);

  useEffect(() => {
    if (deactivateResult) {
      // The access token is gone now; if logout fails, the next sync
      // reports M_UNKNOWN_TOKEN and the client clears its data itself.
      ct.logout().catch(() => window.location.reload());
    }
  }, [deactivateResult, ct]);

  if (ongoingAuthData) {
    return (
      <ActionUIAFlowsLoader
        authData={ongoingAuthData}
        onCancel={onCancel}
        unsupported={() => (
          <Overlay open backdrop={<OverlayBackdrop />}>
            <OverlayCenter>
              <FocusTrap>
                <Dialog>
                  <Box style={{ padding: config.space.S400 }} direction="Column" gap="400">
                    <Text>
                      This server requires authentication methods that are not supported by this
                      client.
                    </Text>
                    <Button variant="Primary" onClick={onCancel}>
                      <Text size="B400" as="span">
                        Close
                      </Text>
                    </Button>
                  </Box>
                </Dialog>
              </FocusTrap>
            </OverlayCenter>
          </Overlay>
        )}
      >
        {(ongoingFlow) => (
          <ActionUIA
            authData={ongoingAuthData}
            ongoingFlow={ongoingFlow}
            action={(authDict) => {
              attemptDeactivate(authDict);
            }}
            onCancel={onCancel}
          />
        )}
      </ActionUIAFlowsLoader>
    );
  }

  const isLoading = deactivateState.status === AsyncStatus.Loading || !!deactivateResult;
  let errorMessage: string | undefined;
  if (deactivateState.status === AsyncStatus.Error) {
    const { error } = deactivateState;
    errorMessage = error instanceof Error ? error.message : 'Unknown error';
  } else if (matrixError) {
    errorMessage = matrixError.data.error ?? 'Unknown error';
  }

  return (
    <Overlay open backdrop={<OverlayBackdrop />}>
      <OverlayCenter>
        <FocusTrap>
          <Dialog>
            <Header
              style={{
                padding: `0 ${config.space.S200} 0 ${config.space.S400}`,
              }}
              variant="Surface"
              size="500"
            >
              <Box grow="Yes">
                <Text size="H4">Deactivate Account</Text>
              </Box>
              <IconButton size="300" onClick={onCancel} radii="300">
                <Icon src={Icons.Cross} />
              </IconButton>
            </Header>
            <Box
              style={{ padding: `0 ${config.space.S400} ${config.space.S400}` }}
              direction="Column"
              gap="400"
            >
              <Box direction="Column" gap="400">
                <Text size="T200">
                  Are you sure you want to deactivate your account? This action is permanent and
                  cannot be undone.
                </Text>

                <Box direction="Column" gap="100">
                  <Box alignItems="Center" gap="200">
                    <Checkbox id="eraseData" checked={erase} onClick={() => setErase(!erase)} />
                    <Text as="label" htmlFor="eraseData" size="T300">
                      Erase all my data from the server
                    </Text>
                  </Box>
                </Box>

                {errorMessage && (
                  <Box alignItems="Center" gap="100" style={{ color: color.Critical.Main }}>
                    <Icon size="50" src={Icons.Warning} filled />
                    <Text size="T200">
                      <b>Failed to deactivate account: {errorMessage}</b>
                    </Text>
                  </Box>
                )}
              </Box>

              <Box gap="200" justifyContent="End">
                <Button variant="Secondary" onClick={onCancel}>
                  <Text size="B400">Cancel</Text>
                </Button>
                <Button
                  variant="Critical"
                  onClick={() => attemptDeactivate(undefined)}
                  disabled={isLoading}
                >
                  {isLoading && <Spinner variant="Primary" size="300" />}
                  <Text as="span" size="B400">
                    Deactivate Account
                  </Text>
                </Button>
              </Box>
            </Box>
          </Dialog>
        </FocusTrap>
      </OverlayCenter>
    </Overlay>
  );
}

export function DeactivateAccount() {
  const [showDialog, setShowDialog] = useState(false);

  const handleOpenDialog = () => setShowDialog(true);
  const handleCloseDialog = () => setShowDialog(false);

  return (
    <>
      <Box direction="Column" gap="100">
        <Text size="L400">Danger Zone</Text>
        <SequenceCard
          className={SequenceCardStyle}
          variant="SurfaceVariant"
          direction="Column"
          gap="400"
          style={{ borderColor: color.Critical.Main }}
        >
          <SettingTile
            title="Deactivate Account"
            description="This will permanently deactivate your account and you will no longer be able to log in."
            after={
              <Button
                size="400"
                variant="Critical"
                fill="Soft"
                outlined
                radii="300"
                onClick={handleOpenDialog}
              >
                <Text size="B400">Deactivate</Text>
              </Button>
            }
          />
        </SequenceCard>
      </Box>

      {showDialog && <DeactivateAccountForm onCancel={handleCloseDialog} />}
    </>
  );
}
