import { router, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { Alert, BackHandler, Platform } from 'react-native';

/**
 * Asks before typed text is thrown away, whichever way the doctor leaves: the
 * header buttons (call the returned function), Android's back, or the iPhone
 * swipe, which is switched off while there is something to lose.
 */
export function useLeaveGuard(dirty: boolean): () => void {
  const navigation = useNavigation();
  const leave = useCallback(() => {
    // Alert does nothing in a browser, which is only used during development.
    if (!dirty || Platform.OS === 'web') return router.back();
    Alert.alert('Discard what you typed?', 'It has not been saved.', [
      { text: 'Keep writing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => router.back() },
    ]);
  }, [dirty]);

  useEffect(() => navigation.setOptions({ gestureEnabled: !dirty }), [navigation, dirty]);
  useFocusEffect(
    useCallback(() => {
      if (!dirty) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        leave();
        return true;
      });
      return () => sub.remove();
    }, [dirty, leave]),
  );
  return leave;
}
