import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  StyleSheet,
  Alert,
  StatusBar
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { 
  searchUsers, 
  sendFriendRequest, 
  getFriendRequests, 
  respondToFriendRequest,
  getFriends 
} from '../../api/social';
import { getCurrentUserId } from '../../api/auth';

import { useTheme } from '../../theme/ThemeContext';
export default function Friends({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [userId, setUserId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [friends, setFriends] = useState([]);
  const [friendRequests, setFriendRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [activeTab, setActiveTab] = useState('friends'); // 'friends', 'requests', 'search'
  const [recentSearches, setRecentSearches] = useState([]);
  const searchTimer = useRef(null);

  useEffect(() => () => clearTimeout(searchTimer.current), []);

  useEffect(() => {
    loadUserData();
  }, []);

  const loadUserData = async () => {
    try {
      const id = await getCurrentUserId();
      setUserId(id);
      if (id) {
        await Promise.all([
          loadFriends(id),
          loadFriendRequests(id)
        ]);
      }
    } catch (error) {
    } finally {
      setLoading(false);
    }
  };

  const loadFriends = async (id) => {
    try {
      const friendsData = await getFriends(id);
      setFriends(friendsData);
    } catch (error) {
      Alert.alert('Error', 'Failed to load friends');
    }
  };

  const loadFriendRequests = async (id) => {
    try {
      const requestsData = await getFriendRequests(id);
      setFriendRequests(requestsData);
    } catch (error) {
      Alert.alert('Error', 'Failed to load friend requests');
    }
  };

  const handleSearch = async (queryArg, { quiet = false } = {}) => {
    const query = (typeof queryArg === 'string' ? queryArg : searchQuery).trim();
    if (query.length < 2) return;
    
    try {
      setSearching(true);
      const results = await searchUsers(query);
      
      // Filter out current user from results and handle MongoDB _id
      const filteredResults = results.filter(user => user._id !== userId && user.id !== userId);
      
      setSearchResults(filteredResults);
      setActiveTab('search');
      if (!quiet) addToRecentSearches(query);
    } catch (error) {
      if (!quiet) Alert.alert('Search Error', error.message || 'Failed to search users');
    } finally {
      setSearching(false);
    }
  };

  // Real-time search with debouncing
  const handleSearchChange = (text) => {
    setSearchQuery(text);
    clearTimeout(searchTimer.current);
    if (text.trim().length >= 2) {
      // Debounce: search 400ms after the user stops typing
      searchTimer.current = setTimeout(() => handleSearch(text, { quiet: true }), 400);
    } else {
      setSearchResults([]);
      setActiveTab('friends');
    }
  };

  // Add search to recent searches
  const addToRecentSearches = (query) => {
    if (query.trim()) {
      setRecentSearches(prev => {
        const filtered = prev.filter(item => item !== query);
        return [query, ...filtered].slice(0, 5); // Keep only 5 recent searches
      });
    }
  };

  // Handle recent search selection
  const handleRecentSearch = (query) => {
    setSearchQuery(query);
    handleSearch(query);
  };

  const handleSendFriendRequest = async (friendId) => {
    try {
      const result = await sendFriendRequest(userId, friendId);
      
      Alert.alert('Success', 'Friend request sent successfully');
      
      // Update search results to show pending status
      const updatedResults = searchResults.map(user => {
        const userId = user._id || user.id;
        if (userId === friendId) {
          return { ...user, requestSent: true };
        }
        return user;
      });
      setSearchResults(updatedResults);
    } catch (error) {
      Alert.alert('Error', error.message || 'Failed to send friend request');
    }
  };

  const handleRespondToRequest = async (requestId, status) => {
    try {
      await respondToFriendRequest(requestId, status);
      
      // Update UI
      if (status === 'accepted') {
        // Refresh friends list
        loadFriends(userId);
      }
      
      // Remove request from list
      const updatedRequests = friendRequests.filter(req => req.id !== requestId);
      setFriendRequests(updatedRequests);
      
      Alert.alert('Success', `Friend request ${status}`);
    } catch (error) {
      Alert.alert('Error', `Failed to ${status} friend request`);
    }
  };

  const renderFriendItem = ({ item }) => {
    const userId = item._id || item.id;
    return (
      <View style={styles.userCard}>
        <View style={styles.userInfo}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(item.name || '?').charAt(0)}</Text>
          </View>
          <View>
            <Text style={styles.userName}>{item.name}</Text>
            <Text style={styles.userEmail}>Friend</Text>
          </View>
        </View>
        
        <TouchableOpacity 
          style={styles.actionButton}
          onPress={() => navigation.navigate('UserProfile', { userId: userId })}
        >
          <Ionicons name="person" size={20} color="#E53935" />
          <Text style={[styles.actionText, { color: '#E53935' }]}>Profile</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderRequestItem = ({ item }) => {
    const userId = item._id || item.id;
    return (
      <View style={styles.userCard}>
        <View style={styles.userInfo}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(item.name || '?').charAt(0)}</Text>
          </View>
          <View>
            <Text style={styles.userName}>{item.name}</Text>
            <Text style={styles.userEmail}>Wants to be your friend</Text>
          </View>
        </View>
        
        <View style={styles.requestActions}>
          <TouchableOpacity 
            style={[styles.requestButton, styles.acceptButton]}
            onPress={() => handleRespondToRequest(userId, 'accepted')}
          >
            <Text style={styles.requestButtonText}>Accept</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.requestButton, styles.rejectButton]}
            onPress={() => handleRespondToRequest(userId, 'rejected')}
          >
            <Text style={[styles.requestButtonText, { color: '#e74c3c' }]}>Decline</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderSearchResultItem = ({ item }) => {
    const userId = item._id || item.id;
    
    // Check if this user is already a friend
    const isFriend = friends.some(friend => (friend._id || friend.id) === userId);
    // Check if request is already sent (from updated search results)
    const requestSent = item.requestSent;
    
    return (
      <View style={styles.userCard}>
        <View style={styles.userInfo}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(item.name || '?').charAt(0)}</Text>
          </View>
          <View>
            <Text style={styles.userName}>{item.name}</Text>
            <Text style={styles.userEmail}>MacroMuscles member</Text>
          </View>
        </View>
        
        {isFriend ? (
          <View style={styles.friendStatus}>
            <Ionicons name="checkmark-circle" size={20} color="#44bd32" />
            <Text style={{ color: '#44bd32', marginLeft: 5 }}>Friend</Text>
          </View>
        ) : requestSent ? (
          <View style={styles.friendStatus}>
            <Ionicons name="time" size={20} color="#f39c12" />
            <Text style={{ color: '#f39c12', marginLeft: 5 }}>Pending</Text>
          </View>
        ) : (
          <TouchableOpacity 
            style={styles.addButton}
            onPress={() => handleSendFriendRequest(userId)}
          >
            <Ionicons name="person-add" size={20} color="#fff" />
            <Text style={styles.addButtonText}>Add</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderEmptyList = (message) => (
    <View style={styles.emptyContainer}>
      <Ionicons name="people-outline" size={64} color={colors.textTertiary} />
      <Text style={styles.emptyText}>{message}</Text>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#E53935" />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.surface} />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Friends</Text>
      </View>
      <View style={styles.contentContainer}>
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search for friends... (min 2 characters)"
          placeholderTextColor={colors.inputPlaceholder}
          value={searchQuery}
          onChangeText={handleSearchChange}
          onSubmitEditing={handleSearch}
          returnKeyType="search"
        />
        <TouchableOpacity 
          style={styles.searchButton}
          onPress={handleSearch}
          disabled={searching || !searchQuery.trim()}
        >
          {searching ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Ionicons name="search" size={20} color="#fff" />
          )}
        </TouchableOpacity>
      </View>
      
      <View style={styles.tabContainer}>
        <TouchableOpacity 
          style={[
            styles.tab, 
            activeTab === 'friends' && styles.activeTab
          ]}
          onPress={() => setActiveTab('friends')}
        >
          <Text style={[
            styles.tabText,
            activeTab === 'friends' && styles.activeTabText
          ]}>Friends</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[
            styles.tab, 
            activeTab === 'requests' && styles.activeTab
          ]}
          onPress={() => setActiveTab('requests')}
        >
          <Text style={[
            styles.tabText,
            activeTab === 'requests' && styles.activeTabText
          ]}>Requests {friendRequests.length > 0 && `(${friendRequests.length})`}</Text>
        </TouchableOpacity>
        
        {searchResults.length > 0 && (
          <TouchableOpacity 
            style={[
              styles.tab, 
              activeTab === 'search' && styles.activeTab
            ]}
            onPress={() => setActiveTab('search')}
          >
            <Text style={[
              styles.tabText,
              activeTab === 'search' && styles.activeTabText
            ]}>Results ({searchResults.length})</Text>
          </TouchableOpacity>
        )}
      </View>
      
      {activeTab === 'friends' && (
        <FlatList
          data={friends}
          renderItem={renderFriendItem}
          keyExtractor={item => (item._id || item.id).toString()}
          contentContainerStyle={styles.list}
          ListEmptyComponent={() => renderEmptyList("You don't have any friends yet")}
        />
      )}
      
      {activeTab === 'requests' && (
        <FlatList
          data={friendRequests}
          renderItem={renderRequestItem}
          keyExtractor={item => (item._id || item.id).toString()}
          contentContainerStyle={styles.list}
          ListEmptyComponent={() => renderEmptyList("No pending friend requests")}
        />
      )}
      
      {activeTab === 'search' && (
        <FlatList
          data={searchResults}
          renderItem={renderSearchResultItem}
          keyExtractor={item => (item._id || item.id).toString()}
          contentContainerStyle={styles.list}
          ListEmptyComponent={() => renderEmptyList("No users found")}
        />
      )}
      
      {activeTab === 'friends' && friends.length === 0 && searchQuery.trim().length === 0 && (
        <View style={styles.discoverContainer}>
          <Text style={styles.discoverTitle}>Discover People</Text>
          <Text style={styles.discoverText}>
            Start by searching for friends using their name or email address.
          </Text>
          <View style={styles.searchHint}>
            <Ionicons name="search" size={20} color="#E53935" />
            <Text style={styles.searchHintText}>Type at least 2 characters to search</Text>
          </View>
          
          {recentSearches.length > 0 && (
            <View style={styles.recentSearchesContainer}>
              <Text style={styles.recentSearchesTitle}>Recent Searches</Text>
              <View style={styles.recentSearchesList}>
                {recentSearches.map((query, index) => (
                  <TouchableOpacity
                    key={index}
                    style={styles.recentSearchItem}
                    onPress={() => handleRecentSearch(query)}
                  >
                    <Ionicons name="time-outline" size={16} color={colors.textSecondary} />
                    <Text style={styles.recentSearchText}>{query}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
        </View>
      )}
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  contentContainer: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingHorizontal: 15,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.text,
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
  searchContainer: {
    flexDirection: 'row',
    padding: 15,
    backgroundColor: colors.surface,
  },
  searchInput: {
    flex: 1,
    height: 46,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 23,
    paddingHorizontal: 15,
    fontSize: 16,
  },
  searchButton: {
    width: 46,
    height: 46,
    backgroundColor: '#E53935',
    borderRadius: 23,
    marginLeft: 10,
    justifyContent: 'center',
    alignItems: 'center',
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
  list: {
    flexGrow: 1,
    padding: 15,
  },
  userCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#E53935',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  avatarText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  userName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.text,
  },
  userEmail: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 2,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  actionText: {
    marginLeft: 5,
    fontSize: 14,
  },
  requestActions: {
    flexDirection: 'row',
  },
  requestButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 5,
    marginLeft: 5,
  },
  acceptButton: {
    backgroundColor: '#44bd32',
  },
  rejectButton: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: '#E53935',
  },
  requestButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E53935',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 5,
  },
  addButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    marginLeft: 5,
  },
  friendStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 30,
  },
  emptyText: {
    fontSize: 16,
    color: colors.textSecondary,
    marginTop: 10,
    textAlign: 'center',
  },
  discoverContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 30,
    paddingVertical: 40,
  },
  discoverTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 15,
    textAlign: 'center',
  },
  discoverText: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 25,
  },
  searchHint: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: '#E53935',
  },
  searchHintText: {
    marginLeft: 10,
    fontSize: 14,
    color: '#E53935',
    fontWeight: '500',
  },
  recentSearchesContainer: {
    marginTop: 30,
    width: '100%',
  },
  recentSearchesTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 15,
    textAlign: 'center',
  },
  recentSearchesList: {
    alignItems: 'center',
  },
  recentSearchItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 20,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
    minWidth: 200,
  },
  recentSearchText: {
    marginLeft: 10,
    fontSize: 14,
    color: colors.text,
  },
});