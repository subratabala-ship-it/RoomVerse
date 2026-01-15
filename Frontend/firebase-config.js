
const firebaseConfig = {
  apiKey: "AIzaSyBt43T3sH23r7qVM5Abzgme0QiZYgoRmQI",
  authDomain: "roomverse-e8cfb.firebaseapp.com",
  databaseURL: "https://roomverse-e8cfb-default-rtdb.firebaseio.com",
  projectId: "roomverse-e8cfb",
  storageBucket: "roomverse-e8cfb.firebasestorage.app",
  messagingSenderId: "753270792979",
  appId: "1:753270792979:web:29e8ffc4fbe36a5f2c70e6",
  measurementId: "G-D28TKDT8NZ"
};
// Initialize Firebase
firebase.initializeApp(firebaseConfig);

// Make Firebase services globally available for all pages
const auth = firebase.auth();
const db = firebase.firestore();
const storage = firebase.storage();