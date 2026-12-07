// ============================================================
//  KChat settings — your Firebase project: kchat-data1
//  (Found in Firebase console → Project settings → Your apps)
// ============================================================
export const firebaseConfig = {
  apiKey: "AIzaSyAnhSfHrRsol3e6JhmTeRGLDa56zxA4OkE",
  authDomain: "kchat-data1.firebaseapp.com",
  databaseURL: "https://kchat-data1-default-rtdb.firebaseio.com",
  projectId: "kchat-data1",
  storageBucket: "kchat-data1.firebasestorage.app",
  messagingSenderId: "840350603463",
  appId: "1:840350603463:web:00cdf6e8de917f58e546e2",
  measurementId: "G-QPJYEWZGJH"
};

// Usernames that can review reports and ban accounts site-wide.
// Must match the list in firestore.rules (function isSiteAdmin).
export const siteAdmins = ["kevin"];

// Fixing something? Set this to true and everyone except site admins sees the
// "Oops, chats were too heavy" screen. Set it back to false when you're done.
export const maintenance = false;

// 🧪 Test Bot: a fake member ("testbot") to test KChat before real members join.
// Everyone gets it: it adds each person, DMs them, and answers their messages. Set on: false to turn it off.
export const testBot = { on: true, pin: "4242" };
