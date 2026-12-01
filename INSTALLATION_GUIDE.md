# GrievanceIQ — merged project and test installation

This folder contains your uploaded GrievanceIQ application, with its existing Firebase configuration and application files preserved, plus an automated testing setup.

## Windows prerequisites

Install:
- Node.js LTS (20 or newer): https://nodejs.org/
- Java JDK 21: https://adoptium.net/
- VS Code (optional): https://code.visualstudio.com/

Open a NEW PowerShell window and verify:
```powershell
node -v
npm -v
java -version
```

## Install project dependencies

Open PowerShell in this `GrievanceIQ` folder (the folder containing `index.html` and `firestore.rules`):
```powershell
npm install
```

## Run tests

Unit tests (calls your real `intelligence.js`):
```powershell
npm run test:unit
```

Firestore Rules tests (uses local emulator, not production):
```powershell
npm run test:rules
```

All tests:
```powershell
npm run test:all
```

The first Firestore emulator run may download its emulator binary. Internet access is needed for the initial download.

## Important notes

- Your uploaded `firebase-config.js` and project ID are retained in this local ZIP. Do not publish credentials or add service-account keys. Firebase web config is client-side config; Firestore Rules and Authentication are the security boundary.
- `firebase.json` has been merged with a Firestore Emulator port setting. Existing Hosting and rules settings are retained.
- Tests are newly supplied and have NOT been executed in this environment. Run them locally and report the actual results.
- If `npm install` or a test fails, keep the full error output; do not weaken security rules simply to make tests pass.
- `npm run test:all` is not a full end-to-end browser test. It covers the intelligence function and selected Firestore authorization cases.
- Your detector is an explainable keyword/similarity heuristic, not a trained AI model or proof of causation.
- Do not use real personal or sensitive complaint information in test fixtures or public demos.
