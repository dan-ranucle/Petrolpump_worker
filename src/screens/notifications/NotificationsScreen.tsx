import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { Bell, CheckCheck, X } from 'lucide-react-native';
import { Header } from '../../components/common/Header';
import { useNotifications } from '../../context/NotificationContext';
import { AppNotification } from '../../services/notifications/notificationService';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';

const formatTime = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleString();
};

export const NotificationsScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const selectedIdParam = route.params?.selectedNotificationId as string | undefined;

  const { notifications, unreadCount, loading, refreshNotifications, markAsRead, markAllAsRead } =
    useNotifications();
  const [selected, setSelected] = useState<AppNotification | null>(null);

  useFocusEffect(
    useCallback(() => {
      void refreshNotifications();
    }, [refreshNotifications]),
  );

  useEffect(() => {
    if (!selectedIdParam || notifications.length === 0) return;
    const match = notifications.find((n) => n.id === selectedIdParam);
    if (match) {
      setSelected(match);
      if (!match.read) void markAsRead(match.id);
    }
  }, [selectedIdParam, notifications, markAsRead]);

  const handlePress = (item: AppNotification) => {
    if (!item.read) {
      void markAsRead(item.id);
    }
    setSelected(item);
  };

  return (
    <View style={styles.container}>
      <Header
        title="Notifications"
        showBack
        onBackPress={() => navigation.goBack()}
        rightAction={
          unreadCount > 0 ? (
            <TouchableOpacity onPress={() => void markAllAsRead()} style={styles.markAllBtn}>
              <CheckCheck size={16} color="#FFFFFF" />
              <Text style={styles.markAllText}>Read all</Text>
            </TouchableOpacity>
          ) : undefined
        }
      />

      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        contentContainerStyle={notifications.length === 0 ? styles.emptyContainer : styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void refreshNotifications()}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[styles.card, !item.read && styles.unreadCard]}
            activeOpacity={0.75}
            onPress={() => handlePress(item)}
          >
            <View style={styles.row}>
              <Text style={styles.title} numberOfLines={2}>
                {item.title}
              </Text>
              {!item.read && <View style={styles.dot} />}
            </View>
            <Text style={styles.body}>{item.body}</Text>
            <Text style={styles.time}>{formatTime(item.receivedAt)}</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Bell size={36} color="#64748B" />
            <Text style={styles.emptyTitle}>No notifications yet</Text>
            <Text style={styles.emptySub}>Shift updates and admin alerts will appear here.</Text>
          </View>
        }
      />

      <Modal
        visible={!!selected}
        transparent
        animationType="fade"
        onRequestClose={() => setSelected(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} numberOfLines={2}>
                {selected?.title}
              </Text>
              <TouchableOpacity onPress={() => setSelected(null)} hitSlop={8}>
                <X size={20} color="#475569" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalTime}>
              {selected ? formatTime(selected.receivedAt) : ''}
            </Text>
            <Text style={styles.modalBody}>{selected?.body}</Text>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  markAllText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  listContent: {
    padding: spacing.md,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  unreadCard: {
    borderColor: colors.accent,
    backgroundColor: '#F0F9FD',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  body: {
    marginTop: 4,
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
  },
  time: {
    marginTop: 8,
    fontSize: 11,
    color: '#94A3B8',
  },
  emptyBox: {
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  emptySub: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(5, 35, 51, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  modalTime: {
    marginTop: 4,
    fontSize: 11,
    color: '#94A3B8',
  },
  modalBody: {
    marginTop: 12,
    fontSize: 14,
    color: '#334155',
    lineHeight: 20,
  },
});

export default NotificationsScreen;
