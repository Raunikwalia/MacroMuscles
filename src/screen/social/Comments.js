import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Animated
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getWorkoutComments, commentOnWorkout, likeComment, unlikeComment } from '../../api/social';
import { getCurrentUserId } from '../../api/auth';
import ContentActionsSheet from '../../components/ContentActionsSheet';

import { useTheme } from '../../theme/ThemeContext';
export default function Comments({ route, navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { sharedWorkoutId } = route.params;
  const [userId, setUserId] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [replyingTo, setReplyingTo] = useState(null);
  const [actionTarget, setActionTarget] = useState(null);
  const flatListRef = useRef(null);
  const heartAnimation = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    loadUserData();
  }, []);

  const loadUserData = async () => {
    try {
      const id = await getCurrentUserId();
      setUserId(id);
      if (id) {
        loadComments();
      }
    } catch (error) {}
  };

  const loadComments = async () => {
    try {
      const commentsData = await getWorkoutComments(sharedWorkoutId);
      setComments(commentsData);
    } catch (error) {
      Alert.alert('Error', error?.message || 'Failed to load comments');
    } finally {
      setLoading(false);
    }
  };

  const handleAddComment = async () => {
    if (!commentText.trim()) return;
    
    try {
      setSending(true);
      await commentOnWorkout(userId, sharedWorkoutId, commentText.trim(), replyingTo?.id || null);
      
      // Refresh comments
      const newComments = await getWorkoutComments(sharedWorkoutId);
      setComments(newComments);
      
      // Clear input and reply state
      setCommentText('');
      setReplyingTo(null);
      
      // Scroll to bottom
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    } catch (error) {
      Alert.alert('Error', error.message || 'Failed to add comment');
    } finally {
      setSending(false);
    }
  };

  const handleLikeComment = async (commentId, isLiked) => {
    try {
      if (isLiked) {
        await unlikeComment(userId, commentId);
      } else {
        await likeComment(userId, commentId);
        
        // Heart animation
        Animated.sequence([
          Animated.timing(heartAnimation, {
            toValue: 1.3,
            duration: 150,
            useNativeDriver: true,
          }),
          Animated.timing(heartAnimation, {
            toValue: 1,
            duration: 150,
            useNativeDriver: true,
          }),
        ]).start();
      }
      
      // Update local state
      setComments(prevComments => 
        prevComments.map(comment => 
          comment.id === commentId 
            ? { 
                ...comment, 
                isLiked: !isLiked,
                likesCount: isLiked ? comment.likesCount - 1 : comment.likesCount + 1
              }
            : comment
        )
      );
    } catch (error) {}
  };

  const handleReply = (comment) => {
    setReplyingTo(comment);
    setCommentText(`@${comment.user_name} `);
  };

  const cancelReply = () => {
    setReplyingTo(null);
    setCommentText('');
  };

  const renderCommentItem = ({ item }) => {
    const formattedDate = new Date(item.created_at).toLocaleString();
    const timeAgo = getTimeAgo(new Date(item.created_at));
    const isCurrentUser = userId === item.user_id;
    const isLiked = item.isLiked || false;
    const likesCount = item.likesCount || 0;
    
    return (
      <View style={[
        styles.commentBubble,
        isCurrentUser ? styles.currentUserBubble : styles.otherUserBubble
      ]}>
        <View style={styles.commentHeader}>
          <View style={styles.userInfo}>
            <Text style={styles.userName}>{item.user_name}</Text>
            <Text style={styles.commentDate}>{timeAgo}</Text>
          </View>
          <TouchableOpacity 
            style={styles.moreButton}
            accessibilityLabel="Comment options"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            onPress={() => setActionTarget({
              type: 'comment',
              id: item.id,
              userId: item.user_id,
              userName: item.user_name,
              isOwn: item.is_own || isCurrentUser,
              canDelete: item.can_delete
            })}
          >
            <Ionicons name="ellipsis-horizontal" size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
        
        {item.replyTo && (
          <View style={styles.replyIndicator}>
            <Ionicons name="return-up-left" size={14} color={colors.textSecondary} />
            <Text style={styles.replyText}>Replying to {item.replyTo.user_name}</Text>
          </View>
        )}
        
        <Text style={styles.commentText}>{item.comment || item.text}</Text>
        
        <View style={styles.commentActions}>
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => handleLikeComment(item.id, isLiked)}
          >
            <Animated.View style={{ transform: [{ scale: heartAnimation }] }}>
              <Ionicons 
                name={isLiked ? "heart" : "heart-outline"} 
                size={16} 
                color={isLiked ? "#e91e63" : "#666"} 
              />
            </Animated.View>
            {likesCount > 0 && (
              <Text style={[styles.actionText, isLiked && styles.likedText]}>
                {likesCount}
              </Text>
            )}
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => handleReply(item)}
          >
            <Ionicons name="chatbubble-outline" size={16} color={colors.textSecondary} />
            <Text style={styles.actionText}>Reply</Text>
          </TouchableOpacity>
        </View>
        
      </View>
    );
  };

  const getTimeAgo = (date) => {
    const now = new Date();
    const diffInSeconds = Math.floor((now - date) / 1000);
    
    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`;
    return date.toLocaleDateString();
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
    <KeyboardAvoidingView 
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Comments</Text>
        <View style={{ width: 40 }} />
      </View>
      
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#E53935" />
          <Text style={styles.loadingText}>Loading comments...</Text>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={comments}
          renderItem={renderCommentItem}
          keyExtractor={item => (item.id || item._id || Math.random()).toString()}
          contentContainerStyle={styles.commentsList}
          inverted={false}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="chatbubble-outline" size={64} color={colors.textTertiary} />
              <Text style={styles.emptyText}>No comments yet</Text>
              <Text style={styles.emptySubtext}>Be the first to comment</Text>
            </View>
          }
        />
      )}
      
      <View style={styles.inputContainer}>
        {replyingTo && (
          <View style={styles.replyBar}>
            <View style={styles.replyInfo}>
              <Ionicons name="return-up-left" size={16} color="#E53935" />
              <Text style={styles.replyText}>Replying to {replyingTo.user_name}</Text>
            </View>
            <TouchableOpacity onPress={cancelReply}>
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        )}
        
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            placeholder={replyingTo ? `Reply to ${replyingTo.user_name}...` : "Write a comment..."}
            value={commentText}
            onChangeText={setCommentText}
            multiline
            maxLength={500}
          />
          <TouchableOpacity 
            style={[
              styles.sendButton,
              (!commentText.trim() || sending) && styles.disabledButton
            ]}
            onPress={handleAddComment}
            disabled={!commentText.trim() || sending}
          >
            {sending ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="send" size={20} color="#fff" />
            )}
          </TouchableOpacity>
        </View>
        
        <Text style={styles.characterCount}>
          {commentText.length}/500
        </Text>
      </View>
      <ContentActionsSheet
        visible={!!actionTarget}
        target={actionTarget}
        onClose={() => setActionTarget(null)}
        onDeleted={(t) => setComments((prev) => prev.filter((c) => c.id !== t.id))}
        onBlocked={(blockedId) => setComments((prev) => prev.filter((c) => String(c.user_id) !== String(blockedId)))}
        onReported={(t) => setComments((prev) => prev.filter((c) => c.id !== t.id))}
      />
    </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    paddingHorizontal: 15,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    padding: 5,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.text,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: colors.textSecondary,
  },
  commentsList: {
    padding: 15,
    flexGrow: 1,
  },
  commentBubble: {
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    maxWidth: '80%',
  },
  currentUserBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#0097e6',
  },
  otherUserBubble: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceSecondary,
  },
  commentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontWeight: 'bold',
    fontSize: 14,
    color: colors.text,
  },
  commentDate: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  moreButton: {
    padding: 4,
  },
  replyIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    paddingLeft: 8,
  },
  replyText: {
    fontSize: 12,
    color: colors.textSecondary,
    marginLeft: 4,
    fontStyle: 'italic',
  },
  commentActions: {
    flexDirection: 'row',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 16,
    paddingVertical: 4,
  },
  actionText: {
    marginLeft: 4,
    fontSize: 12,
    color: colors.textSecondary,
  },
  likedText: {
    color: '#e91e63',
    fontWeight: 'bold',
  },
  reactionsContainer: {
    flexDirection: 'row',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  reactionButton: {
    marginRight: 12,
    padding: 4,
  },
  reactionEmoji: {
    fontSize: 18,
  },
  commentText: {
    fontSize: 16,
  },
  inputContainer: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    padding: 10,
  },
  replyBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.background,
    padding: 8,
    borderRadius: 8,
    marginBottom: 8,
  },
  replyInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  input: {
    flex: 1,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 10,
    maxHeight: 100,
    minHeight: 40,
    fontSize: 16,
    marginRight: 8,
  },
  characterCount: {
    textAlign: 'right',
    fontSize: 12,
    color: colors.textTertiary,
    marginTop: 4,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E53935',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
  },
  disabledButton: {
    backgroundColor: colors.surfaceTertiary,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.textSecondary,
    marginTop: 10,
  },
  emptySubtext: {
    fontSize: 14,
    color: colors.textTertiary,
    textAlign: 'center',
    marginTop: 5,
  },
});