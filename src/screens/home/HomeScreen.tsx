/**
 * Worker Home Screen
 * Displays Worker Name, Station Branch, Today's Metric Cards,
 * Prominent "SCAN CUSTOMER QR" Hero CTA, and Recent Transactions List.
 * Top-left Worker Profile Avatar is clickable and opens the Profile screen.
 */
import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  StatusBar,
  Image,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { formatCompactCurrency, formatKNumber, formatAlwaysKCurrency, formatAlwaysKNumber, getWorkerShiftDetails } from '../../utils/formatters';
import { TransactionService } from '../../services/transactions/transactionService';
import { Transaction, TodayStats } from '../../types/transaction';
import { Icon } from '../../components/common/Icon';
import { TransactionCard } from '../../components/transaction/TransactionCard';
import { Loading } from '../../components/common/Loading';
import { AdTicker } from '../../components/common/AdTicker';
import { EmptyState } from '../../components/common/EmptyState';
import { RootStackParamList } from '../../types/navigation';

export const HomeScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const { user, refreshProfile } = useAuth();
  const { unreadCount, refreshNotifications } = useNotifications();
  const { shiftName, shiftTime } = getWorkerShiftDetails(user);

  const [stats, setStats] = useState<TodayStats>({
    transactionCount: 0,
    totalFuelAmount: 0,
    totalDiscountAmount: 0,
    totalFinalAmount: 0,
    date: new Date().toISOString(),
  });
  const [monthlyStats, setMonthlyStats] = useState<TodayStats>({
    transactionCount: 0,
    totalFuelAmount: 0,
    totalDiscountAmount: 0,
    totalFinalAmount: 0,
    date: new Date().toISOString(),
  });
  const [yearlyStats, setYearlyStats] = useState<TodayStats>({
    transactionCount: 0,
    totalFuelAmount: 0,
    totalDiscountAmount: 0,
    totalFinalAmount: 0,
    date: new Date().toISOString(),
  });

  const [summaryPeriod, setSummaryPeriod] = useState<'TODAY' | 'MONTHLY' | 'YEARLY'>('TODAY');

  const activeStats =
    summaryPeriod === 'TODAY' ? stats :
      summaryPeriod === 'MONTHLY' ? monthlyStats :
        yearlyStats;

  const [recentTransactions, setRecentTransactions] = useState<{
    TODAY: Transaction[];
    MONTHLY: Transaction[];
    YEARLY: Transaction[];
  }>({ TODAY: [], MONTHLY: [], YEARLY: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboardData = async () => {
    try {
      const [, todayStats, monthStats, yearStats, txToday, txMonth, txYear] = await Promise.all([
        refreshProfile(),
        TransactionService.getTodaySummary(),
        TransactionService.getMonthlySummary(),
        TransactionService.getYearlySummary(),
        TransactionService.getTransactions({ filterType: 'TODAY', limit: 4 }),
        TransactionService.getTransactions({ filterType: 'THIS_MONTH', limit: 4 }),
        TransactionService.getTransactions({ filterType: 'THIS_YEAR', limit: 4 }),
      ]);
      setStats(todayStats);
      setMonthlyStats(monthStats);
      setYearlyStats(yearStats);
      setRecentTransactions({
        TODAY: txToday.transactions,
        MONTHLY: txMonth.transactions,
        YEARLY: txYear.transactions,
      });
    } catch (error) {
      console.warn('Failed to load dashboard data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadDashboardData();
      void refreshNotifications();
    }, [refreshNotifications])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadDashboardData();
  };

  const handleOpenProfile = () => {
    navigation.navigate('Profile');
  };

  const getInitials = (name?: string) => {
    if (!name) return 'W';
    return name
      .split(' ')
      .map(n => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primaryDark} />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
      >
        {/* Top Worker Profile & Branch Bar */}
        <View style={[styles.headerHero, { paddingTop: Math.max(insets.top + spacing.md, spacing.lg) }]}>
          <View style={styles.workerMeta}>
            {/* Clickable Profile Avatar Button */}
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={handleOpenProfile}
              style={styles.avatarTouchable}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityRole="button"
              accessibilityLabel="Open Worker Profile"
              accessibilityHint="Navigates to your profile settings and details"
            >
              <View style={styles.avatarCircle}>
                <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 20 }}>
                  {getInitials(user?.fullName)}
                </Text>
              </View>
            </TouchableOpacity>

            <View style={styles.workerTexts}>
              <View style={styles.greetingRow}>
                <Text style={[typography.caption, styles.shiftText]}>
                  {shiftName
                    ? `${shiftName.toUpperCase()}${/shift$/i.test(shiftName) ? '' : ' SHIFT'}`
                    : 'ON DUTY SHIFT'}
                </Text>
                <View style={styles.liveDot} />
              </View>
              <Text style={[typography.h2, styles.workerName]} numberOfLines={1}>
                {user?.fullName || 'Worker Attendant'}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.notifBellBtn}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('Notifications')}
              accessibilityRole="button"
              accessibilityLabel="Open Notifications"
            >
              <Bell size={22} color="#FFFFFF" />
              {unreadCount > 0 && (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          {/* Assigned Shift & Shift Timing Bar (fetched via /worker-app/profile) */}
          <View style={styles.shiftInfoBar}>
            <View style={styles.shiftInfoItemCompact}>
              <View style={styles.shiftInfoIconWrap}>
                <Icon name="flash-on" size={14} color={colors.accent} />
              </View>
              <View>
                <Text style={[typography.caption, styles.shiftInfoLabel]}>SHIFT</Text>
                <Text style={[typography.bodySmall, styles.shiftInfoValue]}>
                  {shiftName || 'Not Assigned'}
                </Text>
              </View>
            </View>

            <View style={styles.shiftInfoDivider} />

            <View style={styles.shiftInfoItemTiming}>
              <View style={styles.shiftInfoIconWrap}>
                <Icon name="clock" size={14} color={colors.accent} />
              </View>
              <View style={styles.shiftInfoTexts}>
                <Text style={[typography.caption, styles.shiftInfoLabel]}>SHIFT TIMING</Text>
                <Text style={[typography.bodySmall, styles.shiftInfoValue]}>
                  {shiftTime || 'Not Assigned'}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Prominent Hero SCAN CUSTOMER QR Button */}
        <View style={styles.scanHeroContainer}>
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => navigation.navigate('QRScanner')}
            style={styles.scanHeroButton}
            accessibilityRole="button"
            accessibilityLabel="Scan Customer QR"
          >
            <View style={styles.scanHeroIconContainer}>
              <Icon name="qr-scan" size={36} color={colors.primaryDark} />
            </View>
            <View style={styles.scanHeroContent}>
              <Text style={[typography.h3, styles.scanHeroTitle]}>
                SCAN CUSTOMER QR
              </Text>
              <Text style={[typography.bodySmall, styles.scanHeroSubtitle]}>
                Scan Qr code calculate group discount
              </Text>
            </View>
            <View style={styles.scanHeroArrow}>
              <Icon name="arrow-right" size={20} color={colors.primaryDark} />
            </View>
          </TouchableOpacity>
        </View>

        {/* Summary Toggle Tabs */}
        <View style={styles.tabContainer}>
          {(['TODAY', 'MONTHLY', 'YEARLY'] as const).map(period => {
            const isActive = summaryPeriod === period;
            return (
              <TouchableOpacity
                key={period}
                onPress={() => setSummaryPeriod(period)}
                style={[styles.tabButton, isActive && styles.tabButtonActive]}
              >
                <Text
                  style={[
                    styles.tabText,
                    isActive && styles.tabTextActive,
                  ]}
                >
                  {period === 'TODAY' ? 'Today' : period === 'MONTHLY' ? 'This Month' : 'This Year'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Selected Summary Stats Grid */}
        <View style={styles.statsGrid}>
          {/* Transactions Count */}
          <View style={[styles.statCard, styles.statCardNavy]}>
            <View style={styles.statIconBadge}>
              <Icon name="history" size={16} color={colors.cyan} />
            </View>
            <Text style={[typography.h2, styles.statNumber, { fontSize: 22 }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatKNumber(activeStats.transactionCount)}
            </Text>
            <Text style={[typography.caption, styles.statLabel]} numberOfLines={1} adjustsFontSizeToFit>
              {/* Transactions */} Scan Count
            </Text>
          </View>

          {/* Total Fuel Amount */}
          <View style={[styles.statCard, styles.statCardWhite]}>
            <View style={[styles.statIconBadge, { backgroundColor: colors.borderLight }]}>
              <Icon name="fuel" size={16} color={colors.primary} />
            </View>
            <Text style={[typography.h2, styles.statNumberDark, { fontSize: 22 }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatAlwaysKNumber(activeStats.totalFuelAmount)}
            </Text>

            <Text style={[typography.caption, styles.statLabelDark]} numberOfLines={1} adjustsFontSizeToFit>
              Fuel Dispensed
            </Text>
          </View>

          {/* Total Discount Amount */}
          <View style={[styles.statCard, styles.statCardGold]}>
            <View style={[styles.statIconBadge, { backgroundColor: colors.accentLight }]}>
              <Icon name="rupee" size={16} color={colors.accentDark} />
            </View>
            <Text style={[typography.h2, styles.statNumberGold, { fontSize: 22 }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatCompactCurrency(activeStats.totalDiscountAmount)}
            </Text>
            <Text style={[typography.caption, styles.statLabelGold]} numberOfLines={1} adjustsFontSizeToFit>
              Discounts Given
            </Text>
          </View>
        </View>

        {/* Recent Transactions List */}
        <View style={styles.recentSectionHeader}>
          <Text style={[typography.h3, styles.sectionTitle]}>Transaction History</Text>
          <TouchableOpacity
            onPress={() => (navigation as any).navigate('HistoryTab')}
            style={styles.viewAllBtn}
          >
            <Text style={[typography.buttonSmall, styles.viewAllText]}>
              View All History ›
            </Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <Loading message="Loading recent transactions..." />
        ) : recentTransactions[summaryPeriod].length > 0 ? (
          <View style={styles.txList}>
            {recentTransactions[summaryPeriod].map(tx => (
              <TransactionCard
                key={tx.id}
                transaction={tx}
                onPress={() => navigation.navigate('TransactionDetails', { transaction: tx })}
              />
            ))}
          </View>
        ) : (
          <EmptyState
            title={`No Transactions Yet ${summaryPeriod === 'TODAY' ? 'Today' : summaryPeriod === 'MONTHLY' ? 'This Month' : 'This Year'}`}
            message="Tap the SCAN button above to scan your first customer QR code and apply their group discount."
            icon="qr-scan"
            actionTitle="SCAN CUSTOMER QR"
            onActionPress={() => navigation.navigate('QRScanner')}
          />
        )}
      </ScrollView>
      <AdTicker />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingBottom: spacing.xxxl,
  },
  headerHero: {
    backgroundColor: colors.primaryDark,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl + spacing.md,
    paddingHorizontal: spacing.lg,
    borderBottomLeftRadius: borderRadius.xxl,
    borderBottomRightRadius: borderRadius.xxl,
  },
  workerMeta: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  notifBellBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
    position: 'relative',
  },
  notifBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.primaryDark,
  },
  notifBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  avatarTouchable: {
    position: 'relative',
    marginRight: spacing.md,
  },
  avatarCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 26,
    resizeMode: 'cover',
  },
  workerTexts: {
    flex: 1,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  shiftText: {
    color: colors.accent,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.success,
    marginLeft: 6,
  },
  workerName: {
    color: colors.textInverse,
  },
  shiftInfoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(10, 63, 92, 0.72)',
    borderRadius: borderRadius.lg,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.sm + 4,
    marginTop: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(66, 177, 219, 0.25)',
  },
  shiftInfoItemCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  shiftInfoItemTiming: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  shiftInfoIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(11, 150, 205, 0.18)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.xs + 2,
  },
  shiftInfoTexts: {
    flex: 1,
  },
  shiftInfoLabel: {
    color: colors.textInverseSecondary,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  shiftInfoValue: {
    color: colors.textInverse,
    fontWeight: '700',
    marginTop: 1,
  },
  shiftInfoDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    marginHorizontal: spacing.sm,
  },
  scanHeroContainer: {
    paddingHorizontal: spacing.lg,
    marginTop: -spacing.xl,
    marginBottom: spacing.lg,
  },
  scanHeroButton: {
    backgroundColor: colors.accent,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    ...shadows.glowAmber,
  },
  scanHeroIconContainer: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  scanHeroContent: {
    flex: 1,
  },
  scanHeroTitle: {
    color: colors.primaryDark,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  scanHeroSubtitle: {
    color: colors.primaryLight,
    marginTop: 2,
    fontWeight: '500',
  },
  scanHeroArrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: spacing.xs,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    marginTop: spacing.xs,
  },
  sectionTitle: {
    color: colors.textPrimary,
  },
  sectionDate: {
    color: colors.textSecondary,
  },
  tabContainer: {
    flexDirection: 'row',
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: borderRadius.md,
    padding: 4,
    marginBottom: spacing.md,
    marginTop: spacing.md,
  },
  tabButton: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderRadius: borderRadius.sm,
  },
  tabButtonActive: {
    backgroundColor: colors.surface,
    ...shadows.sm,
  },
  tabText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  tabTextActive: {
    color: colors.primaryDark,
    fontWeight: '800',
  },
  statsGrid: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  statCard: {
    flex: 1,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    ...shadows.sm,
  },
  statCardNavy: {
    backgroundColor: colors.primary,
  },
  statCardWhite: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statCardGold: {
    backgroundColor: colors.accentSubtle,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  statIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  statNumber: {
    color: colors.textInverse,
    fontWeight: '800',
  },
  statLabel: {
    color: colors.textInverseSecondary,
    fontWeight: '600',
    marginTop: 2,
  },
  statNumberDark: {
    color: colors.textPrimary,
    fontWeight: '800',
  },
  statLabelDark: {
    color: colors.textSecondary,
    fontWeight: '600',
    marginTop: 2,
  },
  statNumberGold: {
    color: colors.accentDark,
    fontWeight: '800',
  },
  statLabelGold: {
    color: colors.accentDark,
    fontWeight: '600',
    marginTop: 2,
  },
  recentSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },
  viewAllBtn: {
    paddingVertical: 4,
  },
  viewAllText: {
    color: colors.accentDark,
    fontWeight: '700',
  },
  txList: {
    paddingHorizontal: spacing.lg,
  },
});

export default HomeScreen;
