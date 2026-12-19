import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from './config';
import { resetToLogin } from '../navigation/navigationRef';

const toError = (error) => (error.response ? error.response.data : { message: 'Network error. Check your connection and try again.' });

// Every key the app stores for the signed-in user (cleared on logout / account deletion)
const USER_STORAGE_KEYS = [
  'token', 'userData', 'userId', 'userProfile', 'workoutHistory', 'userStats', 'userGoals',
  'dailyNutrition', 'challengeProgress', 'personalBests', 'sharedWorkouts', 'workoutComments',
  'workoutLikes', 'friends'
];

const setAuthHeader = (token) => {
  if (token) axios.defaults.headers.common.Authorization = `Bearer ${token}`;
  else delete axios.defaults.headers.common.Authorization;
};

// Load the stored token (and set it on axios)
export const getToken = async () => {
  const token = await AsyncStorage.getItem('token');
  if (token) setAuthHeader(token);
  return token;
};

// Call once at app start: restores the auth header and signs the user out
// automatically if the server says their session is no longer valid.
export const initAuth = async () => {
  try {
    setAuthHeader(await AsyncStorage.getItem('token'));
    if (!axios.__installedAuthInterceptor) {
      axios.interceptors.response.use(
        (response) => response,
        async (error) => {
          const status = error?.response?.status;
          const url = error?.config?.url || '';
          const isAuthCall = /\/(login|register|forgot-password|reset-password|account\/password)$/.test(url);
          if (status === 401 && !isAuthCall) {
            try {
              await AsyncStorage.multiRemove(USER_STORAGE_KEYS);
              setAuthHeader(null);
            } catch {}
            resetToLogin();
          }
          return Promise.reject(error);
        }
      );
      axios.__installedAuthInterceptor = true;
    }
  } catch {}
};

export const registerUser = async (userData) => {
  try {
    const response = await axios.post(`${API_URL}/register`, userData);
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

export const loginUser = async (credentials) => {
  try {
    const response = await axios.post(`${API_URL}/login`, credentials);
    if (response.data?.token) {
      await AsyncStorage.setItem('token', response.data.token);
      setAuthHeader(response.data.token);
    }
    if (response.data?.user) {
      await AsyncStorage.setItem('userData', JSON.stringify(response.data.user));
    }
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

export const getCurrentUserId = async () => {
  try {
    const userData = await AsyncStorage.getItem('userData');
    if (userData) {
      const user = JSON.parse(userData);
      return user._id || user.id;
    }
    return null;
  } catch (error) {
    return null;
  }
};

export const logoutUser = async () => {
  try {
    await AsyncStorage.multiRemove(USER_STORAGE_KEYS);
    setAuthHeader(null);
    return true;
  } catch (error) {
    return false;
  }
};

// Step 1 of password reset: emails a 6-digit code
export const forgotPassword = async (email) => {
  try {
    const response = await axios.post(`${API_URL}/forgot-password`, { email });
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

// Step 2 of password reset
export const resetPassword = async (email, code, newPassword) => {
  try {
    const response = await axios.post(`${API_URL}/reset-password`, { email, code, new_password: newPassword });
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

export const changePassword = async (currentPassword, newPassword) => {
  try {
    const response = await axios.post(`${API_URL}/account/password`, {
      current_password: currentPassword,
      new_password: newPassword
    });
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

// Permanently deletes the account on the server, then clears everything stored on the device
export const deleteAccount = async () => {
  try {
    const response = await axios.delete(`${API_URL}/account`);
    await AsyncStorage.multiRemove([...USER_STORAGE_KEYS, 'appSettings', 'appTheme']);
    setAuthHeader(null);
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};
