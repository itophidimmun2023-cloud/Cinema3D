import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Play, Volume2 } from 'lucide-react';
import {
  createAcousticWallTexture,
  createCarpetTexture,
  createCeilingCanopyTexture,
  createDynamicScreenTexture,
  createExitSignTexture,
  createHallSignTexture,
  createWoodPanelTexture,
} from './textures.js';

const _vObj = new THREE.Vector3();
const _vCam = new THREE.Vector3();
const _vDir = new THREE.Vector3();

function cssEpsilon(value) {
  return Math.abs(value) < 1e-10 ? 0 : value;
}

function getCssMatrix(matrix, multipliers, prepend = '') {
  let matrix3d = 'matrix3d(';
  for (let i = 0; i !== 16; i++) {
    matrix3d += cssEpsilon(multipliers[i] * matrix.elements[i]) + (i !== 15 ? ',' : ')');
  }
  return prepend + matrix3d;
}

const CAMERA_MULTIPLIERS = [1, -1, 1, 1, 1, -1, 1, 1, 1, -1, 1, 1, 1, -1, 1, 1];
const getCameraCssMatrix = (matrix) => getCssMatrix(matrix, CAMERA_MULTIPLIERS);
const getObjectCssMatrix = (matrix, factor) =>
  getCssMatrix(
    matrix,
    [
      1 / factor,
      1 / factor,
      1 / factor,
      1,
      -1 / factor,
      -1 / factor,
      -1 / factor,
      -1,
      1 / factor,
      1 / factor,
      1 / factor,
      1,
      1,
      1,
      1,
      1,
    ],
    'translate(-50%,-50%)'
  );

let ytApiPromise = null;

function loadYouTubeIframeApi() {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      resolve();
    };
    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
    const timer = window.setInterval(() => {
      if (window.YT && window.YT.Player) {
        window.clearInterval(timer);
        resolve();
      }
    }, 150);
  });

  return ytApiPromise;
}

export function extractYouTubeId(url) {
  if (!url) return null;
  const embedMatch = url.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]{6,})/);
  if (embedMatch) return embedMatch[1];
  const watchMatch = url.match(/[?&]v=([a-zA-Z0-9_-]{6,})/);
  if (watchMatch) return watchMatch[1];
  const shortMatch = url.match(/youtu\.be\/([a-zA-Z0-9_-]{6,})/);
  if (shortMatch) return shortMatch[1];
  return null;
}

export const YouTube3DScreen = ({
  youtubeId,
  movieTitle,
  pxW,
  pxH,
  trailerPlaying,
  trailerMuted,
  trailerInteractive,
  hallVolume,
  onStartWithSound,
  onControllerReady,
  onPlaybackSync,
  onError,
}) => {
  const iframeRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const initialVideoId = useMemo(() => youtubeId, []);
  const currentVideoIdRef = useRef(initialVideoId);
  const [ytReady, setYtReady] = useState(false);

  const mutedRef = useRef(trailerMuted);
  const playingRef = useRef(trailerPlaying);
  const volumeRef = useRef(hallVolume);
  const onControllerReadyRef = useRef(onControllerReady);
  const onPlaybackSyncRef = useRef(onPlaybackSync);
  const onErrorRef = useRef(onError);
  mutedRef.current = trailerMuted;
  playingRef.current = trailerPlaying;
  volumeRef.current = hallVolume;
  onControllerReadyRef.current = onControllerReady;
  onPlaybackSyncRef.current = onPlaybackSync;
  onErrorRef.current = onError;

  const embedOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const initialSrc = useMemo(
    () =>
      `https://www.youtube.com/embed/${initialVideoId}?enablejsapi=1&autoplay=1&mute=1&controls=1&playsinline=1&rel=0&modestbranding=1&loop=1&playlist=${initialVideoId}&origin=${encodeURIComponent(embedOrigin)}`,
    [initialVideoId, embedOrigin]
  );

  const postCmd = (func, args = []) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  };

  useEffect(() => {
    let cancelled = false;

    const controllerFallback = {
      play: () => {
        ytPlayerRef.current?.playVideo?.();
        postCmd('playVideo');
      },
      pause: () => {
        ytPlayerRef.current?.pauseVideo?.();
        postCmd('pauseVideo');
      },
      unMuteAndPlay: (vol) => {
        if (ytPlayerRef.current?.unMute) {
          ytPlayerRef.current.unMute();
          ytPlayerRef.current.setVolume(vol);
          ytPlayerRef.current.playVideo();
        }
        postCmd('unMute');
        postCmd('setVolume', [vol]);
        postCmd('playVideo');
      },
      mute: () => {
        ytPlayerRef.current?.mute?.();
        postCmd('mute');
      },
      setVolume: (vol) => {
        ytPlayerRef.current?.setVolume?.(vol);
        postCmd('setVolume', [vol]);
      },
    };
    onControllerReadyRef.current(controllerFallback);

    loadYouTubeIframeApi().then(() => {
      if (cancelled || !iframeRef.current || !window.YT?.Player) return;
      try {
        const player = new window.YT.Player(iframeRef.current, {
          events: {
            onReady: (ev) => {
              if (cancelled) return;
              ytPlayerRef.current = ev.target;
              setYtReady(true);
              ev.target.setVolume(volumeRef.current);
              if (mutedRef.current) {
                ev.target.mute();
              } else {
                ev.target.unMute();
              }
              if (playingRef.current) {
                ev.target.playVideo();
              }
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              if (ev.data === 1) {
                onPlaybackSyncRef.current(true);
              } else if (ev.data === 2) {
                onPlaybackSyncRef.current(false);
              } else if (ev.data === 0) {
                ev.target.playVideo();
              }
            },
            onError: () => {
              if (!cancelled) onErrorRef.current();
            },
          },
        });
        ytPlayerRef.current = player;
      } catch {
        // postMessage controllerFallback remains active
      }
    });

    return () => {
      cancelled = true;
      onControllerReadyRef.current(null);
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore cleanup errors
        }
        ytPlayerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (currentVideoIdRef.current !== youtubeId) {
      currentVideoIdRef.current = youtubeId;
      if (ytPlayerRef.current && ytReady) {
        ytPlayerRef.current.loadVideoById({ videoId: youtubeId });
      } else {
        postCmd('loadVideoById', [youtubeId]);
      }
      if (mutedRef.current) {
        postCmd('mute');
      } else {
        postCmd('unMute');
        postCmd('setVolume', [volumeRef.current]);
      }
      if (playingRef.current) {
        postCmd('playVideo');
      }
    }
  }, [youtubeId, ytReady]);

  useEffect(() => {
    if (ytPlayerRef.current && ytReady) {
      ytPlayerRef.current.setVolume(hallVolume);
    } else {
      postCmd('setVolume', [hallVolume]);
    }
  }, [hallVolume, ytReady]);

  return (
    <div
      style={{
        width: `${pxW}px`,
        height: `${pxH}px`,
        backgroundColor: '#040508',
        overflow: 'hidden',
        position: 'relative',
        boxShadow: '0 0 60px rgba(0,0,0,0.9)',
        pointerEvents: trailerInteractive || trailerMuted || !trailerPlaying ? 'auto' : 'none',
      }}
    >
      <iframe
        ref={iframeRef}
        id="cineverse-youtube-3d-player"
        title={`${movieTitle} YouTube Trailer`}
        src={initialSrc}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        style={{
          width: '100%',
          height: '100%',
          border: '0',
          display: 'block',
          transform: trailerInteractive ? 'scale(1.02)' : 'scale(1.34)',
          transformOrigin: 'center center',
          transition: 'transform 220ms ease',
          pointerEvents: trailerInteractive ? 'auto' : 'none',
        }}
      />

      {(trailerMuted || !trailerPlaying) && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onStartWithSound();
          }}
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'flex-end',
            paddingBottom: '26px',
            background: !trailerPlaying
              ? 'rgba(4, 5, 10, 0.55)'
              : 'linear-gradient(to top, rgba(4,5,10,0.72) 0%, rgba(4,5,10,0) 45%)',
            border: 'none',
            cursor: 'pointer',
            color: '#ffffff',
            pointerEvents: 'auto',
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 20px',
              borderRadius: '6px',
              background: 'rgba(10, 12, 18, 0.82)',
              border: '1px solid rgba(255, 255, 255, 0.45)',
              fontSize: '15px',
              fontWeight: 700,
              letterSpacing: '0.05em',
            }}
          >
            {!trailerPlaying ? <Play size={18} fill="#ffffff" /> : <Volume2 size={18} color="#2ee57b" />}
            <span>
              {!trailerPlaying
                ? `PLAY ${movieTitle.toUpperCase()} TRAILER WITH HALL SOUND`
                : 'CLICK SCREEN TO ENABLE HALL SOUND'}
            </span>
          </span>
        </button>
      )}
    </div>
  );
};

export const AuditoriumEnvironment = ({
  dimensions,
  movieTitle,
  format,
  accentColor,
  posterUrl,
  isSoftwareGl,
  ytError,
  trailerInteractive,
  css3dRefs,
}) => {
  const { gl, scene } = useThree();
  const screenRaycaster = useMemo(() => new THREE.Raycaster(), []);
  const maxAniso = useMemo(
    () => (isSoftwareGl ? 1 : Math.min(8, gl.capabilities.getMaxAnisotropy())),
    [gl, isSoftwareGl]
  );

  const floorTex = useMemo(() => createCarpetTexture(maxAniso), [maxAniso]);
  const woodPanelTex = useMemo(() => createWoodPanelTexture(maxAniso), [maxAniso]);
  const canopyTex = useMemo(() => createCeilingCanopyTexture(maxAniso), [maxAniso]);
  const wallTex = useMemo(() => createAcousticWallTexture(maxAniso), [maxAniso]);
  const exitTex = useMemo(() => createExitSignTexture(), []);
  const hallSignTex = useMemo(() => createHallSignTexture(maxAniso), [maxAniso]);
  const screenBundle = useMemo(
    () => createDynamicScreenTexture(movieTitle, format, accentColor, posterUrl),
    [movieTitle, format, accentColor, posterUrl]
  );

  const screenAnchorRef = useRef(null);
  const screenY = dimensions.screenCenterY + 0.15;
  const screenZ = dimensions.screenZ + 0.2;
  const innerScreenW = Math.max(12, dimensions.screenWidth - 0.4);
  const innerScreenH = innerScreenW * (9 / 16);
  const frameThickness = 0.42;

  const aisleLightsRef = useRef(null);
  const aisleLightPositions = useMemo(() => {
    const pts = [];
    const aisleGap = 1.35;
    const totalAisles = dimensions.aisleAfterColumns.length;
    const totalWidthSpan =
      (dimensions.seatsPerRow - 1) * dimensions.seatSpacing + totalAisles * aisleGap;

    for (let r = 0; r < dimensions.rows; r++) {
      const z = dimensions.screenZ + 5.8 + r * dimensions.rowSpacing;
      const y = 0.25 + r * dimensions.tierRise + 0.03;

      dimensions.aisleAfterColumns.forEach((colAfter) => {
        const aisleIdxBefore = dimensions.aisleAfterColumns.filter((a) => colAfter > a).length;
        const leftSeatX =
          (colAfter - 1) * dimensions.seatSpacing + aisleIdxBefore * aisleGap - totalWidthSpan / 2;
        const aisleCenterX = leftSeatX + (dimensions.seatSpacing + aisleGap) * 0.5;
        pts.push({ x: aisleCenterX - 0.52, y, z });
        pts.push({ x: aisleCenterX + 0.52, y, z });
      });
    }
    return pts;
  }, [dimensions]);

  useEffect(() => {
    if (!aisleLightsRef.current) return;
    const dummy = new THREE.Object3D();
    aisleLightPositions.forEach((pt, idx) => {
      dummy.position.set(pt.x, pt.y, pt.z);
      dummy.updateMatrix();
      aisleLightsRef.current.setMatrixAt(idx, dummy.matrix);
    });
    aisleLightsRef.current.instanceMatrix.needsUpdate = true;
    aisleLightsRef.current.computeBoundingSphere();
  }, [aisleLightPositions]);

  useEffect(() => {
    return () => {
      floorTex.dispose();
      woodPanelTex.dispose();
      canopyTex.dispose();
      wallTex.dispose();
      exitTex.dispose();
      hallSignTex.dispose();
      screenBundle.texture.dispose();
    };
  }, [floorTex, woodPanelTex, canopyTex, wallTex, exitTex, hallSignTex, screenBundle]);

  const lastFrameDraw = useRef(0);
  const lastOcclusionCheck = useRef(0);
  const isOccludedRef = useRef(false);
  useFrame(({ clock, camera, size }) => {
    const t = clock.getElapsedTime();
    if (t - lastFrameDraw.current > (isSoftwareGl ? 0.3 : 0.1)) {
      lastFrameDraw.current = t;
      screenBundle.draw(t);
    }

    const anchor = screenAnchorRef.current;
    const rootEl = css3dRefs.rootRef.current;
    const camEl = css3dRefs.cameraRef.current;
    const objEl = css3dRefs.objectRef.current;
    if (anchor && rootEl && camEl && objEl) {
      camera.updateMatrixWorld();
      anchor.updateWorldMatrix(true, false);

      const objPos = _vObj.setFromMatrixPosition(anchor.matrixWorld);
      const camPos = _vCam.setFromMatrixPosition(camera.matrixWorld);
      const delta = objPos.sub(camPos);
      const camDir = camera.getWorldDirection(_vDir);
      const isBehind = delta.angleTo(camDir) > Math.PI / 2;
      if (trailerInteractive && t - lastOcclusionCheck.current > 0.1) {
        lastOcclusionCheck.current = t;
        isOccludedRef.current = [-0.38, 0, 0.38].some((y) =>
          [-0.4, 0, 0.4].some((x) => {
            const screenPoint = anchor.localToWorld(
              new THREE.Vector3(x * innerScreenW, y * innerScreenH, 0)
            );
            const ray = screenPoint.sub(camPos);
            const screenDistance = ray.length();
            screenRaycaster.set(camPos, ray.normalize());
            screenRaycaster.far = Math.max(0, screenDistance - 0.15);
            return screenRaycaster
              .intersectObjects(scene.children, true)
              .some(({ object }) => object.userData.screenOccluder === true);
          })
        );
      }

      objEl.style.visibility =
        isBehind || (trailerInteractive && isOccludedRef.current) ? 'hidden' : 'visible';

      const widthHalf = size.width / 2;
      const heightHalf = size.height / 2;
      const fov = camera.projectionMatrix.elements[5] * heightHalf;

      rootEl.style.width = `${size.width}px`;
      rootEl.style.height = `${size.height}px`;
      rootEl.style.perspective = `${fov}px`;

      camEl.style.width = `${size.width}px`;
      camEl.style.height = `${size.height}px`;
      camEl.style.transform = `translateZ(${fov}px)${getCameraCssMatrix(camera.matrixWorldInverse)}translate(${widthHalf}px,${heightHalf}px)`;

      objEl.style.transform = getObjectCssMatrix(anchor.matrixWorld, 50);
    }
  });

  const halfW = dimensions.width / 2;
  const backWallZ = dimensions.screenZ + dimensions.depth;
  const midZ = dimensions.screenZ + dimensions.depth / 2;

  const tiers = useMemo(() => {
    const list = [];
    for (let r = 0; r < dimensions.rows; r++) {
      const topY = 0.25 + r * dimensions.tierRise;
      const centerZ = dimensions.screenZ + 5.8 + r * dimensions.rowSpacing;
      list.push({
        y: topY / 2,
        z: centerZ,
        depth: dimensions.rowSpacing + 0.08,
        height: topY,
      });
    }
    return list;
  }, [dimensions]);

  return (
    <group>
      {/* Dark Cinema Hall Carpeted Floor */}
      <mesh position={[0, 0, midZ]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[dimensions.width + 2, dimensions.depth + 2]} />
        <meshStandardMaterial map={floorTex} roughness={0.92} metalness={0.04} />
      </mesh>

      {/* Dark Carpeted Stadium Tiers */}
      {tiers.map((tier, idx) => (
        <mesh key={`tier-${idx}`} position={[0, tier.y, tier.z]} receiveShadow>
          <boxGeometry args={[dimensions.width - 0.3, tier.height, tier.depth]} />
          <meshStandardMaterial map={floorTex} roughness={0.9} metalness={0.04} />
        </mesh>
      ))}

      {/* Dark Walnut Side Balustrade Fascia Walls */}
      {[-halfW + 0.75, halfW - 0.75].map((wx, idx) => (
        <mesh key={`wing-${idx}`} position={[wx, 1.35, midZ + 1.0]} receiveShadow>
          <boxGeometry args={[1.1, 2.3, dimensions.depth * 0.7]} />
          <meshStandardMaterial map={woodPanelTex} roughness={0.62} metalness={0.08} />
        </mesh>
      ))}

      {/* Sleek Low Dark Cinema Screen Apron / Subwoofer Ledge */}
      <mesh position={[0, 0.26, dimensions.screenZ + 1.5]} receiveShadow>
        <boxGeometry args={[dimensions.screenWidth + 3.2, 0.52, 2.4]} />
        <meshStandardMaterial color="#090a0f" roughness={0.85} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.53, dimensions.screenZ + 2.71]}>
        <boxGeometry args={[dimensions.screenWidth + 2.8, 0.035, 0.04]} />
        <meshBasicMaterial color="#d97706" />
      </mesh>

      {/* Dark QFX Cinema Screen Bezel & Live YouTube Screen */}
      <group position={[0, screenY, screenZ]}>
        <mesh position={[0, innerScreenH / 2 + frameThickness / 2, 0]}>
          <boxGeometry args={[innerScreenW + frameThickness * 2, frameThickness, 0.32]} />
          <meshStandardMaterial color="#16100d" roughness={0.55} metalness={0.25} />
        </mesh>
        <mesh position={[0, -innerScreenH / 2 - frameThickness / 2, 0]}>
          <boxGeometry args={[innerScreenW + frameThickness * 2, frameThickness, 0.32]} />
          <meshStandardMaterial color="#16100d" roughness={0.55} metalness={0.25} />
        </mesh>
        <mesh position={[-innerScreenW / 2 - frameThickness / 2, 0, 0]}>
          <boxGeometry args={[frameThickness, innerScreenH, 0.32]} />
          <meshStandardMaterial color="#16100d" roughness={0.55} metalness={0.25} />
        </mesh>
        <mesh position={[innerScreenW / 2 + frameThickness / 2, 0, 0]}>
          <boxGeometry args={[frameThickness, innerScreenH, 0.32]} />
          <meshStandardMaterial color="#16100d" roughness={0.55} metalness={0.25} />
        </mesh>

        {/* Transparent cutout lets the HTML video sit behind WebGL and be occluded by seats. */}
        <mesh position={[0, 0, 0.04]}>
          <planeGeometry args={[innerScreenW, innerScreenH]} />
          {!ytError && !trailerInteractive ? (
            <meshBasicMaterial
              color="#000000"
              opacity={0}
              transparent
              depthWrite
              depthTest
              blending={THREE.NoBlending}
            />
          ) : (
            <meshStandardMaterial
              map={screenBundle.texture}
              emissiveMap={screenBundle.texture}
              emissive="#ffffff"
              emissiveIntensity={0.65}
              roughness={0.35}
              metalness={0.04}
            />
          )}
        </mesh>

        {/* Anchor for Perspective-Synced YouTube Trailer Layer */}
        <group ref={screenAnchorRef} position={[0, 0, 0.08]} />
      </group>

      {/* Architectural Wall Sign: "Phidim Cinema Hall, Panchthar" in Dark Brown Letters & Design */}
      <group position={[halfW - 0.12, 5.75, midZ - 1.4]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh>
          <boxGeometry args={[5.4, 1.75, 0.1]} />
          <meshStandardMaterial color="#3b1c0a" roughness={0.55} metalness={0.18} />
        </mesh>
        <mesh position={[0, 0, 0.06]}>
          <planeGeometry args={[5.15, 1.56]} />
          <meshStandardMaterial map={hallSignTex} roughness={0.62} metalness={0.06} />
        </mesh>
      </group>
      <pointLight
        position={[halfW - 1.8, 6.2, midZ - 1.4]}
        color="#fde68a"
        intensity={4.5}
        distance={8}
        decay={1.8}
      />

      <group position={[-halfW + 0.12, 5.75, midZ - 1.4]} rotation={[0, Math.PI / 2, 0]}>
        <mesh>
          <boxGeometry args={[5.4, 1.75, 0.1]} />
          <meshStandardMaterial color="#3b1c0a" roughness={0.55} metalness={0.18} />
        </mesh>
        <mesh position={[0, 0, 0.06]}>
          <planeGeometry args={[5.15, 1.56]} />
          <meshStandardMaterial map={hallSignTex} roughness={0.62} metalness={0.06} />
        </mesh>
      </group>
      <pointLight
        position={[-halfW + 1.8, 6.2, midZ - 1.4]}
        color="#fde68a"
        intensity={4.5}
        distance={8}
        decay={1.8}
      />

      {/* Proscenium Header Crest Above Screen */}
      <group position={[0, screenY + innerScreenH / 2 + 1.02, screenZ - 0.1]}>
        <mesh>
          <boxGeometry args={[4.4, 1.06, 0.1]} />
          <meshStandardMaterial color="#3b1c0a" roughness={0.55} metalness={0.18} />
        </mesh>
        <mesh position={[0, 0, 0.06]}>
          <planeGeometry args={[4.2, 0.94]} />
          <meshStandardMaterial map={hallSignTex} roughness={0.62} metalness={0.06} />
        </mesh>
      </group>

      {/* Screen Glow Illuminating Dark Cinema Rows */}
      <pointLight
        position={[0, screenY, screenZ + 5.0]}
        color="#dbeafe"
        intensity={16}
        distance={26}
        decay={1.6}
      />

      {/* Dark Charcoal Ribbed Acoustic Side, Front & Rear Walls */}
      <mesh
        position={[-halfW, dimensions.height / 2, midZ]}
        rotation={[0, Math.PI / 2, 0]}
        receiveShadow
      >
        <planeGeometry args={[dimensions.depth + 2, dimensions.height + 2]} />
        <meshStandardMaterial map={wallTex} roughness={0.9} metalness={0.04} />
      </mesh>
      <mesh
        position={[halfW, dimensions.height / 2, midZ]}
        rotation={[0, -Math.PI / 2, 0]}
        receiveShadow
      >
        <planeGeometry args={[dimensions.depth + 2, dimensions.height + 2]} />
        <meshStandardMaterial map={wallTex} roughness={0.9} metalness={0.04} />
      </mesh>
      <mesh position={[0, dimensions.height / 2, dimensions.screenZ - 0.5]}>
        <planeGeometry args={[dimensions.width + 2, dimensions.height + 2]} />
        <meshStandardMaterial color="#05060a" roughness={0.96} />
      </mesh>
      <mesh position={[0, dimensions.height / 2, backWallZ]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[dimensions.width + 2, dimensions.height + 2]} />
        <meshStandardMaterial map={wallTex} roughness={0.92} />
      </mesh>

      {/* Dark Espresso-Walnut Acoustic Side Wall Baffles */}
      {[-halfW + 0.55, halfW - 0.55].map((px, sideIdx) => {
        const isLeft = sideIdx === 0;
        return (
          <group key={`acoustic-baffles-${sideIdx}`}>
            {[dimensions.screenZ + 6.4, dimensions.screenZ + 15.8].map((pz, idx) => (
              <mesh
                key={`baffle-${sideIdx}-${idx}`}
                position={[px, dimensions.height - 2.35, pz]}
                rotation={[0, isLeft ? 0.07 : -0.07, isLeft ? -0.1 : 0.1]}
              >
                <boxGeometry args={[0.22, 3.8, 8.0]} />
                <meshStandardMaterial map={woodPanelTex} roughness={0.62} metalness={0.08} />
              </mesh>
            ))}
          </group>
        );
      })}

      {/* Dark Slatted Acoustic Ceiling */}
      <mesh
        position={[0, dimensions.height - 0.45, dimensions.screenZ + 9.5]}
        rotation={[0.04, 0, 0]}
      >
        <boxGeometry args={[dimensions.screenWidth * 0.9, 0.24, 13.5]} />
        <meshStandardMaterial map={canopyTex} roughness={0.85} metalness={0.08} />
      </mesh>
      <mesh position={[0, dimensions.height, midZ]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[dimensions.width + 2, dimensions.depth + 2]} />
        <meshStandardMaterial color="#05060a" roughness={0.95} />
      </mesh>

      {/* Subtle Dim Cinema Sconces Along Side Walls */}
      {[-halfW + 0.22, halfW - 0.22].map((sx, sideIdx) =>
        [dimensions.screenZ + 8.5, dimensions.screenZ + 14.5, dimensions.screenZ + 20.5].map(
          (sz, idx) => (
            <group key={`sconce-${sideIdx}-${idx}`} position={[sx, 4.1, sz]}>
              <mesh>
                <boxGeometry args={[0.12, 1.35, 0.2]} />
                <meshStandardMaterial color="#18120e" roughness={0.5} />
              </mesh>
              <mesh position={[sideIdx === 0 ? 0.07 : -0.07, 0, 0]}>
                <boxGeometry args={[0.03, 1.15, 0.06]} />
                <meshBasicMaterial color="#d97706" />
              </mesh>
            </group>
          )
        )
      )}

      {/* Dim Hall Ceiling Ambient Points */}
      {[-5.5, 5.5].map((lx, idx) => (
        <pointLight
          key={`dim-light-${idx}`}
          position={[lx, dimensions.height - 1.5, midZ]}
          color="#fbbf24"
          intensity={3.5}
          distance={20}
          decay={1.8}
        />
      ))}

      {/* Subtle Glowing Side Emergency Exit Doors */}
      {[-halfW + 0.18, halfW - 0.18].map((ex, idx) => (
        <group
          key={`portal-${idx}`}
          position={[ex, 1.4, dimensions.screenZ + 4.4]}
          rotation={[0, idx === 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
        >
          <mesh>
            <planeGeometry args={[1.35, 2.55]} />
            <meshStandardMaterial color="#11131a" roughness={0.75} />
          </mesh>
          <mesh position={[0, 1.58, 0.04]}>
            <planeGeometry args={[0.85, 0.3]} />
            <meshBasicMaterial map={exitTex} />
          </mesh>
        </group>
      ))}

      {/* Rear Projection Booth Window */}
      <mesh position={[0, dimensions.height - 2.0, backWallZ - 0.1]}>
        <boxGeometry args={[4.0, 1.1, 0.14]} />
        <meshStandardMaterial color="#0f172a" emissive="#4f46e5" emissiveIntensity={0.25} />
      </mesh>

      {/* Instanced Warm Amber Cinema Aisle Step Lights */}
      <instancedMesh
        ref={aisleLightsRef}
        args={[undefined, undefined, aisleLightPositions.length]}
      >
        <boxGeometry args={[0.08, 0.04, 0.34]} />
        <meshBasicMaterial color="#f59e0b" />
      </instancedMesh>
    </group>
  );
};
