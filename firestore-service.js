<<<<<<< HEAD

import { db } from "./firebase.js";

import {
  collection,
  addDoc,
  doc,
  getDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp
=======
import { db } from "./firebase.js";
import {
  collection, addDoc, doc, getDoc, updateDoc, query, where, orderBy,
  limit, onSnapshot, serverTimestamp
>>>>>>> origin/main
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const complaintsRef = collection(db, "complaints");
const plansRef = collection(db, "actionPlans");

<<<<<<< HEAD
// =====================================================
// USER PROFILE
// =====================================================

export async function getUserProfile(uid) {
  const snap = await getDoc(doc(db, "users", uid));

  if (!snap.exists()) {
    throw new Error(
      "Your user profile is missing. Ask an administrator to check the Firebase users collection."
    );
  }

  return {
    uid,
    ...snap.data()
  };
}

// =====================================================
// COMPLAINT MANAGEMENT
// =====================================================

export async function createComplaint(payload, user) {
  if (!user?.uid) {
    throw new Error("Authenticated user is required.");
  }

  const clean = {
    title: payload.title.trim(),
    description: payload.description.trim(),
    category: payload.category,
    priority: payload.priority || "Medium",
    department: payload.department.trim(),
    location: (payload.location || "Not specified").trim(),

    status: "Open",
    createdBy: user.uid,
    createdByEmail: user.email || "",

    assignedTo: null,
    rootCauseStatus: "Not assessed",

    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),

    resolutionNote: "",
    recurrenceClusterId: null
  };

=======
export async function getUserProfile(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) throw new Error("Your user profile is missing. Ask an administrator to check the Firebase users collection.");
  return { uid, ...snap.data() };
}

export async function createComplaint(payload, user) {
  const clean = {
    title: payload.title.trim(), description: payload.description.trim(),
    category: payload.category, priority: payload.priority || "Medium",
    department: payload.department.trim(), location: (payload.location || "Not specified").trim(),
    status: "Open", createdBy: user.uid, createdByEmail: user.email || "",
    assignedTo: null, rootCauseStatus: "Not assessed", createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(), resolutionNote: "", recurrenceClusterId: null
  };
>>>>>>> origin/main
  return addDoc(complaintsRef, clean);
}

export function watchComplaints(profile, callback, onError) {
  let q;
<<<<<<< HEAD

  if (profile.role === "admin") {
    q = query(
      complaintsRef,
      orderBy("createdAt", "desc"),
      limit(500)
    );
  } else if (profile.role === "officer") {
    q = query(
      complaintsRef,
      where("department", "==", profile.department || ""),
      limit(500)
    );
  } else {
    q = query(
      complaintsRef,
      where("createdBy", "==", profile.uid),
      limit(300)
    );
  }

  return onSnapshot(
    q,
    snap => {
      callback(
        snap.docs.map(d => ({
          id: d.id,
          ...d.data()
        }))
      );
    },
    onError
  );
}

export async function updateComplaint(id, changes) {
  const allowed = {
    updatedAt: serverTimestamp()
  };

  if (changes.status !== undefined) {
    allowed.status = changes.status;
  }

  if (changes.resolutionNote !== undefined) {
    allowed.resolutionNote = changes.resolutionNote.trim();
  }

  return updateDoc(
    doc(db, "complaints", id),
    allowed
  );
}

// =====================================================
// ACTION PLAN LISTENER
// =====================================================

export function watchActionPlans(profile, callback, onError) {
  if (profile.role === "citizen") {
    callback([]);
    return () => {};
  }

  const q = profile.role === "admin"
    ? query(
        plansRef,
        orderBy("createdAt", "desc"),
        limit(300)
      )
    : query(
        plansRef,
        where("department", "==", profile.department || ""),
        limit(300)
      );

  return onSnapshot(
    q,
    snap => {
      callback(
        snap.docs.map(d => ({
          id: d.id,
          ...d.data()
        }))
      );
    },
    onError
  );
}

// =====================================================
// CREATE ACTION PLAN
// =====================================================

export async function createActionPlan(payload, user, cluster) {
  if (!user?.uid) {
    throw new Error("Authenticated user is required.");
  }

  const clean = {
    title: payload.title.trim(),
    department: payload.department.trim(),
    owner: payload.owner.trim(),
    dueDate: payload.dueDate,

    status: "Planned",
    progress: 0,

    clusterId: cluster?.id || "manual",
    clusterKeywords: cluster?.keywords || [],
    linkedComplaintIds: cluster?.items?.map(c => c.id) || [],

    hypothesis: payload.hypothesis.trim(),
    evidenceToCheck: payload.evidenceToCheck.trim(),

    recurrenceBefore: Number(payload.recurrenceBefore || 0),
    recurrenceAfter: null,

    effectivenessVerified: false,
    verificationNote: "",

    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  return addDoc(plansRef, clean);
}

// =====================================================
// UPDATE ACTION PLAN
// =====================================================

export async function updateActionPlan(id, changes) {

  // Read the existing plan to get the actual baseline.
  const planRef = doc(db, "actionPlans", id);
  const existingSnap = await getDoc(planRef);

  if (!existingSnap.exists()) {
    throw new Error("Action plan not found.");
  }

  const existing = existingSnap.data();

  const allowed = {
    updatedAt: serverTimestamp()
  };

  if (changes.status !== undefined) {
    allowed.status = changes.status;
  }

  if (changes.progress !== undefined) {
    const progress = Number(changes.progress);

    if (!Number.isFinite(progress)) {
      throw new Error("Progress must be a valid number.");
    }

    allowed.progress = Math.max(
      0,
      Math.min(100, progress)
    );
  }

  if (changes.recurrenceBefore !== undefined) {
    const before = Number(changes.recurrenceBefore);

    if (!Number.isFinite(before) || before < 0) {
      throw new Error("Invalid recurrence baseline.");
    }

    allowed.recurrenceBefore = before;
  }

  if (changes.recurrenceAfter !== undefined) {
    const after = Number(changes.recurrenceAfter);

    if (!Number.isFinite(after) || after < 0) {
      throw new Error("Invalid recurrence result.");
    }

    // Use the existing baseline if the caller did not
    // provide a new recurrenceBefore value.
    const before = changes.recurrenceBefore !== undefined
      ? Number(changes.recurrenceBefore)
      : Number(existing.recurrenceBefore || 0);

    allowed.recurrenceAfter = after;

    allowed.effectivenessVerified = after < before;
  }

  if (changes.verificationNote !== undefined) {
    allowed.verificationNote =
      changes.verificationNote.trim();
  }

  return updateDoc(planRef, allowed);
=======
  if (profile.role === "admin") q = query(complaintsRef, orderBy("createdAt", "desc"), limit(500));
  else if (profile.role === "officer") q = query(complaintsRef, where("department", "==", profile.department || ""), limit(500));
  else q = query(complaintsRef, where("createdBy", "==", profile.uid), limit(300));
  return onSnapshot(q, snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() }))), onError);
}

export async function updateComplaint(id, changes) {
  const allowed = { updatedAt: serverTimestamp() };
  if (changes.status !== undefined) allowed.status = changes.status;
  if (changes.resolutionNote !== undefined) allowed.resolutionNote = changes.resolutionNote.trim();
  return updateDoc(doc(db, "complaints", id), allowed);
}

export function watchActionPlans(profile, callback, onError) {
  if (profile.role === "citizen") { callback([]); return () => {}; }
  const q = profile.role === "admin"
    ? query(plansRef, orderBy("createdAt", "desc"), limit(300))
    : query(plansRef, where("department", "==", profile.department || ""), limit(300));
  return onSnapshot(q, snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() }))), onError);
}

export async function createActionPlan(payload, user, cluster) {
  const clean = {
    title: payload.title.trim(), department: payload.department.trim(),
    owner: payload.owner.trim(), dueDate: payload.dueDate,
    status: "Planned", progress: 0,
    clusterId: cluster?.id || "manual",
    clusterKeywords: cluster?.keywords || [],
    linkedComplaintIds: cluster?.items?.map(c => c.id) || [],
    hypothesis: payload.hypothesis.trim(),
    evidenceToCheck: payload.evidenceToCheck.trim(),
    recurrenceBefore: Number(payload.recurrenceBefore || 0),
    recurrenceAfter: null, effectivenessVerified: false,
    verificationNote: "", createdBy: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  };
  return addDoc(plansRef, clean);
}

export async function updateActionPlan(id, changes) {
  const allowed = { updatedAt: serverTimestamp() };
  if (changes.status !== undefined) allowed.status = changes.status;
  if (changes.progress !== undefined) allowed.progress = Math.max(0, Math.min(100, Number(changes.progress)));
  if (changes.recurrenceAfter !== undefined) {
    allowed.recurrenceAfter = Number(changes.recurrenceAfter);
    allowed.effectivenessVerified = Number(changes.recurrenceAfter) < Number(changes.recurrenceBefore);
  }
  if (changes.recurrenceBefore !== undefined) allowed.recurrenceBefore = Number(changes.recurrenceBefore);
  if (changes.verificationNote !== undefined) allowed.verificationNote = changes.verificationNote.trim();
  return updateDoc(doc(db, "actionPlans", id), allowed);
>>>>>>> origin/main
}
