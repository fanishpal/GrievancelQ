# GrievanceIQ — Firebase Competition Build

**Problem statement:** Grievance Root-Cause Intelligence and Repeat-Complaint Prevention.

GrievanceIQ is a role-aware grievance workflow designed around a measurable loop:

1. A citizen submits a grievance.
2. The complaint is stored in Cloud Firestore and made visible only to the citizen, the assigned department's officers, and administrators.
3. The browser groups similar unresolved reports and explains the text/location/department signals behind each group.
4. An authorised officer or administrator records a preventive action plan, owner, target date, hypothesis and evidence checklist.
5. The team records recurrence after the intervention. The plan is marked effective only when the observed after-count is lower than its recorded baseline.

> **AI transparency:** The included pattern detector is an explainable keyword-normalisation + Jaccard text-overlap heuristic. It is not a trained semantic model, calibrated confidence score, or causal proof. Root-cause suggestions are investigation hypotheses and must be validated by a human using operational evidence. The UI deliberately labels the scores as heuristic signals.

## 1. Technology

- HTML5, CSS3, vanilla JavaScript ES modules
- Firebase Authentication (Email/Password)
- Cloud Firestore (live snapshots and role-aware data)
- Firebase Hosting
- Firestore Security Rules

No Firebase Admin SDK secret or server credential belongs in browser code.

## 2. Project structure

```text
GrievanceIQ/
├── index.html                    # Login, dashboard, complaints, intelligence, plans
├── styles.css                    # Responsive UI and workflow styles
├── app.js                        # UI state, live rendering, user interactions
├── auth-ui.js                    # Registration, login, logout, session/profile gate
├── firebase.js                   # Firebase app/Auth/Firestore initialisation
├── firebase-config.example.js    # Safe config template
├── firebase-config.js            # YOUR local Firebase config (create this; ignored by Git)
├── firestore-service.js          # Firestore CRUD + real-time listeners
├── intelligence.js               # Explainable repeat-pattern detection
├── firestore.rules               # Role/department security rules
├── firebase.json                 # Firebase Hosting and Firestore config
├── FIREBASE_SETUP.md             # Console setup guide
└── README.md
```

## 3. Firebase project setup

1. Create a project in [Firebase Console](https://console.firebase.google.com/).
2. Open **Project settings → General → Your apps → Add app → Web**.
3. Register the app and copy the Firebase web configuration.
4. Open **Authentication → Sign-in method** and enable **Email/Password**.
5. Open **Firestore Database → Create database**. Use production mode.
6. In this project folder, copy `firebase-config.example.js` to `firebase-config.js`.
7. Paste the values from the Firebase web app config into `firebase-config.js`.
8. Do not paste a service-account JSON, private key, or Admin SDK credentials into this project.

The web config is intended to be used by browser applications. Security is enforced by Authentication and Firestore Rules, not by hiding the web config. Apply Firebase API-key restrictions appropriate to your deployment.

## 4. Run locally

Use Python 3 or VS Code Live Server. Do not open `index.html` directly as a `file://` URL.

```bash
cd GrievanceIQ
python -m http.server 5500
```

Open `http://localhost:5500`.

## 5. Create the first admin and department officers

New registrations are always assigned `citizen` in the client and Firestore rules enforce that role. Users cannot promote themselves through the app.

For a controlled competition demo:

1. Register the first account through the app.
2. In Firebase Console → Firestore → `users`, open the document whose ID is that user's Firebase Auth UID.
3. Change `role` from `citizen` to `admin`; keep `active: true`.
4. Register another account for an officer.
5. Change that user's `role` to `officer`, set `department` to an exact department string (for example `IT Infrastructure`), and keep `active: true`.
6. Sign out and sign in again for each account so the UI refreshes its profile.

**Production note:** Console role changes are acceptable only for a tightly controlled demo. A production system should use an authenticated trusted admin backend or Cloud Function, enforce custom claims or equivalent server-side authorization, and audit every role change. Never give ordinary users Firestore Console access.

## 6. Roles and access

| Capability | Citizen | Department officer | Admin |
|---|---:|---:|---:|
| Register / sign in | Yes | Yes (role assigned by admin) | Yes (role assigned by admin) |
| Submit a complaint | Yes | Yes | Yes |
| Read own complaints | Yes | Yes | Yes |
| Read department complaints | No | Yes | Yes |
| Read all complaints | No | No | Yes |
| Update complaint status | No | Own department | Yes |
| View action plans | No | Own department | Yes |
| Create/update action plans | No | Own department | Yes |
| Delete complaints/action plans | No | No | Yes |

The rules are in `firestore.rules`. Deploy them before using real data.

## 7. Firestore data model

### `users/{uid}`

`displayName`, `email`, `role`, `department`, `createdAt`, `active`.

### `complaints/{complaintId}`

`title`, `description`, `category`, `priority`, `department`, `location`, `status`, `createdBy`, `createdByEmail`, `assignedTo`, `rootCauseStatus`, `createdAt`, `updatedAt`, `resolutionNote`, `recurrenceClusterId`.

### `actionPlans/{planId}`

`title`, `department`, `owner`, `dueDate`, `status`, `progress`, `clusterId`, `clusterKeywords`, `linkedComplaintIds`, `hypothesis`, `evidenceToCheck`, `recurrenceBefore`, `recurrenceAfter`, `effectivenessVerified`, `verificationNote`, `createdBy`, `createdAt`, `updatedAt`.

## 8. Main workflows

### Complaint management

- Submit a complaint with category, department, location, priority and description.
- View a live complaint list scoped by role.
- Search and filter by status and priority.
- Officers/admins can change status to Open, In review or Resolved.

### Repeat-complaint intelligence

- Only unresolved complaints are included in the current pattern detector.
- Similarity uses token overlap after basic normalisation and a small synonym map.
- A cluster shows related reports, common keywords, departments, locations and an explainable investigation direction.
- Pattern signal is a heuristic ranking aid, not a probability.

### Preventive action and recurrence verification

- Officers can create plans for their own department; admins can create plans across departments.
- Each plan records the hypothesis, evidence checklist, owner, due date and baseline recurrence count.
- Progress and status are editable.
- After an intervention, record the observed recurrence count and verification note.
- `effectivenessVerified` becomes true only if `recurrenceAfter < recurrenceBefore`. This is a simple operational comparison, not proof that the action alone caused the change. Record a consistent observation period when evaluating results.

### Live dashboard

- Complaint counts, resolution rate, pending count, category mix and department workload are derived from the complaints visible to the signed-in role.
- The activity chart uses the latest complaint creation timestamp and current resolved status/update timestamp. It is not an immutable historical event ledger.

## 9. Deploy to Firebase Hosting

Install Node.js, then install and sign in to Firebase CLI:

```bash
npm install -g firebase-tools
firebase login
```

From the project folder:

```bash
firebase use --add
firebase deploy --only firestore:rules,hosting
```

Choose your Firebase project when prompted. Then open the Hosting URL printed by the CLI and test it in a private/incognito browser window.

## 10. Before competition submission — mandatory verification

- [ ] Create Firebase project, enable Email/Password and create Firestore.
- [ ] Configure `firebase-config.js` locally.
- [ ] Deploy `firestore.rules` and Hosting.
- [ ] Register citizen, officer and admin test accounts; assign roles securely.
- [ ] Verify a citizen cannot read another citizen's complaint.
- [ ] Verify an officer cannot read another department's complaints or plans.
- [ ] Verify a citizen cannot change complaint status, role or department.
- [ ] Submit at least 3–5 consented test complaints with similar wording and confirm a repeat group appears.
- [ ] Create a preventive plan and test progress/status updates.
- [ ] Record an after-count both lower and higher than the baseline; verify the effectiveness flag behaves correctly.
- [ ] Test phone and desktop layouts, keyboard navigation, form labels, and contrast.
- [ ] Check Firestore Rules in the Firebase Emulator Suite or Rules Playground before real deployment.
- [ ] Review privacy: collect only necessary data; do not use real sensitive complaint details in a public demo.
- [ ] Add a short demo video showing complaint → repeat pattern → human verification → action plan → recurrence measurement.
- [ ] Verify event submission rules, repository branch count, repo size, public URL, deadlines and submission links from the official event dashboard.

## 11. Current scope and honest limitations

This is a complete Firebase-backed competition MVP workflow, but it still requires your Firebase project configuration and real-device/browser integration testing. The intelligence layer is intentionally a baseline heuristic. It does not yet include trained multilingual embeddings, automated notifications, attachments, immutable audit logs, a production admin console, SLA escalation, or a historical event ledger. Do not claim those capabilities or claim a measured reduction in grievances until you have run and documented the evaluation.
