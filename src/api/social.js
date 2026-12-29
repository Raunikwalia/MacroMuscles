import axios from 'axios';
import { API_URL } from './config';

// The signed-in user is identified by their login token on the server; the userId
// arguments below are kept so existing screens don't need to change.

const toError = (error) => (error.response ? error.response.data : { message: 'Network error' });

const get = async (path, config) => {
  try {
    return (await axios.get(`${API_URL}${path}`, config)).data;
  } catch (error) {
    throw toError(error);
  }
};
const post = async (path, body) => {
  try {
    return (await axios.post(`${API_URL}${path}`, body)).data;
  } catch (error) {
    throw toError(error);
  }
};
const put = async (path, body) => {
  try {
    return (await axios.put(`${API_URL}${path}`, body)).data;
  } catch (error) {
    throw toError(error);
  }
};
const del = async (path, body) => {
  try {
    return (await axios.delete(`${API_URL}${path}`, body ? { data: body } : undefined)).data;
  } catch (error) {
    throw toError(error);
  }
};

// ----- Users & friends -----

export const searchUsers = async (query) => (await get(`/users/search?q=${encodeURIComponent(query)}`)) || [];

export const sendFriendRequest = (userId, friendId) => post('/friends/request', { friend_id: friendId });

export const getFriendRequests = (userId) => get(`/friends/requests/${userId}`);

// status: 'accepted' | 'rejected'
export const respondToFriendRequest = (requestId, status) => put(`/friends/request/${requestId}`, { status });

export const getFriends = (userId) => get(`/friends/${userId}`);

export const removeFriend = (friendId) => del(`/friends/${friendId}`);

export const getUserProfile = (userId) => get(`/users/profile/${userId}`);

export const getUserWorkouts = (userId) => get(`/users/workouts/${userId}`);

// "Follow" sends a friend request (or accepts theirs). Returns { relationship }.
export const followUser = (userId, targetUserId) => post('/social/follow', { target_user_id: targetUserId });

export const unfollowUser = (userId, targetUserId) => del('/social/follow', { target_user_id: targetUserId });

// ----- Feed -----

// image: optional data URI string ("data:image/jpeg;base64,...") from utils/image pickPhoto()
export const shareWorkout = (userId, workoutId, caption, visibility = 'friends', image = null) =>
  post('/social/share', {
    workout_id: workoutId,
    caption,
    visibility,
    ...(image ? { image_base64: typeof image === 'string' ? image : image.base64DataUri } : {})
  });

export const getSocialFeed = async (userId) => {
  try {
    return (await axios.get(`${API_URL}/social/feed/${userId}`, { timeout: 15000 })).data;
  } catch (error) {
    if (error.code === 'ECONNABORTED') throw { message: 'Request timed out. Check your connection.' };
    throw toError(error);
  }
};

export const deletePost = (postId) => del(`/social/post/${postId}`);

export const likeWorkout = (userId, sharedWorkoutId) => post('/social/like', { shared_workout_id: sharedWorkoutId });

export const unlikeWorkout = (userId, sharedWorkoutId) => del('/social/like', { shared_workout_id: sharedWorkoutId });

export const commentOnWorkout = (userId, sharedWorkoutId, comment, replyTo = null) =>
  post('/social/comment', { shared_workout_id: sharedWorkoutId, comment, reply_to: replyTo });

export const getWorkoutComments = (sharedWorkoutId) => get(`/social/comments/${sharedWorkoutId}`);

export const deleteComment = (commentId) => del(`/social/comment/${commentId}`);

export const likeComment = (userId, commentId) => post('/social/comment/like', { comment_id: commentId });

export const unlikeComment = (userId, commentId) => del('/social/comment/like', { comment_id: commentId });

// ----- Safety: blocking & reporting -----

export const blockUser = (userId) => post('/blocks', { user_id: userId });

export const unblockUser = (userId) => del(`/blocks/${userId}`);

export const getBlockedUsers = () => get('/blocks');

// targetType: 'post' | 'comment' | 'user'
// reason: spam | harassment | hate | nudity | violence | self_harm | misinformation | other
export const reportContent = (targetType, targetId, reason, details = '') =>
  post('/reports', { target_type: targetType, target_id: targetId, reason, details });
