import { BlurTargetView, BlurView } from 'expo-blur';
import {
  useRef,
  type ComponentRef,
  type PropsWithChildren,
  type RefObject,
} from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { ScopedInAppNotificationHost } from './InAppNotification';
import Pressable from './TVFocusablePressable';

export default function GlassSurface({
  children,
  style,
  contentStyle,
  intensity = 42,
  light = false,
  blurTarget,
  accessibilityViewIsModal,
}: PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  intensity?: number;
  light?: boolean;
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  accessibilityViewIsModal?: boolean;
}>) {
  const enableAndroidBlur = Platform.OS === 'android' && Boolean(blurTarget);
  return (
    <View
      accessibilityViewIsModal={accessibilityViewIsModal}
      style={[styles.surface, light ? styles.surfaceLight : styles.surfaceDark, style]}
    >
      <BlurView
        blurTarget={blurTarget}
        blurMethod={enableAndroidBlur ? 'dimezisBlurViewSdk31Plus' : undefined}
        intensity={intensity}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        tint={light ? 'light' : 'dark'}
      />
      <View
        pointerEvents="none"
        style={[styles.tint, light ? styles.tintLight : styles.tintDark]}
      />
      <View
        pointerEvents="none"
        style={[styles.highlight, light ? styles.highlightLight : styles.highlightDark]}
      />
      <View
        pointerEvents="none"
        style={[styles.innerRim, light ? styles.innerRimLight : styles.innerRimDark]}
      />
      <View style={[styles.content, contentStyle]}>{children}</View>
    </View>
  );
}

/**
 * Full-bleed BlurTargetView with a base background color and soft ambient
 * accent glow orbs so foreground GlassSurface panels refract and blur depth.
 */
export function GlassAmbientBackdrop({
  targetRef,
  backgroundColor,
  primaryGlowColor,
  secondaryGlowColor,
}: {
  targetRef: RefObject<ComponentRef<typeof View> | null>;
  backgroundColor: string;
  primaryGlowColor: string;
  secondaryGlowColor?: string;
}) {
  return (
    <BlurTargetView
      pointerEvents="none"
      ref={targetRef}
      style={[StyleSheet.absoluteFill, { backgroundColor, overflow: 'hidden' }]}
    >
      <View
        style={[
          styles.ambientOrbTop,
          { backgroundColor: primaryGlowColor },
        ]}
      />
      {secondaryGlowColor ? (
        <View
          style={[
            styles.ambientOrbBottom,
            { backgroundColor: secondaryGlowColor },
          ]}
        />
      ) : null}
    </BlurTargetView>
  );
}

/**
 * Renders a modal/sheet backdrop wrapped in BlurTargetView alongside a sibling
 * GlassSurface card so native RenderEffect blur works inside React Native Modals.
 */
export function GlassSheetFrame({
  children,
  visible = true,
  light = false,
  intensity = 68,
  backdropStyle,
  sheetStyle,
  contentStyle,
  onBackdropPress,
  backdropAccessible = false,
  backdropFocusable = false,
  backdropImportantForAccessibility,
  backdropLabel,
  accentGlowColor,
  accessibilityViewIsModal,
}: PropsWithChildren<{
  visible?: boolean;
  light?: boolean;
  intensity?: number;
  backdropStyle?: StyleProp<ViewStyle>;
  sheetStyle?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  onBackdropPress?: () => void;
  backdropAccessible?: boolean;
  backdropFocusable?: boolean;
  backdropImportantForAccessibility?: 'auto' | 'yes' | 'no' | 'no-hide-descendants';
  backdropLabel?: string;
  accentGlowColor?: string;
  accessibilityViewIsModal?: boolean;
}>) {
  const backdropRef = useRef<ComponentRef<typeof View> | null>(null);

  return (
    <View style={[backdropStyle, { backgroundColor: 'transparent' }]}>
      <BlurTargetView
        ref={backdropRef}
        style={[
          StyleSheet.absoluteFill,
          light ? styles.modalBackdropLight : styles.modalBackdropDark,
        ]}
      >
        {accentGlowColor ? (
          <View
            pointerEvents="none"
            style={[styles.modalGlowOrb, { backgroundColor: accentGlowColor }]}
          />
        ) : null}
        {onBackdropPress ? (
          <Pressable
            accessible={backdropAccessible}
            accessibilityLabel={backdropLabel}
            accessibilityRole={backdropAccessible ? 'button' : undefined}
            focusable={backdropFocusable}
            importantForAccessibility={backdropImportantForAccessibility}
            onPress={onBackdropPress}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
      </BlurTargetView>
      <GlassSurface
        accessibilityViewIsModal={accessibilityViewIsModal}
        blurTarget={backdropRef}
        contentStyle={contentStyle}
        intensity={intensity}
        light={light}
        style={[
          sheetStyle,
          light ? styles.sheetGlassOverrideLight : styles.sheetGlassOverrideDark,
        ]}
      >
        {children}
      </GlassSurface>
      <ScopedInAppNotificationHost
        active={visible}
        blurTarget={backdropRef}
        respectHorizontalInset
        respectTopInset
        topOffset={10}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
    overflow: 'hidden',
    borderWidth: 1,
  },
  surfaceDark: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderColor: 'rgba(255,255,255,0.14)',
  },
  surfaceLight: {
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderColor: 'rgba(32,35,27,0.14)',
  },
  tint: {
    ...StyleSheet.absoluteFill,
  },
  tintDark: {
    backgroundColor: 'rgba(22,24,20,0.34)',
  },
  tintLight: {
    backgroundColor: 'rgba(255,255,255,0.34)',
  },
  highlight: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    height: StyleSheet.hairlineWidth,
  },
  highlightDark: {
    backgroundColor: 'rgba(255,255,255,0.44)',
  },
  highlightLight: {
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
  innerRim: {
    ...StyleSheet.absoluteFill,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    opacity: 0,
  },
  innerRimDark: {
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 0,
    opacity: 1,
  },
  innerRimLight: {
    borderColor: 'rgba(255,255,255,0.5)',
    borderRadius: 0,
    opacity: 1,
  },
  content: {
    position: 'relative',
    zIndex: 1,
  },
  ambientOrbTop: {
    position: 'absolute',
    top: -120,
    right: -80,
    width: 340,
    height: 340,
    borderRadius: 170,
    opacity: 0.75,
  },
  ambientOrbBottom: {
    position: 'absolute',
    bottom: -140,
    left: -90,
    width: 320,
    height: 320,
    borderRadius: 160,
    opacity: 0.55,
  },
  modalGlowOrb: {
    position: 'absolute',
    bottom: 80,
    alignSelf: 'center',
    width: 300,
    height: 300,
    borderRadius: 150,
    opacity: 0.45,
  },
  modalBackdropDark: {
    backgroundColor: 'rgba(4, 7, 10, 0.72)',
  },
  modalBackdropLight: {
    backgroundColor: 'rgba(232, 234, 226, 0.72)',
  },
  sheetGlassOverrideDark: {
    backgroundColor: 'rgba(18,20,18,0.84)',
  },
  sheetGlassOverrideLight: {
    backgroundColor: 'rgba(255,255,255,0.94)',
  },
});
