# Workshop selection on native

The directory, profile and tracking screens consume the shared MapProvider. The native directory adapter uses react-native-maps in Expo Go, on iOS, and in an Android build with the Google Maps configuration enabled. The existing MapLibre provider remains the web map and the fallback for unconfigured Android builds. Existing tracking embeds continue to use their existing adapter.

- Start the app with `npm start`, open it on a device with a matching Expo Go SDK, and navigate to workshop selection. Use a saved vehicle to enter the real request flow. To review the seeded data, open the customer care review route instead.
- For an Android development or release build, set `GOOGLE_MAPS_ANDROID_API_KEY` in the build environment to enable the native adapter. The app config reads it at build time.
- The native adapter accepts OSM-derived raster XYZ endpoints via `EXPO_PUBLIC_MOTEXA_OSM_DAY_TILES` and `EXPO_PUBLIC_MOTEXA_OSM_NIGHT_TILES`. Use endpoints whose terms cover native SDK use and retain all attribution required by the provider. Supply both themes for consistent OSM rendering. In their absence the native adapter uses its Google or Apple basemap. Raster label language and colors are set by the tile service.
- Android API levels below 31 use an opaque MOTEXA surface. On newer Android, map blur depends on the native map renderer and requires on-device review.

