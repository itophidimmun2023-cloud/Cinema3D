import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { AuditoriumDimensions, AuditoriumSeatConfig } from '../../../shared/types';

export type CameraPreset =
  | 'overview'
  | 'front'
  | 'side'
  | 'birdseye'
  | 'screen'
  | 'seat';

interface CameraRigProps {
  preset: CameraPreset;
  presetNonce: number;
  selectedSeat: AuditoriumSeatConfig | null;
  dimensions: AuditoriumDimensions;
  isSoftwareGl: boolean;
}

export const CameraRig: React.FC<CameraRigProps> = ({
  preset,
  presetNonce,
  selectedSeat,
  dimensions,
  isSoftwareGl,
}) => {
  const { camera, size } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const activeTweenRef = useRef<gsap.core.Tween | null>(null);
  const targetTweenRef = useRef<gsap.core.Tween | null>(null);

  const aspect = size.height > 0 ? size.width / size.height : 1.77;
  const isPortrait = aspect < 0.85;
  const isCompactWidth = size.width < 768;

  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera && size.height > 0) {
      const targetFov =
        aspect < 0.62 ? 74 : aspect < 0.85 ? 68 : aspect < 1.05 ? 60 : aspect < 1.35 ? 55 : 52;
      if (Math.abs(camera.fov - targetFov) > 0.1) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
    }
  }, [camera, aspect, size.height]);

  const halfW = dimensions.width / 2;
  const backWallZ = dimensions.screenZ + dimensions.depth;
  const screenTargetY = dimensions.screenCenterY;
  const screenTargetZ = dimensions.screenZ + 0.2;
  const lastRowY = 0.25 + (dimensions.rows - 1) * dimensions.tierRise;
  const lastRowZ = dimensions.screenZ + 5.8 + (dimensions.rows - 1) * dimensions.rowSpacing;

  const getPresetVectors = (p: CameraPreset, seat: AuditoriumSeatConfig | null) => {
    const midZ = dimensions.screenZ + dimensions.depth * 0.52;
    switch (p) {
      case 'front':
        return {
          pos: new THREE.Vector3(0, isPortrait ? 3.2 : 2.6, dimensions.screenZ + 4.4),
          target: new THREE.Vector3(0, 3.6, backWallZ - 4.0),
        };
      case 'side':
        return {
          pos: new THREE.Vector3(
            halfW - (isPortrait ? 1.5 : 2.0),
            isPortrait ? 6.6 : 5.8,
            midZ + (isPortrait ? 3.2 : 1.5)
          ),
          target: new THREE.Vector3(0, 4.0, dimensions.screenZ + 6.5),
        };
      case 'birdseye':
        return {
          pos: new THREE.Vector3(0, dimensions.height - 1.2, midZ + (isPortrait ? 6.0 : 4.5)),
          target: new THREE.Vector3(0, 2.2, dimensions.screenZ + 4.6),
        };
      case 'screen':
        return {
          pos: new THREE.Vector3(0, isPortrait ? 5.2 : 4.6, dimensions.screenZ + (isPortrait ? 16.5 : 12.6)),
          target: new THREE.Vector3(0, screenTargetY, screenTargetZ),
        };
      case 'seat':
        if (seat) {
          // Exact seated eye-level sightline looking over the seatbacks ahead toward the wall screen
          return {
            pos: new THREE.Vector3(seat.x, seat.y + 1.24, seat.z + 0.04),
            target: new THREE.Vector3(0, screenTargetY - 0.1, screenTargetZ),
          };
        }
        return {
          pos: new THREE.Vector3(0, isPortrait ? 5.2 : 4.6, dimensions.screenZ + (isPortrait ? 16.5 : 12.6)),
          target: new THREE.Vector3(0, screenTargetY, screenTargetZ),
        };
      case 'overview':
      default:
        if (isPortrait) {
          // Centered elevated overview so both the full screen wall and seat rows fit inside narrow portrait phones
          return {
            pos: new THREE.Vector3(-2.1, dimensions.height - 2.3, backWallZ - 1.15),
            target: new THREE.Vector3(0, screenTargetY - 1.15, dimensions.screenZ + 4.8),
          };
        }
        return {
          pos: new THREE.Vector3(-halfW + 3.0, dimensions.height - 2.6, backWallZ - 2.0),
          target: new THREE.Vector3(0.8, screenTargetY - 0.8, dimensions.screenZ + 4.6),
        };
    }
  };

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;

    const { pos, target } = getPresetVectors(preset, selectedSeat);

    activeTweenRef.current?.kill();
    targetTweenRef.current?.kill();

    const duration = isSoftwareGl ? 0.55 : 0.95;
    activeTweenRef.current = gsap.to(camera.position, {
      x: pos.x,
      y: pos.y,
      z: pos.z,
      duration,
      ease: 'power3.inOut',
    });

    targetTweenRef.current = gsap.to(controls.target, {
      x: target.x,
      y: target.y,
      z: target.z,
      duration,
      ease: 'power3.inOut',
      onUpdate: () => controls.update(),
    });

    return () => {
      activeTweenRef.current?.kill();
      targetTweenRef.current?.kill();
    };
  }, [preset, presetNonce, selectedSeat?.id, isPortrait]);

  const clampCameraInsideAuditorium = () => {
    const minX = -halfW + 1.1;
    const maxX = halfW - 1.1;
    const minZ = dimensions.screenZ + 2.1;
    const maxZ = backWallZ - 1.0;

    camera.position.x = THREE.MathUtils.clamp(camera.position.x, minX, maxX);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, minZ, maxZ);

    const rowApprox = Math.max(
      0,
      Math.min(
        dimensions.rows - 1,
        (camera.position.z - (dimensions.screenZ + 5.8)) / dimensions.rowSpacing
      )
    );
    const minBehindLastRowY = lastRowY + 1.55;
    const floorHeightAtZ =
      camera.position.z > lastRowZ - 0.4
        ? minBehindLastRowY
        : camera.position.z < dimensions.screenZ + 5.0
          ? 1.05
          : 0.25 + rowApprox * dimensions.tierRise + 1.15;

    camera.position.y = THREE.MathUtils.clamp(
      camera.position.y,
      floorHeightAtZ,
      dimensions.height - 0.95
    );
  };

  useFrame(() => {
    clampCameraInsideAuditorium();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping={!isSoftwareGl}
      dampingFactor={0.07}
      enablePan
      enableZoom
      rotateSpeed={isCompactWidth ? 0.72 : 1}
      zoomSpeed={isCompactWidth ? 0.9 : 1}
      panSpeed={0.8}
      touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
      minDistance={1.4}
      maxDistance={25}
      maxPolarAngle={Math.PI * 0.62}
      minPolarAngle={0.18}
      onStart={() => {
        activeTweenRef.current?.kill();
        targetTweenRef.current?.kill();
      }}
      onChange={clampCameraInsideAuditorium}
    />
  );
};
