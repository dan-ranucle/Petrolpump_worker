import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  LayoutChangeEvent,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiClient } from '../../services/api/apiClient';
import { colors } from '../../theme/colors';

interface Advertisement {
  id: string;
  title: string;
  description?: string | null;
  mediaType: 'IMAGE' | 'VIDEO';
  mediaUrl?: string | null;
  displayOrder: number;
}

const TICKER_HEIGHT = 44;
const SPEED_PX_PER_SEC = 55;
const REFRESH_MS = 5 * 60 * 1000;
// BottomNavigation's elevated center SCAN QR button protrudes 24px above the bar.
const BOTTOM_NAV_OVERLAP_CLEARANCE = 28;

/**
 * Fixed-bottom advertisement ticker for the Worker App Home screen.
 * - Independent implementation from the Customer App.
 * - Scrolls continuously from right to left in a seamless loop.
 * - Uses an unconstrained horizontal ScrollView (non-interactive) so Yoga
 *   measures the full width of all ads without clipping or wrapping text.
 * - Sits as a fixed flex sibling below the Home ScrollView and clears the
 *   protruding center SCAN QR button and safe-area insets.
 * - Renders nothing when there are no active advertisements.
 */
export const AdTicker: React.FC = () => {
  const insets = useSafeAreaInsets();
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [containerWidth, setContainerWidth] = useState(0);
  const [setWidth, setSetWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;

  const loadAds = useCallback(async (isCancelled: () => boolean) => {
    const res = await apiClient.get<Advertisement[]>('/advertisements');
    if (!isCancelled() && res.success && Array.isArray(res.data)) {
      setAds(res.data);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const isCancelled = () => cancelled;
      loadAds(isCancelled);
      const timer = setInterval(() => loadAds(isCancelled), REFRESH_MS);
      return () => {
        cancelled = true;
        clearInterval(timer);
      };
    }, [loadAds]),
  );

  useEffect(() => {
    if (!setWidth || ads.length === 0) return;
    translateX.setValue(0);
    const loop = Animated.loop(
      Animated.timing(translateX, {
        toValue: -setWidth,
        duration: (setWidth / SPEED_PX_PER_SEC) * 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [setWidth, ads.length, translateX]);

  const onContainerLayout = useCallback((e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    setContainerWidth((prev) => (prev === w ? prev : w));
  }, []);

  const onSetLayout = useCallback((e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    setSetWidth((prev) => (prev === w ? prev : w));
  }, []);

  if (ads.length === 0) return null;

  const renderSet = (key: string, measure: boolean) => (
    <View
      key={key}
      style={[styles.set, { minWidth: containerWidth }]}
      onLayout={measure ? onSetLayout : undefined}
      accessibilityElementsHidden={!measure}
      importantForAccessibility={measure ? 'auto' : 'no-hide-descendants'}
    >
      {ads.map((ad) => (
        <View key={`${key}-${ad.id}`} style={styles.item}>
          {ad.mediaType === 'IMAGE' && ad.mediaUrl ? (
            <Image source={{ uri: ad.mediaUrl }} style={styles.thumb} />
          ) : (
            <View style={styles.dot} />
          )}
          <Text style={styles.title} numberOfLines={1}>
            {ad.title}
          </Text>
          {!!ad.description && (
            <Text style={styles.description} numberOfLines={1}>
              {ad.description}
            </Text>
          )}
        </View>
      ))}
    </View>
  );

  return (
    <View
      style={[
        styles.container,
        {
          marginBottom: BOTTOM_NAV_OVERLAP_CLEARANCE,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
      onLayout={onContainerLayout}
      pointerEvents="none"
    >
      <ScrollView
        horizontal
        scrollEnabled={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollTrack}
      >
        <Animated.View style={[styles.track, { transform: [{ translateX }] }]}>
          {renderSet('a', true)}
          {renderSet('b', false)}
        </Animated.View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: TICKER_HEIGHT,
    backgroundColor: '#FFFFFF',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#D9E2E8',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#D9E2E8',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  scrollTrack: {
    alignItems: 'center',
  },
  track: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  set: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 48,
  },
  thumb: {
    width: 28,
    height: 28,
    borderRadius: 6,
    marginRight: 10,
    backgroundColor: '#E6EEF2',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
    marginRight: 10,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  description: {
    fontSize: 14,
    color: '#5B6B76',
    marginLeft: 8,
  },
});

export default AdTicker;
