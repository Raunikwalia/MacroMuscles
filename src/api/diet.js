import axios from 'axios';
import { API_URL } from './config';

// Save daily nutrition
export const saveDailyNutrition = async (nutritionData) => {
  try {
    const response = await axios.post(`${API_URL}/nutrition/daily`, nutritionData);
    return response.data;
  } catch (error) {
    throw error.response ? error.response.data : { message: 'Network error' };
  }
};

// Get daily nutrition for a specific date
export const getDailyNutrition = async (userId, date) => {
  try {
    const response = await axios.get(`${API_URL}/nutrition/daily/${userId}/${date}`);
    return response.data;
  } catch (error) {
    throw error.response ? error.response.data : { message: 'Network error' };
  }
};

// Get weekly nutrition data
export const getWeeklyNutrition = async (userId) => {
  try {
    const response = await axios.get(`${API_URL}/nutrition/weekly/${userId}`);
    return response.data;
  } catch (error) {
    throw error.response ? error.response.data : { message: 'Network error' };
  }
};

// Save user goal
export const saveUserGoal = async (goalData) => {
  try {
    const response = await axios.post(`${API_URL}/goals`, goalData);
    return response.data;
  } catch (error) {
    throw error.response ? error.response.data : { message: 'Network error' };
  }
};

// Get user's current goal
export const getUserGoal = async (userId) => {
  try {
    const response = await axios.get(`${API_URL}/goals/${userId}`);
    return response.data;
  } catch (error) {
    throw error.response ? error.response.data : { message: 'Network error' };
  }
}; 
// ----- Food log -----

const toError = (error) => (error.response ? error.response.data : { message: 'Network error' });

// { date, entries: [{ _id, meal, name, calories, protein, carbs, fat }], totals, target_calories }
export const getFoodLog = async (userId, date) => {
  try {
    const response = await axios.get(`${API_URL}/food-log/${userId}/${date}`);
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

// { days: [{ date, calories, protein, carbs, fat, target }] }, oldest first, ending at `end`
export const getFoodSummary = async (userId, end, days = 7) => {
  try {
    const response = await axios.get(`${API_URL}/food-log/${userId}/summary`, { params: { end, days } });
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

// Recently logged foods (unique by name), newest first
export const getRecentFoods = async () => {
  try {
    const response = await axios.get(`${API_URL}/food-log/recent`);
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

// entry: { date, meal, name, calories, protein?, carbs?, fat? }
export const addFoodEntry = async (entry) => {
  try {
    const response = await axios.post(`${API_URL}/food-log`, entry);
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

export const deleteFoodEntry = async (id) => {
  try {
    const response = await axios.delete(`${API_URL}/food-log/${id}`);
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};
