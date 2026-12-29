import axios from 'axios';
import { API_URL } from './config';

const toError = (error) => (error.response ? error.response.data : { message: 'Network error' });

// Local calendar day, 'YYYY-MM-DD' (used for streaks)
export const localDay = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const saveUserProfile = async (profileData) => {
  try {
    const response = await axios.post(`${API_URL}/profile`, profileData);
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

export const getUserProfile = async (userId) => {
  try {
    const response = await axios.get(`${API_URL}/profile/${userId}`);
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

export const getWorkoutHistory = async (userId) => {
  try {
    const response = await axios.get(`${API_URL}/workout-history/${userId}`);
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

export const savePersonalBest = async (personalBestData) => {
  try {
    const response = await axios.post(`${API_URL}/personal-bests`, personalBestData);
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

export const getPersonalBests = async (userId) => {
  try {
    const response = await axios.get(`${API_URL}/personal-bests/${userId}`);
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

export const getAchievements = async (userId) => {
  try {
    const response = await axios.get(`${API_URL}/achievements/${userId}`);
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

export const getUserStatistics = async (userId) => {
  try {
    const response = await axios.get(`${API_URL}/statistics/${userId}`, { params: { today: localDay() } });
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

// Call after finishing a workout: { workout_duration (minutes), calories_burned }
export const updateUserStatistics = async (statisticsData) => {
  try {
    const response = await axios.post(`${API_URL}/statistics/update`, { ...statisticsData, local_date: localDay() });
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

// metric: weight | bodyFat | muscleMass | chest | waist | hips | arms | thighs
export const saveBodyMeasurement = async (metric, value) => {
  try {
    const response = await axios.post(`${API_URL}/body-measurements`, { metric, value });
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

// Returns { measurements: { weight: [{ value, measured_at }, ...newest first], ... }, height }
export const getBodyMeasurements = async (userId) => {
  try {
    const response = await axios.get(`${API_URL}/body-measurements/${userId}`);
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};
