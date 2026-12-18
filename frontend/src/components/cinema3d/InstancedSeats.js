import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Dark QFX movie hall leather/velvet seat palette
const COLOR_STANDARD = new THREE.Color('#3b141a');
const COLOR_PREMIUM = new THREE.Color('#4a1924');
const COLOR_VIP = new THREE.Color('#2c1d3d');
const COLOR_RECLINER = new THREE.Color('#382018');
const COLOR_COUPLE = new THREE.Color('#4f172b');
const COLOR_ACCESSIBLE = new THREE.Color('#1d445c');
const COLOR_SELECTED_CART = new THREE.Color('#2ee57b');
const COLOR_WHITE_HIGHLIGHT = new THREE.Color('#f8fafc');
const COLOR_RESERVED = new THREE.Color('#9a3412');
const COLOR_DIMMED = new THREE.Color('#14141a');

function createSeatLabels(seats, screenZ) {
  if (!seats.length || typeof document === 'undefined') return null;

  const tileSize = 64;
  const columns = Math.ceil(Math.sqrt(seats.length));
  const rows = Math.ceil(seats.length / columns);
  const canvas = document.createElement('canvas');
  canvas.width = columns * tileSize;
  canvas.height = rows * tileSize;
  const context = canvas.getContext('2d');
  if (!context) return null;

  const plane = new THREE.PlaneGeometry(0.44, 0.15);
  const geometries = [];
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3(1, 1, 1);

  seats.forEach((seat, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const label = `${seat.rowLabel || ''}${seat.seatNumber ?? ''}` || seat.id;
    const x = column * tileSize;
    const y = row * tileSize;

    context.fillStyle = '#090b11';
    context.fillRect(x, y, tileSize, tileSize);
    context.strokeStyle = '#e2e8f0';
    context.lineWidth = 3;
    context.strokeRect(x + 2, y + 2, tileSize - 4, tileSize - 4);
    context.fillStyle = '#f8fafc';
    context.font = `bold ${Math.max(16, Math.min(30, 180 / label.length))}px Arial, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(label, x + tileSize / 2, y + tileSize / 2, tileSize - 8);

    const geometry = plane.clone();
    const uv = geometry.getAttribute('uv');
    for (let uvIndex = 0; uvIndex < uv.count; uvIndex += 1) {
      uv.setXY(
        uvIndex,
        (column + uv.getX(uvIndex)) / columns,
        (rows - row - 1 + uv.getY(uvIndex)) / rows
      );
    }
    uv.needsUpdate = true;

    const yaw = Math.atan2(-seat.x, screenZ - seat.z) + Math.PI;
    position.set(seat.x, seat.y + 0.82, seat.z + 0.32);
    quaternion.setFromEuler(new THREE.Euler(0, yaw, 0));
    matrix.compose(position, quaternion, scale);
    geometry.applyMatrix4(matrix);
    geometries.push(geometry);
  });

  plane.dispose();
  const geometry = mergeGeometries(geometries);
  geometries.forEach((item) => item.dispose());
  if (!geometry) return null;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return { geometry, texture };
}

export const InstancedSeats = ({
  seats,
  dimensions,
  bookedSet,
  mySelectedSet,
  otherReservedSet,
  recommendedSet,
  hoveredSeatId,
  focusedSeatId,
  showRecommendations,
  categoryFilter,
  onHoverSeat,
  onClickSeat,
}) => {
  const cushionRef = useRef(null);
  const backrestPadRef = useRef(null);
  const darkShellRef = useRef(null);
  const cupHolderRef = useRef(null);
  const ledTrimRef = useRef(null);
  const recBeaconRef = useRef(null);

  const pointerDownPos = useRef(null);
  const lastHoverMove = useRef(0);
  const seatLabels = useMemo(
    () => createSeatLabels(seats, dimensions.screenZ),
    [seats, dimensions.screenZ]
  );

  const geometries = useMemo(() => {
    const cushionShape = new THREE.Shape();
    const cw = 0.28;
    const cd = 0.25;
    cushionShape.moveTo(-cw, -cd);
    cushionShape.lineTo(cw, -cd);
    cushionShape.lineTo(cw, cd);
    cushionShape.lineTo(-cw, cd);
    cushionShape.closePath();

    const cushionGeo = new THREE.ExtrudeGeometry(cushionShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    cushionGeo.rotateX(Math.PI / 2);
    cushionGeo.translate(0, 0.36, 0);

    const padLower = new THREE.BoxGeometry(0.54, 0.56, 0.08);
    padLower.translate(0, 0.68, 0.19);
    const padHead = new THREE.BoxGeometry(0.46, 0.16, 0.09);
    padHead.translate(0, 0.99, 0.18);
    const backrestPadGeo = mergeGeometries([padLower, padHead]);
    padLower.dispose();
    padHead.dispose();

    // Dark matte-ebony / espresso cinema seatback shell, armrests & pedestals
    const backWood = new THREE.BoxGeometry(0.58, 0.72, 0.05);
    backWood.translate(0, 0.72, 0.25);
    const topCapWood = new THREE.BoxGeometry(0.56, 0.06, 0.09);
    topCapWood.translate(0, 1.07, 0.22);
    const leftArm = new THREE.BoxGeometry(0.08, 0.07, 0.48);
    leftArm.translate(-0.33, 0.52, 0.03);
    const rightArm = new THREE.BoxGeometry(0.08, 0.07, 0.48);
    rightArm.translate(0.33, 0.52, 0.03);
    const leftLeg = new THREE.BoxGeometry(0.07, 0.52, 0.1);
    leftLeg.translate(-0.33, 0.26, 0.18);
    const rightLeg = new THREE.BoxGeometry(0.07, 0.52, 0.1);
    rightLeg.translate(0.33, 0.26, 0.18);
    const basePedestal = new THREE.BoxGeometry(0.38, 0.24, 0.28);
    basePedestal.translate(0, 0.12, 0.04);
    const darkShellGeo = mergeGeometries([
      backWood,
      topCapWood,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      basePedestal,
    ]);
    backWood.dispose();
    topCapWood.dispose();
    leftArm.dispose();
    rightArm.dispose();
    leftLeg.dispose();
    rightLeg.dispose();
    basePedestal.dispose();

    const cupGeo = new THREE.CylinderGeometry(0.042, 0.038, 0.05, 10);
    cupGeo.translate(0.33, 0.55, -0.15);

    const ledGeo = new THREE.BoxGeometry(0.46, 0.028, 0.036);
    ledGeo.translate(0, 0.22, -0.22);

    const beaconGeo = new THREE.OctahedronGeometry(0.07, 0);

    return { cushionGeo, backrestPadGeo, darkShellGeo, cupGeo, ledGeo, beaconGeo };
  }, []);

  useEffect(() => {
    return () => {
      geometries.cushionGeo.dispose();
      geometries.backrestPadGeo.dispose();
      geometries.darkShellGeo.dispose();
      geometries.cupGeo.dispose();
      geometries.ledGeo.dispose();
      geometries.beaconGeo.dispose();
    };
  }, [geometries]);

  useEffect(
    () => () => {
      seatLabels?.geometry.dispose();
      seatLabels?.texture.dispose();
    },
    [seatLabels]
  );

  const count = seats.length;

  useEffect(() => {
    if (
      !cushionRef.current ||
      !backrestPadRef.current ||
      !darkShellRef.current ||
      !cupHolderRef.current ||
      !ledTrimRef.current
    ) {
      return;
    }

    const dummy = new THREE.Object3D();
    const backDummy = new THREE.Object3D();
    const screenTarget = new THREE.Vector3(0, 0, dimensions.screenZ);

    seats.forEach((seat, idx) => {
      const dx = screenTarget.x - seat.x;
      const dz = screenTarget.z - seat.z;
      const yaw = Math.atan2(dx, dz) + Math.PI;

      const isWide = seat.category === 'Recliner' || seat.category === 'Couple';
      const scaleX = seat.category === 'Couple' ? 1.18 : seat.category === 'Recliner' ? 1.1 : 1.0;

      dummy.position.set(seat.x, seat.y, seat.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(scaleX, 1, isWide ? 1.08 : 1);
      dummy.updateMatrix();

      cushionRef.current.setMatrixAt(idx, dummy.matrix);
      cupHolderRef.current.setMatrixAt(idx, dummy.matrix);
      ledTrimRef.current.setMatrixAt(idx, dummy.matrix);

      backDummy.position.set(seat.x, seat.y, seat.z);
      backDummy.rotation.set(
        seat.category === 'Recliner' ? 0.18 : seat.category === 'VIP' ? 0.12 : 0.06,
        yaw,
        0,
        'YXZ'
      );
      backDummy.scale.set(scaleX, 1, 1);
      backDummy.updateMatrix();
      backrestPadRef.current.setMatrixAt(idx, backDummy.matrix);
      darkShellRef.current.setMatrixAt(idx, backDummy.matrix);

      const isBooked = bookedSet.has(seat.id);
      const isSelected = mySelectedSet.has(seat.id);
      const isReserved = otherReservedSet.has(seat.id);
      const isHoveredOrFocused =
        !isBooked && (hoveredSeatId === seat.id || focusedSeatId === seat.id);
      const isRec = showRecommendations && recommendedSet.has(seat.id) && !isBooked && !isReserved;
      const matchesFilter = categoryFilter === 'ALL' || seat.category === categoryFilter;

      let fabricColor = COLOR_STANDARD;
      let ledColor = new THREE.Color('#271216');

      if (isSelected) {
        fabricColor = COLOR_SELECTED_CART;
        ledColor = COLOR_SELECTED_CART;
      } else if (isHoveredOrFocused) {
        fabricColor = COLOR_WHITE_HIGHLIGHT;
        ledColor = COLOR_WHITE_HIGHLIGHT;
      } else if (isReserved) {
        fabricColor = COLOR_RESERVED;
        ledColor = COLOR_RESERVED;
      } else if (!matchesFilter) {
        fabricColor = COLOR_DIMMED;
        ledColor = new THREE.Color('#0f1015');
      } else {
        switch (seat.category) {
          case 'Premium':
            fabricColor = COLOR_PREMIUM;
            ledColor = new THREE.Color('#6b2135');
            break;
          case 'VIP':
            fabricColor = COLOR_VIP;
            ledColor = new THREE.Color('#5b21b6');
            break;
          case 'Recliner':
            fabricColor = COLOR_RECLINER;
            ledColor = new THREE.Color('#7c2d12');
            break;
          case 'Couple':
            fabricColor = COLOR_COUPLE;
            ledColor = new THREE.Color('#831843');
            break;
          case 'Accessible':
            fabricColor = COLOR_ACCESSIBLE;
            ledColor = new THREE.Color('#0284c7');
            break;
          default:
            fabricColor = COLOR_STANDARD;
            ledColor = isRec ? new THREE.Color('#e2e8f0') : new THREE.Color('#4c1d24');
        }
        if (isRec) {
          ledColor = new THREE.Color('#f8fafc');
        }
      }
      if (isBooked) {
        ledColor = new THREE.Color('#271216');
      }

      const finalFabric = fabricColor.clone();
      if (isHoveredOrFocused || isSelected) {
        finalFabric.multiplyScalar(0.95);
      } else {
        finalFabric.multiplyScalar(0.75);
      }

      cushionRef.current.setColorAt(idx, finalFabric);
      backrestPadRef.current.setColorAt(idx, finalFabric);
      ledTrimRef.current.setColorAt(idx, ledColor);
    });

    [cushionRef, backrestPadRef, darkShellRef, cupHolderRef, ledTrimRef].forEach((ref) => {
      if (ref.current) {
        ref.current.instanceMatrix.needsUpdate = true;
        if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
        ref.current.computeBoundingSphere();
      }
    });
  }, [
    seats,
    dimensions.screenZ,
    bookedSet,
    mySelectedSet,
    otherReservedSet,
    recommendedSet,
    hoveredSeatId,
    focusedSeatId,
    showRecommendations,
    categoryFilter,
  ]);

  const recommendedSeatsList = useMemo(
    () =>
      seats.filter(
        (s) =>
          showRecommendations &&
          recommendedSet.has(s.id) &&
          !bookedSet.has(s.id) &&
          !otherReservedSet.has(s.id)
      ),
    [seats, showRecommendations, recommendedSet, bookedSet, otherReservedSet]
  );

  const beaconDummy = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    if (!recBeaconRef.current || recommendedSeatsList.length === 0) return;
    const t = clock.getElapsedTime();
    recommendedSeatsList.forEach((seat, idx) => {
      beaconDummy.position.set(seat.x, seat.y + 1.32 + Math.sin(t * 2.2 + idx) * 0.04, seat.z);
      beaconDummy.rotation.set(0, t * 1.2, 0);
      beaconDummy.updateMatrix();
      recBeaconRef.current.setMatrixAt(idx, beaconDummy.matrix);
    });
    recBeaconRef.current.instanceMatrix.needsUpdate = true;
  });

  const handlePointerMove = (e) => {
    e.stopPropagation();
    const now = performance.now();
    if (now - lastHoverMove.current < 32) return;
    lastHoverMove.current = now;
    if (typeof e.instanceId === 'number' && seats[e.instanceId]) {
      document.body.style.cursor = 'pointer';
      onHoverSeat(seats[e.instanceId]);
    }
  };

  const handlePointerOut = () => {
    document.body.style.cursor = 'default';
    onHoverSeat(null);
  };

  const handlePointerDown = (e) => {
    e.stopPropagation();
    pointerDownPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleClick = (e) => {
    e.stopPropagation();
    if (pointerDownPos.current) {
      const dx = e.clientX - pointerDownPos.current.x;
      const dy = e.clientY - pointerDownPos.current.y;
      if (Math.hypot(dx, dy) > 8) return;
    }
    if (typeof e.instanceId === 'number' && seats[e.instanceId]) {
      onClickSeat(seats[e.instanceId]);
    }
  };

  const activeSeat = useMemo(
    () => seats.find((s) => s.id === (hoveredSeatId || focusedSeatId)),
    [seats, hoveredSeatId, focusedSeatId]
  );

  return (
    <group>
      <instancedMesh
        ref={cushionRef}
        args={[geometries.cushionGeo, undefined, count]}
        userData={{ screenOccluder: true }}
        castShadow
        receiveShadow
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onPointerDown={handlePointerDown}
        onClick={handleClick}
      >
        <meshStandardMaterial roughness={0.78} metalness={0.05} />
      </instancedMesh>

      <instancedMesh
        ref={backrestPadRef}
        args={[geometries.backrestPadGeo, undefined, count]}
        userData={{ screenOccluder: true }}
        castShadow
        receiveShadow
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onPointerDown={handlePointerDown}
        onClick={handleClick}
      >
        <meshStandardMaterial roughness={0.78} metalness={0.05} />
      </instancedMesh>

      {/* Dark Charcoal-Walnut Outer Backrests, Armrests & Pedestals */}
      <instancedMesh
        ref={darkShellRef}
        args={[geometries.darkShellGeo, undefined, count]}
        userData={{ screenOccluder: true }}
        castShadow
        receiveShadow
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onPointerDown={handlePointerDown}
        onClick={handleClick}
      >
        <meshStandardMaterial color="#1f1512" roughness={0.58} metalness={0.12} />
      </instancedMesh>

      <instancedMesh ref={cupHolderRef} args={[geometries.cupGeo, undefined, count]}>
        <meshStandardMaterial color="#18181b" roughness={0.35} metalness={0.65} />
      </instancedMesh>

      <instancedMesh ref={ledTrimRef} args={[geometries.ledGeo, undefined, count]}>
        <meshBasicMaterial />
      </instancedMesh>

      {seatLabels && (
        <mesh geometry={seatLabels.geometry} renderOrder={1}>
          <meshBasicMaterial
            map={seatLabels.texture}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      )}

      {recommendedSeatsList.length > 0 && (
        <instancedMesh
          ref={recBeaconRef}
          args={[geometries.beaconGeo, undefined, recommendedSeatsList.length]}
          frustumCulled={false}
        >
          <meshBasicMaterial color="#e2e8f0" />
        </instancedMesh>
      )}

      {activeSeat && (
        <mesh
          position={[activeSeat.x, activeSeat.y + 0.04, activeSeat.z]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[0.42, 0.52, 32]} />
          <meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
};
