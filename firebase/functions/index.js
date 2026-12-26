const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();

async function assertStaffOrAdmin(auth) {
  if (!auth || !auth.uid) {
    throw new HttpsError("unauthenticated", "Authentication required.");
  }
  const userSnap = await db.doc(`users/${auth.uid}`).get();
  if (!userSnap.exists || userSnap.data().status !== "active") {
    throw new HttpsError("permission-denied", "Active account required.");
  }
  const role = userSnap.data().role;
  if (role !== "admin" && role !== "staff") {
    throw new HttpsError("permission-denied", "Staff or admin role required.");
  }
  return { uid: auth.uid, role, name: userSnap.data().displayName || "Operator" };
}

/**
 * Trusted server-side RFID attendance recording callable function.
 * Prevents duplicate check-ins, validates card/user status, and logs audit events.
 */
exports.recordRfidAttendance = onCall(async (request) => {
  const actor = await assertStaffOrAdmin(request.auth);
  const rawTag = String(request.data?.uidTag || "").trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,64}$/.test(rawTag)) {
    throw new HttpsError("invalid-argument", "Invalid RFID card ID format.");
  }

  const now = new Date();
  const dateKey = now.toISOString().slice(0, 10);
  const timeStr = now.toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit" });

  return db.runTransaction(async (tx) => {
    const cardRef = db.doc(`rfidCards/${rawTag}`);
    const cardSnap = await tx.get(cardRef);
    if (!cardSnap.exists) {
      return { ok: false, reason: "INVALID_CARD", message: `RFID card ${rawTag} is not registered.` };
    }

    const card = cardSnap.data();
    if (card.status === "blocked") {
      return { ok: false, reason: "BLOCKED_CARD", message: `RFID card ${rawTag} is blocked.` };
    }
    if (card.ownerType === "unassigned" || !card.ownerId) {
      return { ok: false, reason: "UNASSIGNED_CARD", message: `RFID card ${rawTag} is unassigned.` };
    }

    const attId = `${card.ownerType}_${card.ownerId}_${dateKey}`;
    const attRef = db.doc(`attendance/${attId}`);
    const attSnap = await tx.get(attRef);

    const serverNow = admin.firestore.FieldValue.serverTimestamp();
    if (!attSnap.exists) {
      const settingsSnap = await tx.get(db.doc("settings/global"));
      const cutoff = settingsSnap.exists ? settingsSnap.data().attendanceCutoffTime : "09:15";
      const status = timeStr > cutoff ? "late" : "present";

      tx.set(attRef, {
        id: attId,
        dateKey,
        personType: card.ownerType,
        personId: card.ownerId,
        personCode: card.ownerCode || "",
        personName: card.ownerName || "Unknown",
        department: card.department || "General",
        rfidCardId: rawTag,
        linkedUid: card.linkedUid || "",
        checkInTime: timeStr,
        checkOutTime: "",
        status,
        source: "rfid_sim",
        notes: "",
        recordedBy: actor.uid,
        createdAt: serverNow,
        updatedAt: serverNow,
      });
      tx.update(cardRef, {
        scanCount: admin.firestore.FieldValue.increment(1),
        lastScanAt: serverNow,
        updatedAt: serverNow,
      });
      return { ok: true, action: "check_in", status, time: timeStr, personName: card.ownerName };
    }

    const existing = attSnap.data();
    if (existing.checkOutTime) {
      return { ok: false, reason: "DUPLICATE_SCAN", message: "Attendance already completed today." };
    }

    tx.update(attRef, {
      checkOutTime: timeStr,
      status: "checked_out",
      recordedBy: actor.uid,
      updatedAt: serverNow,
    });
    tx.update(cardRef, {
      scanCount: admin.firestore.FieldValue.increment(1),
      lastScanAt: serverNow,
      updatedAt: serverNow,
    });
    return { ok: true, action: "check_out", status: "checked_out", time: timeStr, personName: card.ownerName };
  });
});

/**
 * Scheduled daily overdue transaction sweep (runs every morning at 08:00 UTC).
 */
exports.flagOverdueTransactions = onSchedule("0 8 * * *", async () => {
  const today = new Date().toISOString().slice(0, 10);
  const snap = await db.collection("transactions").where("status", "in", ["issued", "partial_return"]).get();
  const batch = db.batch();
  let count = 0;

  snap.forEach((docSnap) => {
    const data = docSnap.data();
    if (data.expectedReturnDate && data.expectedReturnDate < today) {
      batch.update(docSnap.ref, {
        status: "overdue",
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      count += 1;
    }
  });

  if (count > 0) {
    await batch.commit();
  }
});
