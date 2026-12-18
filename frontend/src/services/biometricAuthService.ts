import { Platform } from 'react-native';

function getLocalAuthModule(): any {
  if (Platform.OS === 'web') return null;
  try {
    return require('expo-local-authentication');
  } catch {
    return null;
  }
}

export async function isBiometricAvailable(): Promise<boolean> {
  const LocalAuth = getLocalAuthModule();
  if (!LocalAuth) return false;
  try {
    const hasHardware = await LocalAuth.hasHardwareAsync();
    if (!hasHardware) return false;
    const isEnrolled = await LocalAuth.isEnrolledAsync();
    return Boolean(isEnrolled);
  } catch {
    return false;
  }
}

export async function authenticateWithBiometrics(
  promptMessage = 'Unlock NAVIDOOR with Face ID or Fingerprint',
): Promise<{ success: boolean; unavailable?: boolean; error?: string }> {
  const LocalAuth = getLocalAuthModule();
  if (!LocalAuth) {
    return {
      success: false,
      unavailable: true,
      error: 'Biometric authentication is not available on this device.',
    };
  }
  try {
    const available = await isBiometricAvailable();
    if (!available) {
      return {
        success: false,
        unavailable: true,
        error: 'No fingerprint or face unlock is set up on this phone.',
      };
    }

    const result = await LocalAuth.authenticateAsync({
      promptMessage,
      fallbackLabel: 'Use Phone Number',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });

    if (result?.success) {
      return { success: true };
    }
    return {
      success: false,
      error: result?.error === 'user_cancel' ? 'Cancelled.' : 'Biometric verification failed.',
    };
  } catch {
    return {
      success: false,
      error: 'Could not verify fingerprint or face.',
    };
  }
}
