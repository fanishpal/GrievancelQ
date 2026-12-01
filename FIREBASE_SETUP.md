# Firebase setup — exact checklist

## A. Firebase Console
1. Create a Firebase project.
2. Project settings → General → Your apps → Add app → Web.
3. Copy the Firebase web config values.
4. Authentication → Sign-in method → enable Email/Password.
5. Firestore Database → Create database → Production mode.

## B. Configure the project
1. Open the `GrievanceIQ` folder in VS Code.
2. Copy `firebase-config.example.js` and rename the copy to `firebase-config.js`.
3. Paste the web config values into `firebase-config.js`.
4. Keep `firebase-config.js` out of Git if you prefer not to publish your project ID/config; never place a service-account private key in frontend code.

## C. Run locally
Open VS Code terminal in the `GrievanceIQ` folder:

```bash
python -m http.server 5500
```

Visit `http://localhost:5500`.

## D. Assign roles for a demo
1. Register your first account in the app.
2. Firestore → `users` → open the document whose ID equals the Firebase Auth UID.
3. Change `role` to `admin`; keep `active` set to `true`.
4. Register an officer account and set its `role` to `officer`, `department` to the exact department string, and `active` to `true`.
5. New public registrations always receive the `citizen` role.

Do not allow users to edit their own role. Console role assignment is only a controlled demo method; use a trusted backend/Cloud Function and audit logging for production.

## E. Deploy rules and hosting

```bash
npm install -g firebase-tools
firebase login
firebase use --add
firebase deploy --only firestore:rules,hosting
```

Open the Hosting URL shown by the CLI and test it with citizen, officer and admin accounts.
