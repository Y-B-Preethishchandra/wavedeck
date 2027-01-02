import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type PropsWithChildren,
  type RefObject,
} from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { type ThemeColors } from '../../constants/theme';
import { type InAppNotificationTone } from '../../utils/notificationTone';
import GlassSurface from './GlassSurface';
import Pressable from './TVFocusablePressable';

export type InAppNotificationColors = Pick<
  ThemeColors,
  | 'primaryText'
  | 'secondaryText'
  | 'accent'
  | 'selectedSurface'
  | 'selectedBorder'
  | 'controlSurface'
  | 'controlBorder'
  | 'error'
  | 'errorSurface'
>;

export type InAppNotificationAction = {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
};

export type InAppNotificationItem = {
  key: string;
  message: string;
  tone: InAppNotificationTone;
  autoDismissMs?: number;
  action?: InAppNotificationAction;
  onDismiss: () => void;
};

const DEFAULT_INFO_AUTO_DISMISS_MS = 5000;
const USE_NATIVE_DRIVER = Platform.OS !== 'web';

type NotificationScopeContextValue = {
  items: InAppNotificationItem[];
  colors: InAppNotificationColors;
  isLightTheme: boolean;
  reduceMotion: boolean;
  topHostId: string | null;
  registerHost: (id: string) => void;
  unregisterHost: (id: string) => void;
};

const NotificationScopeContext = createContext<NotificationScopeContextValue | null>(null);

export function InAppNotificationProvider({
  children,
  items,
  colors,
  isLightTheme,
  reduceMotion = false,
}: PropsWithChildren<{
  items: InAppNotificationItem[];
  colors: InAppNotificationColors;
  isLightTheme: boolean;
  reduceMotion?: boolean;
}>) {
  const [activeHostIds, setActiveHostIds] = useState<string[]>([]);

  const registerHost = useCallback((id: string) => {
    setActiveHostIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const unregisterHost = useCallback((id: string) => {
    setActiveHostIds((prev) => (prev.includes(id) ? prev.filter((entry) => entry !== id) : prev));
  }, []);

  const topHostId = activeHostIds.length > 0 ? activeHostIds[activeHostIds.length - 1] : null;

  const value = useMemo<NotificationScopeContextValue>(
    () => ({
      items,
      colors,
      isLightTheme,
      reduceMotion,
      topHostId,
      registerHost,
      unregisterHost,
    }),
    [colors, isLightTheme, items, reduceMotion, registerHost, topHostId, unregisterHost],
  );

  return (
    <NotificationScopeContext.Provider value={value}>
      {children}
    </NotificationScopeContext.Provider>
  );
}

export function ScopedInAppNotificationHost({
  active = true,
  blurTarget,
  topOffset = 10,
  colorsOverride,
  isLightOverride,
}: {
  active?: boolean;
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  topOffset?: number;
  colorsOverride?: InAppNotificationColors;
  isLightOverride?: boolean;
}) {
  const ctx = useContext(NotificationScopeContext);
  const hostId = useId();
  const registerHost = ctx?.registerHost;
  const unregisterHost = ctx?.unregisterHost;

  useEffect(() => {
    if (!active || !registerHost || !unregisterHost) return;
    registerHost(hostId);
    return () => {
      unregisterHost(hostId);
    };
  }, [active, hostId, registerHost, unregisterHost]);

  if (!ctx || !active || ctx.topHostId !== hostId) {
    return null;
  }

  return (
    <InAppNotificationHost
      blurTarget={blurTarget}
      colors={colorsOverride ?? ctx.colors}
      isLightTheme={isLightOverride ?? ctx.isLightTheme}
      items={ctx.items}
      reduceMotion={ctx.reduceMotion}
      topOffset={topOffset}
    />
  );
}

function NotificationStatusIcon({
  tone,
  color,
}: {
  tone: InAppNotificationTone;
  color: string;
}) {
  if (tone === 'error') {
    return (
      <View style={styles.iconGlyph}>
        <View style={[styles.exclaimStem, { backgroundColor: color }]} />
        <View style={[styles.exclaimDot, { backgroundColor: color }]} />
      </View>
    );
  }
  return (
    <View style={styles.iconGlyph}>
      <View style={[styles.infoDot, { backgroundColor: color }]} />
      <View style={[styles.infoStem, { backgroundColor: color }]} />
    </View>
  );
}

function DismissCrossIcon({ color }: { color: string }) {
  return (
    <View style={styles.closeGlyph}>
      <View style={[styles.closeArm, styles.closeArmA, { backgroundColor: color }]} />
      <View style={[styles.closeArm, styles.closeArmB, { backgroundColor: color }]} />
    </View>
  );
}

function getTonePalette(
  tone: InAppNotificationTone,
  colors: InAppNotificationColors,
  isLightTheme: boolean,
) {
  const isError = tone === 'error';
  return {
    isError,
    toneAccent: isError ? colors.error : colors.accent,
    badgeBg: isError ? colors.errorSurface : colors.selectedSurface,
    borderColor: isError
      ? isLightTheme
        ? 'rgba(180, 35, 24, 0.34)'
        : 'rgba(240, 141, 126, 0.48)'
      : colors.selectedBorder,
    surfaceBg: isError
      ? isLightTheme
        ? 'rgba(254, 242, 241, 0.94)'
        : 'rgba(36, 19, 18, 0.88)'
      : isLightTheme
        ? 'rgba(255, 255, 255, 0.92)'
        : 'rgba(20, 22, 19, 0.88)',
  };
}

function InAppNotificationBanner({
  item,
  colors,
  isLightTheme,
  blurTarget,
  reduceMotion = false,
}: {
  item: InAppNotificationItem;
  colors: InAppNotificationColors;
  isLightTheme: boolean;
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  reduceMotion?: boolean;
}) {
  const { isError, toneAccent, badgeBg, borderColor, surfaceBg } = getTonePalette(
    item.tone,
    colors,
    isLightTheme,
  );
  const autoDismissMs =
    item.autoDismissMs ?? (isError ? 0 : DEFAULT_INFO_AUTO_DISMISS_MS);

  const onDismissRef = useRef(item.onDismiss);
  useEffect(() => {
    onDismissRef.current = item.onDismiss;
  }, [item.onDismiss]);

  const [isDragging, setIsDragging] = useState(false);
  const [exitDirection, setExitDirection] = useState<{
    x?: number;
    y?: number;
  } | null>(null);

  const [progressAnim] = useState(() => new Animated.Value(1));
  const [entryAnim] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const [dragX] = useState(() => new Animated.Value(0));
  const [dragY] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduceMotion) {
      entryAnim.setValue(1);
      return;
    }
    entryAnim.setValue(0);
    Animated.spring(entryAnim, {
      toValue: 1,
      damping: 20,
      stiffness: 240,
      mass: 0.8,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [entryAnim, reduceMotion]);

  useEffect(() => {
    if (autoDismissMs <= 0 || isDragging || exitDirection !== null) {
      progressAnim.stopAnimation();
      return;
    }
    if (!reduceMotion) {
      progressAnim.setValue(1);
      Animated.timing(progressAnim, {
        toValue: 0,
        duration: autoDismissMs,
        easing: Easing.linear,
        useNativeDriver: false,
      }).start();
    }
    const timer = setTimeout(() => {
      setExitDirection({ y: -12 });
    }, autoDismissMs);
    return () => {
      clearTimeout(timer);
      progressAnim.stopAnimation();
    };
  }, [autoDismissMs, exitDirection, isDragging, progressAnim, reduceMotion]);

  useEffect(() => {
    if (exitDirection === null) return;
    let cancelled = false;
    if (reduceMotion) {
      onDismissRef.current();
      return;
    }
    Animated.parallel([
      Animated.timing(entryAnim, {
        toValue: 0,
        duration: 160,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      ...(exitDirection.x
        ? [
            Animated.timing(dragX, {
              toValue: exitDirection.x,
              duration: 160,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
          ]
        : []),
      ...(exitDirection.y
        ? [
            Animated.timing(dragY, {
              toValue: exitDirection.y,
              duration: 160,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
          ]
        : []),
    ]).start(({ finished }) => {
      if (finished && !cancelled) {
        onDismissRef.current();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [dragX, dragY, entryAnim, exitDirection, reduceMotion]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          !Platform.isTV && (Math.abs(gesture.dx) > 10 || gesture.dy < -8),
        onPanResponderGrant: () => {
          setIsDragging(true);
        },
        onPanResponderMove: (_, gesture) => {
          dragX.setValue(gesture.dx);
          dragY.setValue(Math.min(10, gesture.dy));
        },
        onPanResponderRelease: (_, gesture) => {
          const swipedHorizontal =
            Math.abs(gesture.dx) > 64 || Math.abs(gesture.vx) > 0.65;
          const swipedUp = gesture.dy < -24 || gesture.vy < -0.5;
          if (swipedHorizontal) {
            setIsDragging(false);
            setExitDirection({ x: gesture.dx >= 0 ? 180 : -180 });
          } else if (swipedUp) {
            setIsDragging(false);
            setExitDirection({ y: -48 });
          } else {
            Animated.parallel([
              Animated.spring(dragX, {
                toValue: 0,
                damping: 18,
                stiffness: 240,
                useNativeDriver: USE_NATIVE_DRIVER,
              }),
              Animated.spring(dragY, {
                toValue: 0,
                damping: 18,
                stiffness: 240,
                useNativeDriver: USE_NATIVE_DRIVER,
              }),
            ]).start();
            setIsDragging(false);
          }
        },
        onPanResponderTerminate: () => {
          Animated.parallel([
            Animated.spring(dragX, {
              toValue: 0,
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.spring(dragY, {
              toValue: 0,
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
          ]).start();
          setIsDragging(false);
        },
      }),
    [dragX, dragY],
  );

  const animatedTranslateY = Animated.add(
    entryAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [-14, 0],
    }),
    dragY,
  );
  const animatedOpacity = Animated.multiply(
    entryAnim,
    dragX.interpolate({
      inputRange: [-160, 0, 160],
      outputRange: [0.25, 1, 0.25],
      extrapolate: 'clamp',
    }),
  );

  return (
    <Animated.View
      {...(Platform.isTV ? {} : panResponder.panHandlers)}
      style={[
        styles.bannerShadow,
        {
          shadowOpacity: isLightTheme ? 0.12 : 0.38,
          opacity: animatedOpacity,
          transform: [
            { translateX: dragX },
            { translateY: animatedTranslateY },
          ],
        },
      ]}
    >
      <GlassSurface
        blurTarget={blurTarget}
        intensity={isLightTheme ? 64 : 52}
        light={isLightTheme}
        style={[
          styles.card,
          {
            borderColor,
            backgroundColor: surfaceBg,
          },
        ]}
      >
        <View
          accessibilityLiveRegion={isError ? 'assertive' : 'polite'}
          accessibilityRole="alert"
          style={styles.cardBody}
        >
          <View style={[styles.accentRail, { backgroundColor: toneAccent }]} />

          <View
            style={[
              styles.iconBadge,
              {
                backgroundColor: badgeBg,
                borderColor,
              },
            ]}
          >
            <NotificationStatusIcon color={toneAccent} tone={item.tone} />
          </View>

          <View style={styles.copyColumn}>
            <Text style={[styles.eyebrow, { color: toneAccent }]}>
              {isError ? 'ERROR' : 'NOTICE'}
            </Text>
            <Text
              numberOfLines={4}
              style={[styles.messageText, { color: colors.primaryText }]}
            >
              {item.message}
            </Text>
          </View>

          {item.action && (
            <Pressable
              accessibilityLabel={item.action.accessibilityLabel ?? item.action.label}
              accessibilityRole="button"
              onPress={item.action.onPress}
              style={({ pressed }) => [
                styles.actionButton,
                {
                  backgroundColor: badgeBg,
                  borderColor,
                },
                pressed && styles.dismissButtonPressed,
              ]}
            >
              <Text style={[styles.actionButtonText, { color: toneAccent }]}>
                {item.action.label}
              </Text>
            </Pressable>
          )}

          <Pressable
            accessibilityHint="Closes this notification."
            accessibilityLabel={
              isError ? 'Dismiss error notification' : 'Dismiss notification'
            }
            accessibilityRole="button"
            disabled={exitDirection !== null}
            hitSlop={10}
            onPress={() => setExitDirection({})}
            style={({ pressed }) => [
              styles.dismissButton,
              {
                backgroundColor: colors.controlSurface,
                borderColor: colors.controlBorder,
              },
              pressed && styles.dismissButtonPressed,
            ]}
          >
            <DismissCrossIcon color={colors.secondaryText} />
          </Pressable>
        </View>

        {autoDismissMs > 0 && !reduceMotion && (
          <View
            pointerEvents="none"
            style={[styles.progressTrack, { backgroundColor: colors.controlBorder }]}
          >
            <Animated.View
              style={[
                styles.progressFill,
                {
                  backgroundColor: toneAccent,
                  width: progressAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0%', '100%'],
                  }),
                },
              ]}
            />
          </View>
        )}
      </GlassSurface>
    </Animated.View>
  );
}

export function InAppStatusNotice({
  message,
  tone = 'info',
  label,
  colors,
  isLightTheme,
  blurTarget,
  action,
  onDismiss,
  style,
}: {
  message: string;
  tone?: InAppNotificationTone;
  label?: string;
  colors: InAppNotificationColors;
  isLightTheme: boolean;
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  action?: InAppNotificationAction;
  onDismiss?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  if (!message.trim()) return null;
  const { isError, toneAccent, badgeBg, borderColor, surfaceBg } = getTonePalette(
    tone,
    colors,
    isLightTheme,
  );

  return (
    <GlassSurface
      blurTarget={blurTarget}
      intensity={isLightTheme ? 52 : 40}
      light={isLightTheme}
      style={[
        styles.inlineCard,
        {
          borderColor,
          backgroundColor: surfaceBg,
        },
        style,
      ]}
    >
      <View
        accessibilityLiveRegion={isError ? 'assertive' : 'polite'}
        accessibilityRole="alert"
        style={styles.cardBody}
      >
        <View style={[styles.accentRail, { backgroundColor: toneAccent }]} />

        <View
          style={[
            styles.iconBadge,
            {
              backgroundColor: badgeBg,
              borderColor,
            },
          ]}
        >
          <NotificationStatusIcon color={toneAccent} tone={tone} />
        </View>

        <View style={styles.copyColumn}>
          <Text style={[styles.eyebrow, { color: toneAccent }]}>
            {label ?? (isError ? 'ERROR' : 'NOTICE')}
          </Text>
          <Text style={[styles.messageText, { color: colors.primaryText }]}>
            {message}
          </Text>
        </View>

        {action && (
          <Pressable
            accessibilityLabel={action.accessibilityLabel ?? action.label}
            accessibilityRole="button"
            onPress={action.onPress}
            style={({ pressed }) => [
              styles.actionButton,
              {
                backgroundColor: badgeBg,
                borderColor,
              },
              pressed && styles.dismissButtonPressed,
            ]}
          >
            <Text style={[styles.actionButtonText, { color: toneAccent }]}>
              {action.label}
            </Text>
          </Pressable>
        )}

        {onDismiss && (
          <Pressable
            accessibilityHint="Closes this notification."
            accessibilityLabel={
              isError ? 'Dismiss error notification' : 'Dismiss notification'
            }
            accessibilityRole="button"
            hitSlop={10}
            onPress={onDismiss}
            style={({ pressed }) => [
              styles.dismissButton,
              {
                backgroundColor: colors.controlSurface,
                borderColor: colors.controlBorder,
              },
              pressed && styles.dismissButtonPressed,
            ]}
          >
            <DismissCrossIcon color={colors.secondaryText} />
          </Pressable>
        )}
      </View>
    </GlassSurface>
  );
}

export function InAppNotificationHost({
  items,
  colors,
  isLightTheme,
  blurTarget,
  topOffset = 10,
  reduceMotion = false,
}: {
  items: InAppNotificationItem[];
  colors: InAppNotificationColors;
  isLightTheme: boolean;
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  topOffset?: number;
  reduceMotion?: boolean;
}) {
  const activeItems = items.filter((item) => item.message.trim().length > 0);
  if (activeItems.length === 0) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlay, { top: topOffset }]}
    >
      <View pointerEvents="box-none" style={styles.stack}>
        {activeItems.map((item) => (
          <InAppNotificationBanner
            key={`${item.key}:${item.tone}:${item.message}`}
            blurTarget={blurTarget}
            colors={colors}
            isLightTheme={isLightTheme}
            item={item}
            reduceMotion={reduceMotion}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 100,
    alignItems: 'center',
  },
  stack: {
    width: '100%',
    maxWidth: 540,
    gap: 8,
  },
  bannerShadow: {
    width: '100%',
    borderRadius: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 8,
  },
  card: {
    borderRadius: 16,
  },
  inlineCard: {
    borderRadius: 14,
  },
  cardBody: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingLeft: 10,
    paddingRight: 11,
    gap: 10,
  },
  accentRail: {
    width: 3,
    alignSelf: 'stretch',
    borderRadius: 2,
    minHeight: 24,
  },
  iconBadge: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconGlyph: {
    width: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoDot: {
    width: 2.5,
    height: 2.5,
    borderRadius: 1.5,
    marginBottom: 2,
  },
  infoStem: {
    width: 2,
    height: 7,
    borderRadius: 1,
  },
  exclaimStem: {
    width: 2,
    height: 7,
    borderRadius: 1,
    marginBottom: 2,
  },
  exclaimDot: {
    width: 2.5,
    height: 2.5,
    borderRadius: 1.5,
  },
  copyColumn: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  eyebrow: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  messageText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
  },
  actionButton: {
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  actionButtonText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  dismissButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  dismissButtonPressed: {
    opacity: 0.72,
    transform: [{ scale: 0.94 }],
  },
  closeGlyph: {
    width: 10,
    height: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeArm: {
    position: 'absolute',
    width: 10,
    height: 1.6,
    borderRadius: 1,
  },
  closeArmA: {
    transform: [{ rotate: '45deg' }],
  },
  closeArmB: {
    transform: [{ rotate: '-45deg' }],
  },
  progressTrack: {
    height: 2,
    width: '100%',
    opacity: 0.7,
  },
  progressFill: {
    height: '100%',
  },
});
