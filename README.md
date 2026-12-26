# LABTRACK

**Precision. Intelligence. Control.**

RFID-Based Lab Equipment Check-Out & Attendance Management System built with React, Vite, Tailwind CSS, Recharts, Lucide React, and Firebase (Authentication, Cloud Firestore, Storage, Security Rules, Cloud Functions, and Hosting).

No MongoDB, Express, MySQL, or separate Node.js backend is used.

## Features Implemented

- **Authentication & RBAC**: Google Sign-In (`signInWithPopup`), Email/Password sign-in, student self-registration, password reset, protected routes, and admin-controlled role assignment (`admin`, `staff`, `student`).
- **Admin & Staff Command Center**: Live Firestore KPIs, 7-day attendance trends, inventory allocation charts, category utilization charts, recent RFID scans, recent transactions, activity timeline, and one-time guarded demo dataset loader.
- **Student & Staff Management**: Full CRUD, profile view with attendance and borrowing history, search/filter/sort/pagination, RFID badge linking, permissions, and Firebase Storage photo uploads.
- **RFID Card Registry & Scanner Simulation**: Software-only circular radar scanner with concentric waves, scanning sweep, duplicate/blocked/inactive/invalid card validation, check-in/check-out transitions, and live scan log.
- **Attendance Management**: Daily/all-date filtering, late-arrival cutoff rules, authorized absence finalization, manual entries, CSV export, and print support.
- **Equipment Inventory**: Visual hardware catalog with studio product imagery, full CRUD, stock conservation (`available + borrowed + damaged <= total`), maintenance status, and student borrowing requests.
- **Issue & Return Desks**: RFID student lookup, atomic Firestore `runTransaction` stock deduction/restoration, pending request approve/reject workflow, partial return support, damaged item flagging, and overdue tracking.
- **Reports & Notification Center**: Department-filtered attendance, inventory, transactions, and overdue reports with CSV export and printing; role-scoped unread notifications.
- **Student Portal**: Scoped strictly to the signed-in student's own attendance logs, borrowing requests, due dates, and overdue status.

## Project Structure

- `src/services/firebase.ts` — Firebase initialization (explicit `firestoreDatabaseId`) and structured Firestore error handler.
- `src/services/labService.ts` — All Firestore CRUD, atomic RFID scan, atomic issue/return transactions, Storage uploads, and guarded demo seed.
- `src/context/AuthContext.tsx` & `src/context/ToastContext.tsx` — Auth state gate and notifications.
- `src/pages/auth/`, `src/pages/admin/`, `src/pages/staff/`, `src/pages/student/`, `src/pages/shared/` — Modular feature views.
- `firestore.rules` — Hardened rules enforcing The Eight Pillars across all 10 collections.
- `firebase/firestore.indexes.json` — Composite query indexes.
- `firebase/storage.rules` — Image upload validation rules (max 5 MB).
- `firebase/functions/index.js` — Callable RFID attendance function and scheduled overdue sweep.
- `firebase.json` — Firebase Hosting, Firestore, Storage, and Functions configuration.

## Firebase Setup & Deployment

1. **Environment Variables**: Copy `.env.example` to `.env.local` and fill in values from **Firebase Console → Project Settings → Your apps → Web app**. (AI Studio automatically connects via `firebase-applet-config.json`.)
2. **Enable Email/Password (optional)**: Google Sign-In is ready immediately. To also allow Email/Password login, go to **Firebase Console → Authentication → Sign-in method** and enable **Email/Password**.
3. **Deploy Rules, Indexes, Functions & Hosting**:
   ```bash
   npm run build
   firebase deploy --only firestore:rules,firestore:indexes,storage,functions,hosting
   ```
4. **Demo Dataset**: Sign in as the administrator (`zeenathnisha2411@gmail.com`) and click **Load Demo Dataset** on the Dashboard or Settings page to populate clearly labeled sample students, staff, RFID badges (including blocked and inactive test badges), equipment, attendance, and transactions.
5. **Security Rules Note**: Review and customize `firestore.rules` and `firebase/storage.rules` for your institution's exact operational policies before rolling out broadly.
