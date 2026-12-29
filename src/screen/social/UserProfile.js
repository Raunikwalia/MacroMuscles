import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  StyleSheet,
  Alert,
  StatusBar,
  ActivityIndicator,
  FlatList
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getCurrentUserId } from '../../api/auth';
import { getUserProfile, getUserWorkouts, followUser, unfollowUser } from '../../api/social';
import ContentActionsSheet from '../../components/ContentActionsSheet';

import { useTheme } from '../../theme/ThemeContext';
// Button label and style for each friendship state
const RELATIONSHIP_BUTTON = {
  none: { label: 'Add Friend', active: false },
  outgoing: { label: 'Requested', active: true },
  incoming: { label: 'Accept Request', active: false },
  friends: { label: 'Friends', active: true }
};

export default function UserProfile({ route, navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { userId: profileUserId } = route.params;
  const [currentUserId, setCurrentUserId] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [workouts, setWorkouts] = useState([]);
  const [achievements, setAchievements] = useState([]);
  const [relationship, setRelationship] = useState('none');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('workouts');
  const [actionTarget, setActionTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadUserData();
  }, []);

  const loadUserData = async () => {
    try {
      const currentId = await getCurrentUserId();
      setCurrentUserId(currentId);
      const profileData = await getUserProfile(profileUserId);
      setUserProfile(profileData);
      setRelationship(profileData.relationship || 'none');
      setAchievements(profileData.achievements || []);
      setWorkouts(await getUserWorkouts(profileUserId).catch(() => []));
    } catch (error) {
      Alert.alert('Profile unavailable', error?.message === 'User not found'
        ? 'This profile is not available.'
        : 'Failed to load this profile. Please try again.');
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  };

  const updateFriendsCount = (delta) =>
    setUserProfile((prev) => (prev ? { ...prev, friendsCount: Math.max((prev.friendsCount || 0) + delta, 0) } : prev));

  const removeConnection = async (message) => {
    try {
      setBusy(true);
      await unfollowUser(currentUserId, profileUserId);
      if (relationship === 'friends') {
        updateFriendsCount(-1);
        setWorkouts([]);
      }
      setRelationship('none');
      if (message) Alert.alert('Done', message);
    } catch (error) {
      Alert.alert('Error', error?.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const handleFollow = async () => {
    const name = userProfile?.name || 'this user';
    if (relationship === 'friends') {
      Alert.alert(`Remove ${name}?`, "You'll no longer see each other's friends-only posts.", [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove Friend', style: 'destructive', onPress: () => removeConnection() }
      ]);
      return;
    }
    if (relationship === 'outgoing') {
      Alert.alert('Cancel friend request?', '', [
        { text: 'Keep', style: 'cancel' },
        { text: 'Cancel Request', style: 'destructive', onPress: () => removeConnection() }
      ]);
      return;
    }
    try {
      setBusy(true);
      const res = await followUser(currentUserId, profileUserId);
      const next = res?.relationship || 'outgoing';
      setRelationship(next);
      if (next === 'friends') {
        updateFriendsCount(1);
        setWorkouts(await getUserWorkouts(profileUserId).catch(() => []));
      }
    } catch (error) {
      Alert.alert('Error', error?.message || 'Failed to send friend request');
    } finally {
      setBusy(false);
    }
  };

  const renderWorkoutItem = ({ item }) => (
    <View style={styles.workoutItem}>
      <View style={styles.workoutHeader}>
        <Text style={styles.workoutType}>{item.workout_type || item.type}</Text>
        <Text style={styles.workoutDate}>
          {new Date(item.completed_at || item.date).toLocaleDateString()}
        </Text>
      </View>
      <View style={styles.workoutStats}>
        <View style={styles.workoutStatItem}>
          <Ionicons name="time-outline" size={16} color={colors.textSecondary} />
          <Text style={styles.statText}>{item.duration || 0} min</Text>
        </View>
        <View style={styles.workoutStatItem}>
          <Ionicons name="flame-outline" size={16} color={colors.textSecondary} />
          <Text style={styles.statText}>{item.calories_burned || item.calories || 0} cal</Text>
        </View>
      </View>
    </View>
  );

  const renderAchievementItem = ({ item }) => (
    <View style={styles.achievementItem}>
      <View style={[styles.achievementIcon, item.color && { backgroundColor: item.color + '22' }]}>
        <Ionicons name={item.icon || 'trophy'} size={24} color={item.color || '#E53935'} />
      </View>
      <View style={styles.achievementContent}>
        <Text style={styles.achievementTitle}>{item.name || item.title}</Text>
        <Text style={styles.achievementDescription}>{item.description}</Text>
      </View>
    </View>
  );

  const button = RELATIONSHIP_BUTTON[relationship] || RELATIONSHIP_BUTTON.none;
  const isSelf = String(profileUserId) === String(currentUserId);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#E53935" />
        <Text style={styles.loadingText}>Loading profile...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.surface} />
      
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Profile</Text>
        {!isSelf ? (
          <TouchableOpacity
            accessibilityLabel="Profile options"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            onPress={() => setActionTarget({ type: 'user', id: profileUserId, userId: profileUserId, userName: userProfile?.name })}
          >
            <Ionicons name="ellipsis-horizontal" size={24} color={colors.text} />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 24 }} />
        )}
      </View>

      <View style={styles.content}>
        {/* Profile Header */}
        <View style={styles.profileHeader}>
          <View style={styles.avatarContainer}>
            {userProfile?.profileImage ? (
              <Image source={{ uri: userProfile.profileImage }} style={[styles.avatar, { overflow: 'hidden' }]} />
            ) : (
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{userProfile?.name?.charAt(0)?.toUpperCase() || 'U'}</Text>
              </View>
            )}
            {!isSelf && (
              <TouchableOpacity 
                style={[styles.followButton, button.active && styles.followingButton]}
                onPress={handleFollow}
                disabled={busy}
              >
                <Text style={[styles.followButtonText, button.active && styles.followingButtonText]}>
                  {button.label}
                </Text>
              </TouchableOpacity>
            )}
          </View>
          
          <Text style={styles.userName}>{userProfile?.name}</Text>
          <Text style={styles.userBio}>{userProfile?.bio}</Text>
          
          <View style={styles.statsContainer}>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{userProfile?.workoutsCount || 0}</Text>
              <Text style={styles.statLabel}>Workouts</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{userProfile?.friendsCount || 0}</Text>
              <Text style={styles.statLabel}>Friends</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{userProfile?.stats?.longest_streak || 0}</Text>
              <Text style={styles.statLabel}>Best Streak</Text>
            </View>
          </View>
        </View>

        {/* Tabs */}
        <View style={styles.tabContainer}>
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'workouts' && styles.activeTab]}
            onPress={() => setActiveTab('workouts')}
          >
            <Text style={[styles.tabText, activeTab === 'workouts' && styles.activeTabText]}>
              Workouts
            </Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'achievements' && styles.activeTab]}
            onPress={() => setActiveTab('achievements')}
          >
            <Text style={[styles.tabText, activeTab === 'achievements' && styles.activeTabText]}>
              Achievements
            </Text>
          </TouchableOpacity>
        </View>

        {/* Content */}
        {activeTab === 'workouts' && (
          <FlatList
            data={workouts}
            renderItem={renderWorkoutItem}
            keyExtractor={item => (item.id || item._id || Math.random()).toString()}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="fitness-outline" size={64} color={colors.textTertiary} />
                <Text style={styles.emptyText}>
                  {isSelf || relationship === 'friends'
                    ? 'No workouts yet'
                    : `Add ${userProfile?.name || 'them'} as a friend to see their workouts`}
                </Text>
              </View>
            }
          />
        )}

        {activeTab === 'achievements' && (
          <FlatList
            data={achievements}
            renderItem={renderAchievementItem}
            keyExtractor={item => (item.id || item._id || Math.random()).toString()}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="trophy-outline" size={64} color={colors.textTertiary} />
                <Text style={styles.emptyText}>No achievements yet</Text>
              </View>
            }
          />
        )}
      </View>
      <ContentActionsSheet
        visible={!!actionTarget}
        target={actionTarget}
        onClose={() => setActionTarget(null)}
        onBlocked={() => navigation.goBack()}
      />
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: colors.textSecondary,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.text,
  },
  content: {
    flex: 1,
  },
  profileHeader: {
    alignItems: 'center',
    padding: 20,
    backgroundColor: colors.background,
  },
  avatarContainer: {
    alignItems: 'center',
    marginBottom: 15,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#E53935',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  avatarText: {
    color: '#fff',
    fontSize: 36,
    fontWeight: 'bold',
  },
  followButton: {
    backgroundColor: '#E53935',
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
  },
  followingButton: {
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: '#E53935',
  },
  followButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  followingButtonText: {
    color: '#E53935',
  },
  userName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 5,
  },
  userBio: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 22,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
  },
  statItem: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.text,
  },
  statLabel: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 2,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tab: {
    flex: 1,
    paddingVertical: 15,
    alignItems: 'center',
  },
  activeTab: {
    borderBottomWidth: 2,
    borderBottomColor: '#E53935',
  },
  tabText: {
    fontSize: 16,
    color: colors.textSecondary,
  },
  activeTabText: {
    color: '#E53935',
    fontWeight: 'bold',
  },
  workoutItem: {
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: 15,
    marginHorizontal: 15,
    marginBottom: 10,
  },
  workoutHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  workoutType: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.text,
  },
  workoutDate: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  workoutStats: {
    flexDirection: 'row',
  },
  workoutStatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 15,
  },
  statText: {
    marginLeft: 5,
    fontSize: 14,
    color: colors.textSecondary,
  },
  achievementItem: {
    flexDirection: 'row',
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: 15,
    marginHorizontal: 15,
    marginBottom: 10,
    alignItems: 'center',
  },
  achievementIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  achievementContent: {
    flex: 1,
  },
  achievementTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 4,
  },
  achievementDescription: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 4,
  },
  achievementDate: {
    fontSize: 12,
    color: colors.textTertiary,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 16,
    color: colors.textSecondary,
    marginTop: 10,
  },
});
