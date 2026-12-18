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
        const target = new THREE.Vector3(0, dimensions.height / 2, midZ);
        const radius = Math.sqrt(
          (dimensions.width / 2) ** 2 +
          (dimensions.depth / 2) ** 2 +
          (dimensions.height / 2) ** 2
        );
        const verticalFov = THREE.MathUtils.degToRad(camera.fov);
        const aspect = Math.max(size.width / Math.max(1, size.height), 0.35);
        const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * aspect);
        const limitingFov = Math.min(verticalFov, horizontalFov);
        const distance = (radius / Math.sin(limitingFov / 2)) * 1.12;
        const direction = new THREE.Vector3(-0.2, 0.42, 0.88).normalize();
        return {
          pos: target.clone().addScaledVector(direction, distance),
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

  const clampCameraInsideAuditorium = () => {
    const minX = -halfW + 1.1;
    const maxX = halfW - 1.1;
    const minZ = dimensions.screenZ + 2.1;
    const maxZ = backWallZ - 1.0;

    if (
      camera.position.x < minX ||
      camera.position.x > maxX ||
      camera.position.z < minZ ||
      camera.position.z > maxZ ||
      camera.position.y > dimensions.height - 0.95
    ) {
      return;
    }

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
      enablePan
      enableZoom
      minDistance={1.4}
      maxDistance={Math.max(80, dimensions.depth * 3)}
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
