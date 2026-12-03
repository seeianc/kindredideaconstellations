// Paste your Firebase web app settings here (Firebase console > Project settings >
// Your apps > Web app > SDK setup and configuration > Config).
// These values are safe to publish: access is controlled by firestore.rules.
//
// While apiKey is empty the site runs in DEMO MODE: it shows sample ideas and
// keeps anything you submit in this browser only.
export const firebaseConfig = {
  apiKey: 'AIzaSyBIQ42Y93piX8zLCdbQm52i3KVzDRGWD4I',
  authDomain: 'kindredideaconstellations.firebaseapp.com',
  projectId: 'kindredideaconstellations',
  storageBucket: 'kindredideaconstellations.firebasestorage.app',
  messagingSenderId: '737446286805',
  appId: '1:737446286805:web:68f5e269c88b933a39595c',
};

// Board settings
export const SITE = {
  title: 'Kindred Ideas',
  question: 'What do you want to get out of this convening, and what would you do with 60 minutes?',
  intro: 'Share your answer in two or three sentences. The board reads every idea, tags it automatically, and points you to the people thinking along the same lines.',
  maxIdeas: 500, // newest ideas loaded and compared
  // Words from the question (and any others) to leave out of tags and matching.
  ignoreWords: [
    // the question
    'convening', 'gathering', 'minutes', 'hour', 'sixty', 'want', 'get',
    // words nearly everyone in this network will use
    'computer science', 'cs', 'computing', 'student', 'students', 'teacher', 'teachers', 'teach', 'teaching',
    'educators', 'class', 'classes', 'classroom', 'classrooms', 'school', 'schools', 'kids', 'child', 'children',
    'network', 'colleagues', 'figure', 'plan',
    // the network's regional hubs: nearly every idea mentions a hub or hub event, so it says little
    'hub', 'hubs',
  ],
  maxGroups: 8,   // largest groups shown; ideas in smaller groups are listed under "Other ideas"
};
