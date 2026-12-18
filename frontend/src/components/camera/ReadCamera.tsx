import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CameraView, type CameraViewProps } from 'expo-camera';
import * as FileSystem from 'expo-file-system/legacy';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { continuousVisionManager } from '../../services/continuousVisionManager';

type Props = Pick<CameraViewProps, 'style' | 'facing' | 'enableTorch' | 'pictureSize'> & {
  onReadyChange: (ready: boolean) => void;
};

// A native camera belongs to exactly one Read visit. Wait for the preview
// before publishing it, and discard results from a camera that was detached.
function ReadSession({ onReadyChange, retry, ...props }: Props & { retry: () => void }) {
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(retry, 6000);
    return () => clearTimeout(timer);
  }, [ready, retry]);

  useLayoutEffect(() => {
    const native = camera.current;
    if (!native || !ready) return;
    let active = true;
    let failures = 0;
    let cancel: (() => void) | undefined;
    const handle = {
      async takePictureAsync(options: Parameters<CameraView['takePictureAsync']>[0]) {
        if (!active || cancel) return null;
        let expired = false;
        const interrupted = new Promise<null>(resolve => {
          cancel = () => { expired = true; resolve(null); };
        });
        const timeout = setTimeout(() => cancel?.(), 5000);
        try {
          const capture = native.takePictureAsync(options).then(photo => {
            if (active && !expired) return photo;
            if (photo?.uri) void FileSystem.deleteAsync(photo.uri, { idempotent: true }).catch(() => {});
            return null;
          });
          const photo = await Promise.race([capture, interrupted]);
          if (!active) return null;
          if (photo) failures = 0;
          else if (expired || ++failures >= 2) retry();
          return photo;
        } catch {
          if (active && ++failures >= 2) retry();
          return null;
        } finally {
          clearTimeout(timeout);
          cancel = undefined;
        }
      },
    };
    useNavidoorStore.getState().setCameraRef(handle);
    continuousVisionManager.setCameraRef(handle);
    onReadyChange(true);
    return () => {
      active = false;
      cancel?.();
      const state = useNavidoorStore.getState();
      if (state.cameraRef === handle) {
        state.setCameraRef(null);
        continuousVisionManager.setCameraRef(null);
      }
      onReadyChange(false);
    };
  }, [ready, retry, onReadyChange]);

  return <CameraView {...props} ref={camera} animateShutter={false}
    onCameraReady={() => setReady(true)} onMountError={retry} />;
}

export function ReadCamera(props: Props) {
  const [generation, setGeneration] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retry = useCallback(() => {
    if (timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      setGeneration(value => value + 1);
    }, 500);
  }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return <ReadSession key={generation} {...props} retry={retry} />;
}
