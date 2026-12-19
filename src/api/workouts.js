import axios from 'axios';
import { API_URL } from './config';

// Save workout history
export const saveWorkoutHistory = async (workoutData) => {
  try {
    const response = await axios.post(`${API_URL}/workout-history`, workoutData);
    return response.data;
  } catch (error) {
    throw error.response ? error.response.data : { message: 'Network error' };
  }
};

// Get workout history for a user
export const getWorkoutHistory = async (userId) => {
  try {
    const response = await axios.get(`${API_URL}/workout-history/${userId}`);
    return response.data;
  } catch (error) {
    throw error.response ? error.response.data : { message: 'Network error' };
  }
}; 

// Delete one of your own workouts
export const deleteWorkout = async (workoutId) => {
  try {
    const response = await axios.delete(`${API_URL}/workout-history/${workoutId}`);
    return response.data;
  } catch (error) {
    throw error.response ? error.response.data : { message: 'Network error' };
  }
};

// Recent sessions (workouts + challenges) with the muscle groups they trained
export const getMuscleRecovery = async () => {
  try {
    const response = await axios.get(`${API_URL}/muscle-recovery`);
    return response.data.sessions || [];
  } catch (error) {
    throw error.response ? error.response.data : { message: 'Network error' };
  }
};
