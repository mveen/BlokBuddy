// Firebase settings of YOUR project (see README, "Firebase instellen").
// Firebase console -> Project settings -> "Your apps" -> the </> (web) app -> copy the values below.
// These values are not secret: they only name the project. Who may read what is
// decided by firestore.rules. With apiKey 'VUL-IN' the site runs in
// demo mode: no real accounts, everything stays in the browser of that device.
export const firebaseConfig = {
  apiKey: 'AIzaSyAT6jQZajYtv7jJKPgI4aZz1I4ILTq6IgQ',
  authDomain: 'blokbuddy.firebaseapp.com',
  projectId: 'blokbuddy',
  storageBucket: 'blokbuddy.firebasestorage.app',
  messagingSenderId: '922027805063',
  appId: '1:922027805063:web:23b5de207e1c6edf64ab22',
};

// The girls sign in with just their name: "anna" becomes "anna@<loginDomain>".
// Create their accounts in Firebase with exactly that e-mail address.
// ".invalid" is a reserved ending: no e-mail is ever sent there.
export const loginDomain = 'blokbuddy.invalid';

// Only for the automatic browser tests (Firebase emulator). Leave null.
export const emulator = null;
