# MacroMuscles

A fitness app built with React Native (Expo) and a Node.js + MongoDB backend: workouts, challenges, diet plans, calorie tracking, body measurements, achievements and a social feed.

## Project structure

```
macroMuscles/
├── App.js                 # Root navigator
├── app.json               # Expo config (name, bundle id, permissions)
├── src/
│   ├── api/               # Backend calls (config.js holds the server URL and support email)
│   ├── components/        # Shared UI (report/block sheet, health disclaimer, …)
│   ├── navigation/        # Tab navigator
│   ├── screen/            # Screens (login, workouts, challenges, diets, social, …)
│   ├── theme/             # Light/dark theme
│   └── utils/             # Photo picking/resizing
└── backend/
    ├── server.js          # Express API
    ├── models/            # Mongoose models
    └── lib/               # Email, privacy/terms pages, admin moderation page
```

## Running the app

```bash
npm install
npx expo start
```

The app talks to the backend URL in `src/api/config.js`. To use a local backend, change `SERVER_URL` to your computer's LAN address (e.g. `http://192.168.1.20:3000`).

## Running the backend

```bash
cd backend
cp .env.example .env      # then fill in MONGODB_URI and JWT_SECRET at minimum
npm install
npm run dev
```

See [backend/README.md](backend/README.md) for environment variables, deployment and moderation.

## Before submitting to the App Store

- Set `SUPPORT_EMAIL` in `src/api/config.js` and in the backend environment.
- Deploy the backend on a paid (always-on) plan and set all environment variables.
- Check that `https://<your-server>/privacy` and `/terms` load, and enter the privacy URL in App Store Connect.
- Create a demo account for App Review and put its login in the review notes.
- Build and submit with EAS: `eas build -p ios` then `eas submit -p ios`.
