// Backend location. The API lives under /api; legal pages are served from the root.
// Override for local development: EXPO_PUBLIC_SERVER_URL=http://192.168.1.20:3000 npx expo start
export const SERVER_URL = process.env.EXPO_PUBLIC_SERVER_URL || 'https://macromuscles-ig2q.onrender.com';
export const API_URL = `${SERVER_URL}/api`;

// Public pages required by the App Store (also linked from Register and Settings)
export const PRIVACY_URL = `${SERVER_URL}/privacy`;
export const TERMS_URL = `${SERVER_URL}/terms`;
export const SUPPORT_URL = `${SERVER_URL}/support`;

// Where Help & Support and safety reports go. Switch to an address on your own domain once you have one.
export const SUPPORT_EMAIL = 'techsupport.macromuscles@gmail.com';
