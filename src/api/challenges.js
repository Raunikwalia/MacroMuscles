import axios from 'axios';
import { API_URL } from './config';
import { localDay } from './profile';

// Save challenge progress. local_date lets the server credit the streak to the right day
// (cardio challenges like swim, sprint and cycle keep the streak going).
export async function saveChallengeProgress(data) {
  try {
    const res = await axios.post(`${API_URL}/challenge-progress`, { ...data, local_date: localDay() });
    return res.data;
  } catch (err) {
    throw err.response ? err.response.data : { message: 'Network error' };
  }
}

// Get challenge progress
export async function getChallengeProgress(userId, challengeName) {
  try {
    const name = encodeURIComponent(challengeName);
    const res  = await axios.get(`${API_URL}/challenge-progress/${userId}/${name}`);
    return res.data;
  } catch (err) {
    throw err.response ? err.response.data : { message: 'Network error' };
  }
}

// Get every challenge session for a user (all challenge types)
export async function getAllChallengeProgress(userId) {
  try {
    const res = await axios.get(`${API_URL}/challenge-progress/${userId}`);
    return res.data;
  } catch (err) {
    throw err.response ? err.response.data : { message: 'Network error' };
  }
}
