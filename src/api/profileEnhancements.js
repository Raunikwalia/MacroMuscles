// Profile extras: picture, level and badges
import axios from 'axios';
import { API_URL } from './config';

export const getProfilePicture = async (userId) => {
  try {
    const response = await axios.get(`${API_URL}/profile/picture/${userId}`);
    return response.data.profile_picture;
  } catch (error) {
    return null;
  }
};

// imageDataUri: "data:image/jpeg;base64,..." or null to remove
export const uploadProfilePicture = async (imageDataUri) => {
  try {
    const response = await axios.post(`${API_URL}/profile/picture`, { image_base64: imageDataUri });
    return response.data;
  } catch (error) {
    throw error.response ? error.response.data : { message: 'Network error' };
  }
};

export const getUserLevel = async (userId) => {
  try {
    const response = await axios.get(`${API_URL}/profile/level/${userId}`);
    return response.data;
  } catch (error) {
    return { level: 1, experience_points: 0 };
  }
};

// Earned badges only (use getAllBadges for locked ones too)
export const getUserBadges = async (userId) => {
  try {
    const response = await axios.get(`${API_URL}/profile/badges/${userId}`);
    return response.data.badges || [];
  } catch (error) {
    return [];
  }
};

export const getAllBadges = async (userId) => {
  try {
    const response = await axios.get(`${API_URL}/profile/badges/${userId}`);
    return response.data.all || [];
  } catch (error) {
    return [];
  }
};
