export type AccountSignInState = {
  signedIn: string | null;
  enteringCode: boolean;
  authError: string | null;
  syncError: string | null;
  syncPending: boolean;
};

export const initialAccountSignInState: AccountSignInState = {
  signedIn: null,
  enteringCode: false,
  authError: null,
  syncError: null,
  syncPending: false,
};

export function accountVerificationSucceeded(
  state: AccountSignInState,
  email: string,
): AccountSignInState {
  return {
    ...state,
    signedIn: email,
    enteringCode: false,
    authError: null,
    syncError: null,
    syncPending: true,
  };
}

export function accountSyncFailed(state: AccountSignInState, error: string): AccountSignInState {
  return { ...state, syncPending: false, syncError: error };
}

export function accountSyncSucceeded(state: AccountSignInState): AccountSignInState {
  return { ...state, syncPending: false, syncError: null };
}

export function accountVerificationFailed(
  state: AccountSignInState,
  error: string,
  existingAccount: string | null,
): AccountSignInState {
  if (existingAccount)
    return {
      ...state,
      signedIn: existingAccount,
      enteringCode: false,
      authError: null,
      syncError: null,
      syncPending: false,
    };
  return { ...state, authError: error, syncError: null, syncPending: false };
}
