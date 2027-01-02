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
  StatusBar,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type ThemeColors } from '../../constants/theme';
import {
  withAlpha,
  type InAppNotificationTone,
} from '../../utils/notificationTone';
import GlassSurface from './GlassSurface';
import Pressable from './TVFocusablePressable';

export type InAppNotificationColors = Pick<
  ThemeColors,
  | 'surface'
  | 'surfaceRaised'
  | 'ink'
  | 'border'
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

const DEFAULT_INFO_AUTO_DISMISS_MS = 4500;
const USE_NATIVE_DRIVER = Platform.OS !== 'web';

type NotificationScopeContextValue = {
  items: InAppNotificationItem[];
  colors: InAppNotificationColors;
  isLightTheme: boolean;
  reduceMotion: boolean;
  safeTop: number;
  safeLeft: number;
  safeRight: number;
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
  const insets = useSafeAreaInsets();
  const safeTop = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0,
  );
  const safeLeft = insets.left;
  const safeRight = insets.right;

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
      safeTop,
      safeLeft,
      safeRight,
      topHostId,
      registerHost,
      unregisterHost,
    }),
    [
      colors,
      isLightTheme,
      items,
      reduceMotion,
      registerHost,
      safeLeft,
      safeRight,
      safeTop,
      topHostId,
      unregisterHost,
    ],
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
  respectTopInset = false,
  respectHorizontalInset = false,
  colorsOverride,
  isLightOverride,
}: {
  active?: boolean;
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  topOffset?: number;
  respectTopInset?: boolean;
  respectHorizontalInset?: boolean;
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

  const computedTop = (respectTopInset ? ctx.safeTop : 0) + topOffset;
  const computedLeft = respectHorizontalInset ? Math.max(16, ctx.safeLeft + 10) : 16;
  const computedRight = respectHorizontalInset ? Math.max(16, ctx.safeRight + 10) : 16;

  return (
    <InAppNotificationHost
      blurTarget={blurTarget}
      colors={colorsOverride ?? ctx.colors}
      isLightTheme={isLightOverride ?? ctx.isLightTheme}
      items={ctx.items}
      leftOffset={computedLeft}
      reduceMotion={ctx.reduceMotion}
      rightOffset={computedRight}
      topOffset={computedTop}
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
  if (isError) {
    return {
      isError: true,
      toneAccent: colors.error,
      badgeBg: withAlpha(colors.error, isLightTheme ? 0.13 : 0.18),
      borderColor: withAlpha(colors.error, isLightTheme ? 0.3 : 0.42),
      surfaceBg: withAlpha(
        isLightTheme ? colors.errorSurface : colors.errorSurface,
        isLightTheme ? 0.94 : 0.88,
      ),
      actionBg: colors.error,
      actionText: isLightTheme ? '#FFFFFF' : colors.surface,
    };
  }

  return {
    isError: false,
    toneAccent: colors.accent,
    badgeBg: colors.selectedSurface,
    borderColor: isLightTheme
      ? colors.border
      : withAlpha(colors.accent, 0.28),
    surfaceBg: withAlpha(
      isLightTheme ? colors.surface : colors.surfaceRaised,
      isLightTheme ? 0.88 : 0.78,
    ),
    actionBg: colors.accent,
    actionText: colors.ink,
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
  const {
    isError,
    toneAccent,
    badgeBg,
    borderColor,
    surfaceBg,
    actionBg,
    actionText,
  } = getTonePalette(item.tone, colors, isLightTheme);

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
      damping: 22,
      stiffness: 260,
      mass: 0.78,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [entryAnim, reduceMotion]);

  useEffect(() => {
    if (autoDismissMs <= 0 || isDragging || exitDirection !== null) {
      return;
    }
    const timer = setTimeout(() => {
      setExitDirection({ y: -10 });
    }, autoDismissMs);
    return () => {
      clearTimeout(timer);
    };
  }, [autoDismissMs, exitDirection, isDragging]);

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
        duration: 150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      ...(exitDirection.x
        ? [
            Animated.timing(dragX, {
              toValue: exitDirection.x,
              duration: 150,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
          ]
        : []),
      ...(exitDirection.y
        ? [
            Animated.timing(dragY, {
              toValue: exitDirection.y,
              duration: 150,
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
      outputRange: [-12, 0],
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
          shadowOpacity: isLightTheme ? 0.1 : 0.34,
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
        intensity={isLightTheme ? 58 : 44}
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
          <View
            style={[
              styles.iconBadge,
              { backgroundColor: badgeBg },
            ]}
          >
            <NotificationStatusIcon color={toneAccent} tone={item.tone} />
          </View>

          <View style={styles.copyColumn}>
            {isError && (
              <Text style={[styles.errorCaption, { color: toneAccent }]}>
                Error
              </Text>
            )}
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
                { backgroundColor: actionBg },
                pressed && styles.dismissButtonPressed,
              ]}
            >
              <Text style={[styles.actionButtonText, { color: actionText }]}>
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
              pressed && {
                backgroundColor: colors.controlSurface,
                opacity: 0.78,
              },
            ]}
          >
            <DismissCrossIcon color={colors.secondaryText} />
          </Pressable>
        </View>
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
  const {
    isError,
    toneAccent,
    badgeBg,
    borderColor,
    surfaceBg,
    actionBg,
    actionText,
  } = getTonePalette(tone, colors, isLightTheme);

  const caption = label ?? (isError ? 'Error' : undefined);

  return (
    <GlassSurface
      blurTarget={blurTarget}
      intensity={isLightTheme ? 52 : 38}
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
        <View
          style={[
            styles.iconBadge,
            { backgroundColor: badgeBg },
          ]}
        >
          <NotificationStatusIcon color={toneAccent} tone={tone} />
        </View>

        <View style={styles.copyColumn}>
          {caption ? (
            <Text style={[styles.errorCaption, { color: toneAccent }]}>
              {caption}
            </Text>
          ) : null}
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
              { backgroundColor: actionBg },
              pressed && styles.dismissButtonPressed,
            ]}
          >
            <Text style={[styles.actionButtonText, { color: actionText }]}>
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
              pressed && {
                backgroundColor: colors.controlSurface,
                opacity: 0.78,
              },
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
  leftOffset = 16,
  rightOffset = 16,
  reduceMotion = false,
}: {
  items: InAppNotificationItem[];
  colors: InAppNotificationColors;
  isLightTheme: boolean;
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  topOffset?: number;
  leftOffset?: number;
  rightOffset?: number;
  reduceMotion?: boolean;
}) {
  const activeItems = items.filter((item) => item.message.trim().length > 0);
  if (activeItems.length === 0) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.overlay,
        {
          top: topOffset,
          left: leftOffset,
          right: rightOffset,
        },
      ]}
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
    borderRadius: 18,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 8,
  },
  card: {
    borderRadius: 18,
  },
  inlineCard: {
    borderRadius: 16,
  },
  cardBody: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
    gap: 10,
  },
  iconBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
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
    gap: 1,
  },
  errorCaption: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  messageText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  actionButton: {
    minHeight: 28,
    paddingHorizontal: 12,
    borderRadius: 14,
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
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  dismissButtonPressed: {
    opacity: 0.76,
    transform: [{ scale: 0.95 }],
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
});
