# MealMate

A personal, offline-first dinner planner built with React Native, Expo and SQLite.

## Included in this starter
- Dinner-only home screen with available-time filters
- Suggestions based on each dish's average cooking time
- Last-cooked date shown; dishes are never blocked
- Start/finish cooking timer (active session survives app restarts)
- Manual cooking-time logging
- Weekly dinner history and recent cooking log
- Dish list with add/delete and estimated-time adjustment
- Average, fastest, latest and total cooking records
- Local SQLite storage; no account, server or internet required

## Run on Windows

1. Install Node.js LTS from https://nodejs.org/.
2. Extract this folder and open it in VS Code.
3. In the project terminal run:

   ```bash
   npm install
   npx expo start
   ```

4. Install **Expo Go** on your Android phone from Google Play.
5. Make sure laptop and phone are on the same Wi-Fi, then scan the QR code shown by Expo.

If the QR connection does not work, run `npx expo start --tunnel` (requires internet).

## Build an installable Android APK later

For a standalone APK, configure Expo Application Services (EAS):

```bash
npm install -g eas-cli
eas login
eas build:configure
eas build --platform android --profile preview
```

Add this `eas.json` before building:

```json
{
  "build": {
    "preview": {
      "distribution": "internal",
      "android": { "buildType": "apk" }
    },
    "production": {}
  }
}
```

## Notes
- Starter dish times are initial estimates based on the menu you shared. Update them in the app as you cook.
- The app records elapsed time between Start cooking and Finish & save time. If you leave a session running, the elapsed time continues.
- Manually logged sessions let you record a meal you cooked without using the timer.
- All records are stored in the app's local SQLite database. Uninstalling the app can remove local data, so a backup/export feature is a sensible next addition.
