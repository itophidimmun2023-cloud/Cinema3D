import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AuditoriumDimensions, AuditoriumSeatConfig } from '../../../shared/types';

interface AudienceFiguresProps {
  seats: AuditoriumSeatConfig[];
  dimensions: AuditoriumDimensions;
  bookedSet: Set<string>;
  mySelectedSet: Set<string>;
}

const JACKET_COLORS = [
  new THREE.Color('#1e293b'),
  new THREE.Color('#27272a'),
  new THREE.Color('#3b1d2a'),
  new THREE.Color('#1c332d'),
  new THREE.Color('#2e233a'),
  new THREE.Color('#33251b'),
];

const SKIN_COLORS = [
  new THREE.Color('#b6815c'),
  new THREE.Color('#9f6b47'),
  new THREE.Color('#c8936e'),
  new THREE.Color('#8c5b3c'),
];

const HAIR_COLORS = [
  new THREE.Color('#141115'),
  new THREE.Color('#1f1814'),
  new THREE.Color('#0f0e12'),
];

export const AudienceFigures: React.FC<AudienceFiguresProps> = ({
  seats,
  dimensions,
  bookedSet,
  mySelectedSet,
}) => {
  const torsoRef = useRef<THREE.InstancedMesh>(null);
  const headRef = useRef<THREE.InstancedMesh>(null);
  const hairRef = useRef<THREE.InstancedMesh>(null);

  // Sit people naturally in all booked seats (excluding user's own selected seats)
  const seatedViewers = useMemo(() => {
    const booked = seats.filter((s) => bookedSet.has(s.id) && !mySelectedSet.has(s.id));
    if (booked.length > 0) return booked;
    // Fallback showcase viewers in edge/mid seats if show has zero booked seats
    const fallbackIds = new Set(['C5', 'D8', 'E6', 'F9', 'G7', 'H10']);
    return seats.filter((s) => fallbackIds.has(s.id) && !mySelectedSet.has(s.id));
  }, [seats, bookedSet, mySelectedSet]);

  const geometries = useMemo(() => {
    // Seated torso + shoulders + forearms + lower legs/shoes
    const chest = new THREE.CylinderGeometry(0.17, 0.145, 0.42, 10);
    chest.scale(1.18, 1, 0.72);
    chest.translate(0, 0.62, 0.04);

    const shoulders = new THREE.SphereGeometry(0.195, 10, 8);
    shoulders.scale(1.22, 0.56, 0.68);
    shoulders.translate(0, 0.79, 0.05);

    const lap = new THREE.BoxGeometry(0.32, 0.13, 0.34);
    lap.translate(0, 0.44, -0.1);

    const leftLeg = new THREE.CylinderGeometry(0.062, 0.05, 0.38, 8);
    leftLeg.translate(-0.1, 0.21, -0.23);

    const rightLeg = new THREE.CylinderGeometry(0.062, 0.05, 0.38, 8);
    rightLeg.translate(0.1, 0.21, -0.23);

    const leftArm = new THREE.CylinderGeometry(0.048, 0.044, 0.32, 8);
    leftArm.rotateX(Math.PI / 2.4);
    leftArm.translate(-0.26, 0.59, -0.05);

    const rightArm = new THREE.CylinderGeometry(0.048, 0.044, 0.32, 8);
    rightArm.rotateX(Math.PI / 2.4);
    rightArm.translate(0.26, 0.59, -0.05);

    const torsoGeo = mergeGeometries([
      chest,
      shoulders,
      lap,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
    ]);
    chest.dispose();
    shoulders.dispose();
    lap.dispose();
    leftLeg.dispose();
    rightLeg.dispose();
    leftArm.dispose();
    rightArm.dispose();

    // Head + neck
    const neck = new THREE.CylinderGeometry(0.048, 0.055, 0.1, 8);
    neck.translate(0, 0.87, 0.03);
    const skull = new THREE.SphereGeometry(0.108, 12, 10);
    skull.scale(0.92, 1.06, 0.98);
    skull.translate(0, 0.97, 0.02);
    const headGeo = mergeGeometries([neck, skull]);
    neck.dispose();
    skull.dispose();

    // Hair / dark beanie silhouette
    const hairGeo = new THREE.SphereGeometry(0.114, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
    hairGeo.scale(0.95, 1.04, 1.02);
    hairGeo.rotateX(-0.22);
    hairGeo.translate(0, 0.99, 0.035);

    return { torsoGeo, headGeo, hairGeo };
  }, []);

  useEffect(() => {
    return () => {
      geometries.torsoGeo.dispose();
      geometries.headGeo.dispose();
      geometries.hairGeo.dispose();
    };
  }, [geometries]);

  const count = seatedViewers.length;

  useEffect(() => {
    if (count === 0 || !torsoRef.current || !headRef.current || !hairRef.current) return;
    const dummy = new THREE.Object3D();

    seatedViewers.forEach((seat, idx) => {
      const dx = -seat.x;
      const dz = dimensions.screenZ - seat.z;
      const yaw = Math.atan2(dx, dz) + Math.PI;
      const heightScale = 0.95 + ((idx * 37) % 10) * 0.012;

      dummy.position.set(seat.x, seat.y, seat.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, heightScale, 1);
      dummy.updateMatrix();

      torsoRef.current!.setMatrixAt(idx, dummy.matrix);
      headRef.current!.setMatrixAt(idx, dummy.matrix);
      hairRef.current!.setMatrixAt(idx, dummy.matrix);

      torsoRef.current!.setColorAt(idx, JACKET_COLORS[idx % JACKET_COLORS.length]);
      headRef.current!.setColorAt(idx, SKIN_COLORS[idx % SKIN_COLORS.length]);
      hairRef.current!.setColorAt(idx, HAIR_COLORS[idx % HAIR_COLORS.length]);
    });

    [torsoRef, headRef, hairRef].forEach((ref) => {
      if (ref.current) {
        ref.current.instanceMatrix.needsUpdate = true;
        if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
        ref.current.computeBoundingSphere();
      }
    });
  }, [seatedViewers, count, dimensions.screenZ]);

  const animDummy = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    if (count === 0 || !headRef.current || !hairRef.current) return;
    const t = clock.getElapsedTime();
    seatedViewers.forEach((seat, idx) => {
      const dx = -seat.x;
      const dz = dimensions.screenZ - seat.z;
      const yaw = Math.atan2(dx, dz) + Math.PI;
      const heightScale = 0.95 + ((idx * 37) % 10) * 0.012;
      const bob = Math.sin(t * 1.1 + idx * 1.7) * 0.005;
      const subtleTurn = Math.sin(t * 0.45 + idx * 2.3) * 0.045;

      animDummy.position.set(seat.x, seat.y + bob, seat.z);
      animDummy.rotation.set(0, yaw + subtleTurn, 0);
      animDummy.scale.set(1, heightScale, 1);
      animDummy.updateMatrix();

      headRef.current!.setMatrixAt(idx, animDummy.matrix);
      hairRef.current!.setMatrixAt(idx, animDummy.matrix);
    });
    headRef.current.instanceMatrix.needsUpdate = true;
    hairRef.current.instanceMatrix.needsUpdate = true;
  });

  if (count === 0) return null;

  return (
    <group>
      <instancedMesh
        ref={torsoRef}
        args={[geometries.torsoGeo, undefined, count]}
        castShadow
        receiveShadow
        raycast={() => null}
      >
        <meshStandardMaterial roughness={0.85} metalness={0.05} />
      </instancedMesh>
      <instancedMesh
        ref={headRef}
        args={[geometries.headGeo, undefined, count]}
        castShadow
        raycast={() => null}
      >
        <meshStandardMaterial roughness={0.68} metalness={0.04} />
      </instancedMesh>
      <instancedMesh
        ref={hairRef}
        args={[geometries.hairGeo, undefined, count]}
        raycast={() => null}
      >
        <meshStandardMaterial roughness={0.9} metalness={0.02} />
      </instancedMesh>
    </group>
  );
};
