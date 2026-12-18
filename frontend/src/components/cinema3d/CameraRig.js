import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';

export const CameraRig = ({
  preset,
  presetNonce,
  selectedSeat,
  dimensions,
  isSoftwareGl,
}) => {
  const { camera, size } = useThree();
  const controlsRef = useRef(null);
  const activeTweenRef = useRef(null);
  const targetTweenRef = useRef(null);

  const halfW = dimensions.width / 2;
  const backWallZ = dimensions.screenZ + dimensions.depth;
  const screenTargetY = dimensions.screenCenterY + 0.35;
  const screenTargetZ = dimensions.screenZ + 0.2;

  const getPresetVectors = (p, seat) => {
    const midZ = dimensions.screenZ + dimensions.depth * 0.52;
    switch (p) {
      case 'front':
        return {
          pos: new THREE.Vector3(0, 2.4, dimensions.screenZ + 4.2),
          target: new THREE.Vector3(0, 3.2, backWallZ - 4.0),
        };
      case 'side':
        return {
          pos: new THREE.Vector3(halfW - 2.0, 5.2, midZ + 1.5),
          target: new THREE.Vector3(0, 2.8, dimensions.screenZ + 6.5),
        };
      case 'birdseye':
        return {
          pos: new THREE.Vector3(0, dimensions.height - 1.3, midZ + 4.5),
          target: new THREE.Vector3(0, 1.5, dimensions.screenZ + 5.0),
        };
      case 'screen':
        return {
          pos: new THREE.Vector3(0, 3.9, dimensions.screenZ + 12.2),
          target: new THREE.Vector3(0, screenTargetY, screenTargetZ),
        };
      case 'seat':
        if (seat) {
          return {
            pos: new THREE.Vector3(seat.x, seat.y + 1.24, seat.z + 0.04),
            target: new THREE.Vector3(0, screenTargetY - 0.15, screenTargetZ),
          };
        }
        return {
          pos: new THREE.Vector3(0, 3.9, dimensions.screenZ + 12.2),
          target: new THREE.Vector3(0, screenTargetY, screenTargetZ),
        };
      case 'overview':
      default: {
        const mobileOverview = size.width < 768;
        const target = new THREE.Vector3(
          0,
          dimensions.height * (mobileOverview ? 0.42 : 0.43),
          dimensions.screenZ + dimensions.depth * (mobileOverview ? 0.02 : 0.28)
        );
        const pos = new THREE.Vector3(
          0,
          dimensions.height * (mobileOverview ? 0.55 : 0.54),
          backWallZ - (mobileOverview ? 1.2 : 1.8)
        );
        return {
          pos,
          target,
        };
      }
    }
  };

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;

    const { pos, target } = getPresetVectors(preset, selectedSeat);

    activeTweenRef.current?.kill();
    targetTweenRef.current?.kill();

    const duration = isSoftwareGl ? 0.55 : 1.0;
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
  }, [preset, presetNonce, selectedSeat?.id, dimensions, size.width, size.height, camera, isSoftwareGl]);

  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const aspect = Math.max(0.1, size.width / Math.max(1, size.height));
    const mobileOverviewFov = THREE.MathUtils.radToDeg(
      2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(28)) / aspect)
    );
    camera.fov =
      preset === 'overview' && size.width < 768
        ? THREE.MathUtils.clamp(mobileOverviewFov, 58, 102)
        : 58;
    camera.updateProjectionMatrix();
  }, [camera, preset, size.width, size.height]);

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
    const floorHeightAtZ =
      camera.position.z < dimensions.screenZ + 5.0
        ? 0.95
        : 0.25 + rowApprox * dimensions.tierRise + 0.95;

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
      rotateSpeed={0.55}
      enablePan={false}
      enableZoom
      minDistance={1.4}
      maxDistance={Math.max(18, dimensions.depth * (size.width < 768 ? 1 : 0.7))}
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
