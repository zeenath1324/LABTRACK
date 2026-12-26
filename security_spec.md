# LABTRACK Security Specification (Phase 0)

## 1. Data Invariants
1. **No Self-Assigned Privileges**: A user registering their own `/users/{uid}` document can only receive `role: "student"` unless their verified auth email matches the bootstrapped admin (`zeenathnisha2411@gmail.com`). Users can never modify `role`, `status`, or `email` on their own document.
2. **Deterministic Unique Keys**:
   - `/rfidCards/{cardId}` uses the uppercase card tag as document ID, preventing duplicate active RFID registrations.
   - `/attendance/{recordId}` uses `${personType}_${personId}_${dateKey}`, preventing duplicate daily attendance rows.
3. **Inventory Conservation**: Equipment documents enforce `availableQty >= 0`, `borrowedQty >= 0`, `damagedQty >= 0`, and `availableQty + borrowedQty + damagedQty <= totalQty`.
4. **Return Bounds**: Equipment transactions enforce `returnedQty >= 0`, `damagedOnReturnQty >= 0`, and `returnedQty <= quantity`.
5. **PII Isolation**: `/users`, `/students`, and `/staff` restrict read/list access to admins, authorized staff, or the exact record owner (`linkedUid == request.auth.uid`).
6. **Student Scoping**: Students can list only their own `attendance`, `transactions`, `rfidCards`, and `notifications` enforced rule-side against `resource.data`.
7. **Immutable Audit Logs**: `/activityLogs` cannot be modified after creation by any non-admin client.
8. **Temporal Integrity**: `createdAt` and `updatedAt` are validated against `request.time`.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated read on `/students/stu_1`.
2. Student creates `/users/{uid}` with `role: "admin"` (privilege escalation).
3. Student updates own `/users/{uid}` with `role: "staff"` (shadow role elevation).
4. Spoofed admin email with `email_verified: false` attempts delete on `/equipment/eq_1`.
5. Student updates `/equipment/eq_1` setting `availableQty: 999` (unauthorized stock mutation).
6. Staff creates `/equipment/eq_bad` with `availableQty: 20, totalQty: 10` (conservation violation).
7. Staff writes `/students/bad..id!` containing invalid ID characters (path poisoning).
8. Student lists all `/attendance` without scoping to `linkedUid == request.auth.uid` (blanket scrape).
9. Student updates `/transactions/tx_1` setting `status: "approved"` (state shortcutting).
10. Student inserts ghost field `isVerified: true` into `/transactions/tx_req` (shadow update).
11. Staff creates `/activityLogs/log_1` with `actorUid: "another_user"` (identity spoofing).
12. Student updates `/attendance/att_1` changing `status` to `"present"` (tampered attendance).
