# BrushLog

Generator carbon brush inspection log: 2 sets of 14 brushes per area.

- **Technician**: inspection form only.
- **Superintendent**: dashboard, analytics, history, CSV export, areas and length limits.
- **Engineer**: everything a superintendent can do, plus user roles and the audit log.

## Run locally

`npm install`, then `npm run dev`. Without Firebase keys it runs in demo mode with sample data. `npm test` runs the unit tests.

## Connect Firebase

1. Create a project at https://console.firebase.google.com and add a **Web app**.
2. **Authentication > Sign-in method**: enable Email/Password.
3. **Firestore Database**: create a database in production mode, then paste `firestore.rules` into its **Rules** tab and publish.
4. Copy `.env.example` to `.env.local` and fill in the web app's values.
5. Run the app and create your own account. In Firestore, open `users/<your id>` and change `role` from `pending` to `engineer`. Do this once; after that, add people from **User roles**. They get an email to set their password.

## Deploy to Vercel

Import the GitHub repo in Vercel (it detects Vite), add the four `VITE_FIREBASE_*` variables, and deploy. Then add the Vercel domain under **Authentication > Settings > Authorized domains** in Firebase.
