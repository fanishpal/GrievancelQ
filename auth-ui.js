
import { auth, db } from "./firebase.js";

import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    updateProfile
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
    doc,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

import { getUserProfile } from "./firestore-service.js";

let registering = false;

const $ = (selector) => document.querySelector(selector);

function setMode(value) {
    registering = value;

    $("#authTitle").textContent = value
        ? "Create your account"
        : "Welcome back";

    $("#authSubtitle").textContent = value
        ? "Register to submit and track grievances."
        : "Sign in to manage complaints and prevent recurring issues.";

    $("#nameField").classList.toggle("hidden", !value);
    $("#authName").required = value;

    // Corrected: autocomplete is a native HTML input property.
    $("#authPassword").autocomplete = value
        ? "new-password"
        : "current-password";

    $("#authSubmit").textContent = value
        ? "Create account →"
        : "Sign in →";

    $("#authSwitchText").textContent = value
        ? "Already have an account?"
        : "New to GrievanceIQ?";

    $("#authSwitch").textContent = value
        ? "Sign in"
        : "Create an account";
}

$("#authSwitch").addEventListener("click", () => {
    setMode(!registering);
});

$("#authForm").addEventListener("submit", async (e) => {
    e.preventDefault();

    const email = $("#authEmail").value.trim();
    const password = $("#authPassword").value;
    const button = $("#authSubmit");

    button.disabled = true;
    button.textContent = "Please wait…";

    try {
        if (registering) {
            const name = $("#authName").value.trim();

            if (!name) {
                throw new Error("Enter your full name.");
            }

            const credential = await createUserWithEmailAndPassword(
                auth,
                email,
                password
            );

            await updateProfile(credential.user, {
                displayName: name
            });

            await setDoc(
                doc(db, "users", credential.user.uid),
                {
                    displayName: name,
                    email: email,
                    role: "citizen",
                    department: null,
                    createdAt: serverTimestamp(),
                    active: true
                }
            );

            alert("Account created successfully! Welcome to GrievanceIQ.");

        } else {
            await signInWithEmailAndPassword(auth, email, password);
        }

    } catch (error) {
        console.error("GrievanceIQ authentication error:", error);

        alert(friendlyError(error));

    } finally {
        button.disabled = false;

        button.textContent = registering
            ? "Create account →"
            : "Sign in →";
    }
});

$("#signOutBtn").addEventListener("click", async () => {
    try {
        await signOut(auth);
    } catch (error) {
        console.error("Sign out error:", error);
        alert(friendlyError(error));
    }
});

function friendlyError(error) {
    const code = error.code || "";

    const messages = {
        "auth/email-already-in-use":
            "This email is already registered. Please sign in.",

        "auth/invalid-credential":
            "Email or password is incorrect.",

        "auth/weak-password":
            "Use a password with at least 6 characters.",

        "auth/invalid-email":
            "Enter a valid email address.",

        "auth/too-many-requests":
            "Too many attempts. Please try again later.",

        "auth/operation-not-allowed":
            "Email/Password sign-in is not enabled in Firebase Authentication.",

        "auth/api-key-not-valid":
            "Firebase API key is invalid. Check firebase-config.js.",

        "auth/unauthorized-domain":
            "This website domain is not authorized in Firebase Authentication settings.",

        "auth/network-request-failed":
            "Network error. Check your internet connection.",

        "permission-denied":
            "Firestore permission denied. Check your Firestore security rules.",

        "firestore/permission-denied":
            "Firestore permission denied. Check your Firestore security rules."
    };

    return messages[code] || error.message || "Something went wrong.";
}

export function observeSession(onReady, onSignedOut) {
    return onAuthStateChanged(auth, async (user) => {

        if (!user) {
            $("#authGate").classList.remove("hidden");
            $("#appShell").hidden = true;

            onSignedOut?.();
            return;
        }

        try {
            const profile = await getUserProfile(user.uid);

            if (!profile) {
                throw new Error(
                    "Your user profile was not found in Firestore. Contact the administrator."
                );
            }

            if (profile.active === false) {
                throw new Error(
                    "This account is currently disabled. Contact the administrator."
                );
            }

            $("#authGate").classList.add("hidden");
            $("#appShell").hidden = false;

            $("#userAvatar").textContent = (
                profile.displayName || user.email || "U"
            ).slice(0, 2).toUpperCase();

            $("#roleChip").textContent =
                profile.role === "admin"
                    ? "Administrator"
                    : profile.role === "officer"
                    ? "Department officer"
                    : "Citizen";

            onReady(user, profile);

        } catch (error) {
            console.error("Session profile error:", error);

            alert(error.message);

            await signOut(auth);
        }
    });
}
