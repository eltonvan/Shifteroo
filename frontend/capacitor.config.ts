import type { CapacitorConfig } from '@capacitor/cli'

// The staff's phone app: the web app's screens, packaged for Android.
const config: CapacitorConfig = {
  // Permanent once the app is in a store.
  appId: 'de.gastrostart.shifteroo',
  appName: 'Shifteroo',
  webDir: 'dist-app',
}

export default config
