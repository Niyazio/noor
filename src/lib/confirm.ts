import { Alert, Platform } from 'react-native';

/** Asks before a destructive action. React Native Web has no Alert, so browsers use their own dialog. */
export function confirmAction(o: { title: string; message: string; confirm: string; cancel: string }): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${o.title}\n\n${o.message}`));
  return new Promise((resolve) =>
    Alert.alert(o.title, o.message, [
      { text: o.cancel, style: 'cancel', onPress: () => resolve(false) },
      { text: o.confirm, style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }),
  );
}
