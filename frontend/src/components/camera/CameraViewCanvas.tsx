import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Platform, TouchableOpacity, PanResponder, AppState } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { PhoneReader } from './PhoneReader';
import { ReadCamera } from './ReadCamera';
import { supportsLocal } from '../../services/localOcr';
import { AIVisionOverlay } from './AIVisionOverlay';
import { CameraControlsOverlay } from './CameraControlsOverlay';
import { CapturedPhotoPreviewModal } from './CapturedPhotoPreviewModal';
import { NavigationMap } from '../navigation/NavigationMap';
import { Camera as CameraIcon, ShieldAlert, VideoOff } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { continuousVisionManager } from '../../services/continuousVisionManager';
import { ACCESSIBILITY } from '../../theme/designSystem';
import { getBackendUrl } from '../../services/voiceAssistantBackend';

export const CameraViewCanvas: React.FC = () => {
  const { 
    activeMode, 
    phoneOcr, setPhoneState, activeLanguageCode, liveReadEnabled,
    cameraFacing, 
    torchOn, 
    isSimulatedCamera, 
    setSimulatedCamera, 
    setCameraRef,
    isDetectionActive,
    userRole,
    isFirstTimeUser,
    isProfileOpen,
    isSosModalOpen,
    isFamilyCompanionOpen,
    isDesignSystemOpen,
    isCapturedPhotoModalOpen,
    speak 
  } = useNavidoorStore();
  
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraRef = useRef<any>(null);
  const [readCameraReady, setReadCameraReady] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => listener.remove();
  }, []);
  const [signZoom, setSignZoom] = useState(false);
  useEffect(() => setSignZoom(false), [activeMode, cameraFacing]);
  const zoomed = activeMode === 'read' && signZoom;
  React.useLayoutEffect(() => {
    continuousVisionManager.setReadZoom(zoomed);
    return () => continuousVisionManager.setReadZoom(false);
  }, [zoomed]);
  const [webCameraError, setWebCameraError] = useState<string | null>(null);

  // Hook for Native Camera permissions from expo-camera
  const [permission, requestPermission] = useCameraPermissions();

  // 'navigate' uses the full-screen interactive map (NavigationMap) instead of the live camera stream.
  // 'medicine' uses MedicineAssistantPanel with on-demand OCR when triggered.
  const medicine = activeMode === 'medicine';
  const isYoloMode = ['assist', 'transport'].includes(activeMode);
  const isOcrMode = ['read', 'medicine', 'transport'].includes(activeMode);
  const isCameraVisionMode = isYoloMode || isOcrMode;

  // Camera & YOLO perception should NOT run during profile setup, modals, role selection, map navigation, or non-vision modes
  const isProfileOrModalActive = 
    isFirstTimeUser || 
    isProfileOpen ||
    isSosModalOpen || 
    isFamilyCompanionOpen || 
    isDesignSystemOpen || 
    Boolean(isCapturedPhotoModalOpen) ||
    userRole !== 'navidoor_user';

  const isMapMode = activeMode === 'navigate' && !isProfileOrModalActive;
  const isCameraNeeded = isCameraVisionMode && !isProfileOrModalActive;
  const isYoloNeeded = isYoloMode && !isProfileOrModalActive && isDetectionActive;
  const isOcrNeeded = isOcrMode && !isProfileOrModalActive && !(activeMode === 'read' && phoneOcr);
  const isLiveReadNeeded = activeMode === 'read' && !isProfileOrModalActive && liveReadEnabled &&
    foreground && (Platform.OS === 'web' || readCameraReady);

  // Web Camera Stream setup - only open hardware stream when camera is actively needed
  useEffect(() => {
    let activeStream: MediaStream | null = null;
    let disposed = false;

    if (Platform.OS === 'web' && isCameraNeeded) {
      setWebCameraError(null);

      const startWebCamera = async () => {
        try {
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            setWebCameraError('Camera API not accessible in this context (requires HTTPS or localhost).');
            return;
          }

          const stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: cameraFacing === 'front' ? 'user' : 'environment',
              width: { ideal: isOcrMode ? 1920 : 1280 },
              height: { ideal: isOcrMode ? 1080 : 720 },
            },
            audio: false,
          });

          if (disposed) {
            stream.getTracks().forEach(track => track.stop());
            return;
          }
          activeStream = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.muted = true;
            videoRef.current.playsInline = true;
            try {
              await videoRef.current.play();
            } catch (pErr) {
              console.warn('[CameraViewCanvas] Web autoplay prevented:', pErr);
            }
            if (!disposed) continuousVisionManager.setVideoRef(videoRef.current);
          }
        } catch (err: any) {
          if (disposed) return;
          console.error('[CameraViewCanvas] Web camera stream error:', err);
          setWebCameraError(err.message || 'Camera permission denied or unavailable in this browser.');
        }
      };

      startWebCamera();
    } else {
      // Cleanly release web camera tracks when camera is not needed
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => track.stop());
        videoRef.current.srcObject = null;
      }
      continuousVisionManager.setVideoRef(null);
    }

    return () => {
      disposed = true;
      if (activeStream) {
        activeStream.getTracks().forEach((track) => track.stop());
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      continuousVisionManager.setVideoRef(null);
    };
  }, [isCameraNeeded, cameraFacing, isOcrMode]);

  // Clean up native cameraRef when camera is not needed
  useEffect(() => {
    if (!isCameraNeeded && cameraRef.current) {
      cameraRef.current = null;
      setCameraRef(null);
      continuousVisionManager.setCameraRef(null);
    }
  }, [isCameraNeeded]);

  // Continuous Detection Lifecycle: Start/Stop automatic YOLO or live-READ loop based on mode & toggle
  useEffect(() => {
    if (isYoloNeeded || isLiveReadNeeded) {
      continuousVisionManager.start({ targetIntervalMs: 280, minIntervalMs: 220 });
    } else {
      continuousVisionManager.stop();
    }

    return () => {
      continuousVisionManager.stop();
    };
  }, [isYoloNeeded, isLiveReadNeeded]);

  // Release the camera services when the app switches to a standalone screen.
  useEffect(() => () => {
    const state = useNavidoorStore.getState();
    // Switching between the full camera and the inline scanner mounts a new
    // camera owner. Its ref and service mode must survive the previous cleanup.
    if (cameraRef.current && state.cameraRef === cameraRef.current) {
      state.setCameraRef(null);
      continuousVisionManager.setCameraRef(null);
    }
    if (state.userRole === 'navidoor_user' && !state.isProfileOpen && (state.activeMode === 'medicine') !== medicine) return;
    void fetch(`${getBackendUrl()}/api/services/mode`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ yolo: false, ocr: false, mode: 'inactive' }),
    }).catch(() => {});
  }, [medicine]);

  // Keep heavy Python services (YOLO / OCR) off when not needed by the active mode
  useEffect(() => {
    fetch(`${getBackendUrl()}/api/services/mode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ yolo: isYoloNeeded, ocr: isOcrNeeded, mode: activeMode }),
    }).catch(() => {});
  }, [isYoloNeeded, isOcrNeeded, activeMode]);

  // Register on-demand single scan & frame capture triggers on Navidoor store
  useEffect(() => {
    const store = useNavidoorStore.getState();
    store.setSingleScanHandler(() => {
      continuousVisionManager.forceScan();
    });
    store.setFrameCaptureHandler((opts) => continuousVisionManager.captureFrameBase64(opts));
    store.setWaitForLiveOcr(() => continuousVisionManager.waitForLiveOcr());
    return () => {
      const s = useNavidoorStore.getState();
      s.setSingleScanHandler(null);
      s.setFrameCaptureHandler(null);
      s.setWaitForLiveOcr(null);
    };
  }, []);

  const renderNativeCamera = () => {
    if (isSimulatedCamera) {
      return (
        <View style={styles.nativeCameraContainer}>
          <View style={styles.cameraRoomBackground}>
            <View style={styles.gridLineHorizontal} />
            <View style={styles.gridLineVertical} />

            <View style={styles.simulatedRoomCenter}>
              <View style={styles.depthRingLarge} />
              <View style={styles.depthRingMedium} />
              <View style={styles.depthRingCenter} />
            </View>

            <TouchableOpacity 
              style={styles.simulationBanner}
              onPress={() => {
                setSimulatedCamera(false);
                speak('Switching to live camera view.');
              }}
              accessibilityLabel="Simulated camera mode banner. Tap to switch to live camera."
              accessibilityRole="button"
            >
              <Text style={styles.simulationBannerText}>⚡ Simulated Mode active. Tap for Live Camera.</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (!permission) {
      return (
        <View style={[styles.permissionContainer, medicine && styles.inlinePermission]}>
          <Text style={styles.permissionText}>Initializing camera permissions...</Text>
        </View>
      );
    }

    if (!permission.granted) {
      return (
        <View style={[styles.permissionContainer, medicine && styles.inlinePermission]}>
          <ShieldAlert size={48} color="#E11D48" style={{ marginBottom: 16 }} />
          <Text style={styles.permissionTitle}>Camera Access Needed</Text>
          <Text style={styles.permissionText}>
            NAVIDOOR requires live camera access to detect obstacles, read text, scan medicines, and provide real-time spatial navigation.
          </Text>
          <TouchableOpacity 
            style={[styles.grantButton, medicine && styles.inlinePermissionButton]}
            onPress={async () => {
              const res = await requestPermission();
              if (res.granted) {
                speak('Camera permission granted. Live AI vision active.');
              }
            }}
            accessibilityLabel="Grant Camera Access Button"
            accessibilityRole="button"
            >
            <CameraIcon size={20} color="#FFFFFF" />
            <Text style={[styles.grantButtonText, medicine && styles.inlinePermissionText]}>Grant Camera Access</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.simulatedFallbackBtn, medicine && styles.inlinePermissionButton]}
            onPress={() => {
              setSimulatedCamera(true);
              speak('Simulated camera mode activated.');
            }}
            accessibilityLabel="Use Simulated Camera mode"
            accessibilityRole="button"
          >
            <Text style={[styles.simulatedFallbackText, medicine && styles.inlinePermissionText]}>Use Simulated Camera Instead</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (activeMode === 'read') {
      return foreground ? (
        <ReadCamera key={cameraFacing} facing={cameraFacing} enableTorch={torchOn}
          style={zoomed ? styles.zoomedCamera : styles.cameraView}
          pictureSize={Platform.OS === 'android' ? '1600x1200' : undefined}
          onReadyChange={setReadCameraReady} />
      ) : null;
    }

    // Permission granted: Render live Expo CameraView at full native quality with shutter animation disabled
    return (
      <CameraView
        ref={(ref) => {
          if (ref && cameraRef.current !== ref) {
            cameraRef.current = ref;
            setCameraRef(ref);
            continuousVisionManager.setCameraRef(ref);
          }
        }}
        style={styles.cameraView}
        facing={cameraFacing}
        enableTorch={torchOn}
        animateShutter={false}
      />
    );
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        if (useNavidoorStore.getState().activeMode === 'navigate') {
          return false;
        }
        return Math.abs(gestureState.dx) > 20 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx < -25) {
          try {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          } catch (e) {}
          useNavidoorStore.getState().cycleNextMode();
        } else if (gestureState.dx > 25) {
          try {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          } catch (e) {}
          useNavidoorStore.getState().cyclePrevMode();
        }
      },
    })
  ).current;

  const preview = isCameraNeeded ? (
    Platform.OS === 'web' ? (
      webCameraError ? (
        <View style={[styles.permissionContainer, medicine && styles.inlinePermission]}>
          <VideoOff size={48} color="#F59E0B" style={{ marginBottom: 16 }} />
          <Text style={styles.permissionTitle}>Web Camera Notice</Text>
          <Text style={styles.permissionText}>
            {webCameraError}
          </Text>
          <TouchableOpacity
            style={[styles.grantButton, medicine && styles.inlinePermissionButton]}
            onPress={() => {
              setSimulatedCamera(true);
              speak('Switched to simulated camera feed for Web testing.');
            }}
            accessibilityLabel="Use Simulated Camera for Web testing"
            accessibilityRole="button"
          >
            <CameraIcon size={20} color="#FFFFFF" />
            <Text style={[styles.grantButtonText, medicine && styles.inlinePermissionText]}>Use Simulated Camera Stream</Text>
          </TouchableOpacity>
        </View>
      ) : (
        // @ts-ignore
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            zIndex: 0,
            backgroundColor: '#0F172A',
          }}
        />
      )
    ) : (
      renderNativeCamera()
    )
  ) : (
    /* Standby slate canvas during profile setup, modal dialogs, or utility panels */
    <View style={styles.solidUtilityCanvas} />
  );

  if (medicine) {
    const hasPreview = Platform.OS === 'web' ? !webCameraError : permission?.granted || isSimulatedCamera;
    return (
      <>
        {isCameraNeeded && (
          <AIVisionOverlay hasPreview={!!hasPreview}>
            <View style={hasPreview ? styles.inlinePreview : undefined}>{preview}</View>
          </AIVisionOverlay>
        )}
        <CapturedPhotoPreviewModal />
      </>
    );
  }

  return (
    <View style={activeMode === 'navigate' ? styles.mapContainer : styles.container} {...panResponder.panHandlers}>
      {activeMode !== 'navigate' && preview}

      {/* Full-screen Map Navigation (independent of hardware camera permission) */}
      {isMapMode && <NavigationMap />}

      {foreground && activeMode === 'read' && phoneOcr && supportsLocal(activeLanguageCode) && (
        <PhoneReader key={activeLanguageCode} language={activeLanguageCode} onState={setPhoneState} />
      )}

      {/* Floating Quick Action Controls Overlay - only when camera is needed */}
      {isCameraNeeded && <CameraControlsOverlay />}

      {/* Vision Overlay (Scoped to active vision modes when camera is needed) */}
      {isCameraNeeded && (
        <AIVisionOverlay
          signZoom={signZoom}
          onToggleSignZoom={Platform.OS !== 'web' && !isSimulatedCamera && permission?.granted
            ? () => setSignZoom(value => !value)
            : undefined}
        />
      )}

      {/* Captured Photo Scan Preview Modal */}
      <CapturedPhotoPreviewModal />
    </View>
  );
};

const styles = StyleSheet.create({
  zoomedCamera: {
    position: 'absolute',
    top: '-50%',
    left: '-50%',
    width: '200%',
    height: '200%',
  },
  mapContainer: { flex: 1, minHeight: 0 },
  inlinePreview: { width: '100%', aspectRatio: 16 / 9 },
  inlinePermission: { flex: 0, padding: 16 },
  inlinePermissionButton: { minHeight: ACCESSIBILITY.minTouchTargetSize, justifyContent: 'center' },
  inlinePermissionText: { flexShrink: 1, textAlign: 'center' },
  container: {
    overflow: 'hidden',
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#CBD5E1',
  },
  cameraView: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  nativeCameraContainer: {
    flex: 1,
    backgroundColor: '#CBD5E1',
  },
  permissionContainer: {
    flex: 1,
    backgroundColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  permissionTitle: {
    color: '#0F172A',
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 10,
    textAlign: 'center',
  },
  permissionText: {
    color: '#475569',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 24,
  },
  grantButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#0284C7',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 30,
    shadowColor: '#0284C7',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 6,
    marginBottom: 16,
  },
  grantButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  simulatedFallbackBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  simulatedFallbackText: {
    color: '#0284C7',
    fontSize: 13,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  simulationBanner: {
    position: 'absolute',
    bottom: 24,
    backgroundColor: '#E2E8F0',
    borderWidth: 1.5,
    borderColor: '#0284C7',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  simulationBannerText: {
    color: '#0284C7',
    fontSize: 12,
    fontWeight: '800',
  },
  cameraRoomBackground: {
    flex: 1,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#CBD5E1',
  },
  gridLineHorizontal: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
    top: '50%',
  },
  gridLineVertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
    left: '50%',
  },
  simulatedRoomCenter: {
    width: 300,
    height: 300,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  depthRingLarge: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    borderWidth: 1.5,
    borderColor: 'rgba(2, 132, 199, 0.25)',
  },
  depthRingMedium: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 1.5,
    borderColor: 'rgba(2, 132, 199, 0.35)',
  },
  depthRingCenter: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    borderColor: '#0284C7',
  },
  solidUtilityCanvas: {
    flex: 1,
    backgroundColor: '#CBD5E1',
  },
});

