import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';

// Public web config, not a secret. Supabase still owns the app session.
const app = initializeApp({
  apiKey: 'AIzaSyBbqazp4GbkGCNKhXO94VAU-55aJt0vfyA',
  authDomain: 'uni-vibe-40d87.firebaseapp.com',
  projectId: 'uni-vibe-40d87',
  appId: '1:156598238826:web:69abe94953669e9438d413',
});

export async function getGoogleIdToken() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(getAuth(app), provider);
  const token = GoogleAuthProvider.credentialFromResult(result)?.idToken;
  if (!token) throw new Error('Google sign-in did not return a token. Please try again.');
  return token;
}
