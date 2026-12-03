import type { NetInfoState } from '@react-native-community/netinfo';

export function canReachInternet(
  state: Pick<NetInfoState, 'isConnected' | 'isInternetReachable'> | null,
) {
  return state?.isConnected === true && state.isInternetReachable !== false;
}
