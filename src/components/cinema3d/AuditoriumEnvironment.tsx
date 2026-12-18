import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { Play, Volume2 } from 'lucide-react';
import { AuditoriumDimensions } from '../../../shared/types';
import {
  createAcousticWallTexture,
  createCarpetTexture,
  createCeilingCanopyTexture,
  createDynamicScreenTexture,
  createEntryDoorSignTexture,
  createExitSignTexture,
  createHallSignTexture,
  createWoodPanelTexture,
} from './textures';

export interface YouTubePlayerController {
  play: () => void;
  pause: () => void;
  unMuteAndPlay: (volume: number) => void;
  mute: () => void;
  setVolume: (volume: number) => void;
}

export interface Css3dScreenRefs {
  rootRef: React.RefObject<HTMLDivElement | null>;
  cameraRef: React.RefObject<HTMLDivElement | null>;
  objectRef: React.RefObject<HTMLDivElement | null>;
}

interface AuditoriumEnvironmentProps {
  dimensions: AuditoriumDimensions;
  movieTitle: string;
  format: string;
  accentColor: string;
  posterUrl?: string;
  isSoftwareGl: boolean;
  ytError: boolean;
  trailerInteractive: boolean;
  onScreenClick: () => void;
  css3dRefs: Css3dScreenRefs;
}

const _vObj = new THREE.Vector3();
const _vCam = new THREE.Vector3();
const _vDir = new THREE.Vector3();

function cssEpsilon(value: number): number {
  return Math.abs(value) < 1e-10 ? 0 : value;
}

function getCssMatrix(matrix: THREE.Matrix4, multipliers: number[], prepend = ''): string {
  let matrix3d = 'matrix3d(';
  for (let i = 0; i !== 16; i++) {
    matrix3d += cssEpsilon(multipliers[i] * matrix.elements[i]) + (i !== 15 ? ',' : ')');
  }
  return prepend + matrix3d;
}

const CAMERA_MULTIPLIERS = [1, -1, 1, 1, 1, -1, 1, 1, 1, -1, 1, 1, 1, -1, 1, 1];
const getCameraCssMatrix = (matrix: THREE.Matrix4) => getCssMatrix(matrix, CAMERA_MULTIPLIERS);
const getObjectCssMatrix = (matrix: THREE.Matrix4, factor: number) =>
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

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  setVolume: (vol: number) => void;
  loadVideoById: (opts: { videoId: string } | string) => void;
  destroy: () => void;
  getPlayerState: () => number;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          videoId: string;
          width?: number | string;
          height?: number | string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
            onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
            onError?: (e: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        PLAYING: number;
        PAUSED: number;
        ENDED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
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
    // Poll fallback in case API loaded before callback registration
    const timer = window.setInterval(() => {
      if (window.YT && window.YT.Player) {
        window.clearInterval(timer);
        resolve();
      }
    }, 150);
  });

  return ytApiPromise;
}

export function extractYouTubeId(url?: string): string | null {
  if (!url) return null;
  const embedMatch = url.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]{6,})/);
  if (embedMatch) return embedMatch[1];
  const watchMatch = url.match(/[?&]v=([a-zA-Z0-9_-]{6,})/);
  if (watchMatch) return watchMatch[1];
  const shortMatch = url.match(/youtu\.be\/([a-zA-Z0-9_-]{6,})/);
  if (shortMatch) return shortMatch[1];
  return null;
}

interface YouTube3DScreenProps {
  youtubeId: string;
  movieTitle: string;
  pxW: number;
  pxH: number;
  trailerPlaying: boolean;
  trailerMuted: boolean;
  trailerInteractive: boolean;
  hallVolume: number;
  onStartWithSound: () => void;
  onControllerReady: (ctrl: YouTubePlayerController | null) => void;
  onPlaybackSync: (playing: boolean) => void;
  onError: () => void;
}

export const YouTube3DScreen: React.FC<YouTube3DScreenProps> = ({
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
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const initialVideoId = useMemo(() => youtubeId, []);
  const currentVideoIdRef = useRef<string>(initialVideoId);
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

  const postCmd = (func: string, args: unknown[] = []) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  };

  useEffect(() => {
    let cancelled = false;

    const controllerFallback: YouTubePlayerController = {
      play: () => {
        ytPlayerRef.current?.playVideo?.();
        postCmd('playVideo');
      },
      pause: () => {
        ytPlayerRef.current?.pauseVideo?.();
        postCmd('pauseVideo');
      },
      unMuteAndPlay: (vol: number) => {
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
      setVolume: (vol: number) => {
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
            onReady: (ev: { target: YTPlayerInstance }) => {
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
            onStateChange: (ev: { data: number; target: YTPlayerInstance }) => {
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
        } as unknown as {
          videoId: string;
          events: {
            onReady: (ev: { target: YTPlayerInstance }) => void;
            onStateChange: (ev: { data: number; target: YTPlayerInstance }) => void;
            onError: () => void;
          };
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
          transform: 'scale(1.02)',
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
              gap: '8px',
              maxWidth: '90%',
              padding: '10px 18px',
              borderRadius: '6px',
              background: 'rgba(10, 12, 18, 0.84)',
              border: '1px solid rgba(255, 255, 255, 0.45)',
              fontSize: '14px',
              fontWeight: 700,
              letterSpacing: '0.04em',
              textAlign: 'center',
            }}
          >
            {!trailerPlaying ? <Play size={18} fill="#ffffff" /> : <Volume2 size={18} color="#2ee57b" />}
            <span>
              {!trailerPlaying ? 'PLAY TRAILER · HALL SOUND' : 'TAP SCREEN FOR HALL SOUND'}
            </span>
          </span>
        </button>
      )}
    </div>
  );
};

export const AuditoriumEnvironment: React.FC<AuditoriumEnvironmentProps> = ({
  dimensions,
  movieTitle,
  format,
  accentColor,
  posterUrl,
  isSoftwareGl,
  ytError,
  trailerInteractive,
  onScreenClick,
  css3dRefs,
}) => {
  const { gl } = useThree();
  const screenPointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const maxAniso = useMemo(
    () => (isSoftwareGl ? 1 : Math.min(8, gl.capabilities.getMaxAnisotropy())),
    [gl, isSoftwareGl]
  );

  const floorTex = useMemo(() => createCarpetTexture(maxAniso), [maxAniso]);
  const woodPanelTex = useMemo(() => createWoodPanelTexture(maxAniso), [maxAniso]);
  const canopyTex = useMemo(() => createCeilingCanopyTexture(maxAniso), [maxAniso]);
  const wallTex = useMemo(() => createAcousticWallTexture(maxAniso), [maxAniso]);
  const exitTex = useMemo(() => createExitSignTexture(), []);
  const entryDoorSignTex = useMemo(() => createEntryDoorSignTexture(), []);
  const hallSignTex = useMemo(() => createHallSignTexture(maxAniso), [maxAniso]);
  const screenBundle = useMemo(
    () => createDynamicScreenTexture(movieTitle, format, accentColor, posterUrl),
    [movieTitle, format, accentColor, posterUrl]
  );

  const screenAnchorRef = useRef<THREE.Group>(null);
  const screenY = dimensions.screenCenterY;
  const screenZ = dimensions.screenZ + 0.14;
  const innerScreenW = Math.max(12, dimensions.screenWidth - 0.4);
  const innerScreenH = innerScreenW * (9 / 16);
  const frameThickness = 0.42;

  // Instanced warm amber QFX aisle step lights
  const aisleLightsRef = useRef<THREE.InstancedMesh>(null);
  const aisleLightPositions = useMemo(() => {
    const pts: { x: number; y: number; z: number }[] = [];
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
      aisleLightsRef.current!.setMatrixAt(idx, dummy.matrix);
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
      entryDoorSignTex.dispose();
      hallSignTex.dispose();
      screenBundle.texture.dispose();
    };
  }, [floorTex, woodPanelTex, canopyTex, wallTex, exitTex, entryDoorSignTex, hallSignTex, screenBundle]);

  const lastFrameDraw = useRef(0);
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
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      anchor.updateWorldMatrix(true, false);

      const objPos = _vObj.setFromMatrixPosition(anchor.matrixWorld);
      const camPos = _vCam.setFromMatrixPosition(camera.matrixWorld);
      const delta = objPos.sub(camPos);
      const camDir = camera.getWorldDirection(_vDir);
      const isBehind = delta.angleTo(camDir) > Math.PI / 2;

      objEl.style.visibility = isBehind ? 'hidden' : 'visible';

      const widthHalf = size.width / 2;
      const heightHalf = size.height / 2;
      const fov = camera.projectionMatrix.elements[5] * heightHalf;

      rootEl.style.width = `${size.width}px`;
      rootEl.style.height = `${size.height}px`;
      rootEl.style.perspective = '';
      rootEl.style.transformOrigin = '0 0';

      camEl.style.width = `${size.width}px`;
      camEl.style.height = `${size.height}px`;
      camEl.style.transform = `perspective(${fov}px) translateZ(${fov}px)${getCameraCssMatrix(camera.matrixWorldInverse)}translate(${widthHalf}px,${heightHalf}px)`;

      // Maps 50 CSS pixels per 1 world unit locked identically to the WebGL screen plane
      objEl.style.transform = getObjectCssMatrix(anchor.matrixWorld, 50);
    }
  });

  const halfW = dimensions.width / 2;
  const backWallZ = dimensions.screenZ + dimensions.depth;
  const midZ = dimensions.screenZ + dimensions.depth / 2;

  const tiers = useMemo(() => {
    const list: { y: number; z: number; depth: number; height: number }[] = [];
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

      {/* Rear Mezzanine Walkway Behind Last Row (leads to Rear Entry/Exit Doors) */}
      {(() => {
        const lastRowTopY = 0.25 + (dimensions.rows - 1) * dimensions.tierRise;
        const walkwayTopY = lastRowTopY + 0.15;
        const lastRowBackEdgeZ =
          dimensions.screenZ + 5.8 + (dimensions.rows - 1) * dimensions.rowSpacing + dimensions.rowSpacing / 2;
        const walkwayDepth = Math.max(2.0, backWallZ - lastRowBackEdgeZ);
        return (
          <mesh
            position={[0, walkwayTopY / 2, lastRowBackEdgeZ + walkwayDepth / 2]}
            receiveShadow
          >
            <boxGeometry args={[dimensions.width - 0.3, walkwayTopY, walkwayDepth]} />
            <meshStandardMaterial map={floorTex} roughness={0.9} metalness={0.04} />
          </mesh>
        );
      })()}

      {/* Dark Walnut Side Balustrade Fascia Walls */}
      {[-halfW + 0.75, halfW - 0.75].map((wx, idx) => (
        <mesh key={`wing-${idx}`} position={[wx, 1.35, midZ + 1.0]} receiveShadow>
          <boxGeometry args={[1.1, 2.3, dimensions.depth * 0.7]} />
          <meshStandardMaterial map={woodPanelTex} roughness={0.62} metalness={0.08} />
        </mesh>
      ))}

      {/* Sleek Low Dark Cinema Screen Apron / Subwoofer Ledge (Movie Hall, not concert stage) */}
      <mesh position={[0, 0.26, dimensions.screenZ + 1.5]} receiveShadow>
        <boxGeometry args={[dimensions.screenWidth + 3.2, 0.52, 2.4]} />
        <meshStandardMaterial color="#090a0f" roughness={0.85} metalness={0.1} />
      </mesh>
      {/* Subtle Amber Floor Cove Strip Under Screen */}
      <mesh position={[0, 0.53, dimensions.screenZ + 2.71]}>
        <boxGeometry args={[dimensions.screenWidth + 2.8, 0.035, 0.04]} />
        <meshBasicMaterial color="#d97706" />
      </mesh>

      {/* Dark QFX Cinema Screen Fixed Firmly Into Front Wall */}
      <group position={[0, screenY, screenZ]}>
        {/* Structural Wall-Mount Acoustic Backing Surround Anchored to Front Wall */}
        <mesh position={[0, 0, -0.34]}>
          <boxGeometry args={[innerScreenW + 2.6, innerScreenH + 2.2, 0.58]} />
          <meshStandardMaterial color="#090b10" roughness={0.88} metalness={0.08} />
        </mesh>

        {/* Matte Anodized / Dark Espresso Frame */}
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

        {/* WebGL Occlusion Cutout Plane (punches transparent alpha=0 window behind seats & people) */}
        <mesh
          position={[0, 0, 0.04]}
          onPointerDown={(e: ThreeEvent<PointerEvent>) => {
            screenPointerDownRef.current = { x: e.clientX, y: e.clientY };
          }}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            if (screenPointerDownRef.current) {
              const dist = Math.hypot(
                e.clientX - screenPointerDownRef.current.x,
                e.clientY - screenPointerDownRef.current.y
              );
              if (dist > 8) return;
            }
            onScreenClick();
          }}
        >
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

        {/* Anchor for Perspective-Synced YouTube Trailer Layer (locked identically to cutout plane) */}
        <group ref={screenAnchorRef} position={[0, 0, 0.04]} />
      </group>

      {/* Architectural Wall Sign: "Phidim Cinema Hall, Panchthar" in Dark Brown Letters & Design */}
      {/* Right Acoustic Wall Plaque (clearly visible on hall entry overview) */}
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

      {/* Left Acoustic Wall Plaque */}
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
      <group position={[0, Math.min(dimensions.height - 0.65, screenY + innerScreenH / 2 + 0.88), screenZ - 0.06]}>
        <mesh>
          <boxGeometry args={[4.2, 0.96, 0.1]} />
          <meshStandardMaterial color="#3b1c0a" roughness={0.55} metalness={0.18} />
        </mesh>
        <mesh position={[0, 0, 0.06]}>
          <planeGeometry args={[4.0, 0.84]} />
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

      {/* Dark Espresso-Walnut Acoustic Side Wall Baffles (Moody QFX Multiplex Finish) */}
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

      {/* Dark Slatted Acoustic Ceiling & Subtle Warm Recessed Cove Lighting */}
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

      {/* Front Left & Right Side Emergency EXIT Double Doors (realistic recessed frame, crash bars & illuminated EXIT sign) */}
      {[-halfW + 0.14, halfW - 0.14].map((ex, idx) => {
        const isLeft = idx === 0;
        return (
          <group
            key={`side-exit-door-${idx}`}
            position={[ex, 1.35, dimensions.screenZ + 4.4]}
            rotation={[0, isLeft ? Math.PI / 2 : -Math.PI / 2, 0]}
          >
            {/* Dark Door Frame Jambs & Lintel */}
            <mesh position={[0, 1.32, 0.04]}>
              <boxGeometry args={[2.16, 0.14, 0.18]} />
              <meshStandardMaterial color="#181210" roughness={0.55} metalness={0.2} />
            </mesh>
            <mesh position={[-1.02, 0, 0.04]}>
              <boxGeometry args={[0.12, 2.7, 0.18]} />
              <meshStandardMaterial color="#181210" roughness={0.55} metalness={0.2} />
            </mesh>
            <mesh position={[1.02, 0, 0.04]}>
              <boxGeometry args={[0.12, 2.7, 0.18]} />
              <meshStandardMaterial color="#181210" roughness={0.55} metalness={0.2} />
            </mesh>

            {/* Double-Leaf Acoustic Emergency Exit Door Panels */}
            {[-0.47, 0.47].map((leafX, lIdx) => (
              <group key={`leaf-${lIdx}`} position={[leafX, -0.02, 0.02]}>
                <mesh>
                  <boxGeometry args={[0.91, 2.58, 0.06]} />
                  <meshStandardMaterial color="#2a1612" roughness={0.62} metalness={0.14} />
                </mesh>
                {/* Brushed Steel Panic Push Crash-Bar */}
                <mesh position={[0, -0.1, 0.055]}>
                  <boxGeometry args={[0.74, 0.075, 0.06]} />
                  <meshStandardMaterial color="#cbd5e1" roughness={0.3} metalness={0.8} />
                </mesh>
                {/* Small Upper Vision Glass Strip */}
                <mesh position={[leafX < 0 ? 0.25 : -0.25, 0.55, 0.036]}>
                  <planeGeometry args={[0.14, 0.55]} />
                  <meshStandardMaterial color="#0f172a" emissive="#10b981" emissiveIntensity={0.22} />
                </mesh>
              </group>
            ))}

            {/* Glowing Threshold Step Strip */}
            <mesh position={[0, -1.3, 0.1]}>
              <boxGeometry args={[1.9, 0.04, 0.12]} />
              <meshBasicMaterial color="#10b981" />
            </mesh>

            {/* Illuminated Emerald EXIT Sign Above Door */}
            <mesh position={[0, 1.62, 0.08]}>
              <boxGeometry args={[0.96, 0.36, 0.08]} />
              <meshStandardMaterial color="#06281b" roughness={0.4} />
            </mesh>
            <mesh position={[0, 1.62, 0.13]}>
              <planeGeometry args={[0.9, 0.32]} />
              <meshBasicMaterial map={exitTex} />
            </mesh>
            <pointLight position={[0, 1.55, 0.6]} color="#34d399" intensity={1.8} distance={5} decay={2} />
          </group>
        );
      })}

      {/* Rear Auditorium ENTRY / EXIT Double Doors at Back Walkways */}
      {[-4.35, 4.35].map((rx, idx) => (
        <group
          key={`rear-entry-door-${idx}`}
          position={[rx, 0.25 + (dimensions.rows - 1) * dimensions.tierRise + 1.55, backWallZ - 0.14]}
          rotation={[0, Math.PI, 0]}
        >
          {/* Walnut Door Surround */}
          <mesh position={[0, 1.38, 0.05]}>
            <boxGeometry args={[2.32, 0.16, 0.2]} />
            <meshStandardMaterial color="#3b1c0a" roughness={0.55} metalness={0.18} />
          </mesh>
          <mesh position={[-1.08, 0, 0.05]}>
            <boxGeometry args={[0.14, 2.8, 0.2]} />
            <meshStandardMaterial color="#3b1c0a" roughness={0.55} metalness={0.18} />
          </mesh>
          <mesh position={[1.08, 0, 0.05]}>
            <boxGeometry args={[0.14, 2.8, 0.2]} />
            <meshStandardMaterial color="#3b1c0a" roughness={0.55} metalness={0.18} />
          </mesh>

          {/* Double Entry/Exit Door Leaves */}
          {[-0.49, 0.49].map((leafX, lIdx) => (
            <group key={`rear-leaf-${lIdx}`} position={[leafX, -0.02, 0.02]}>
              <mesh>
                <boxGeometry args={[0.95, 2.66, 0.06]} />
                <meshStandardMaterial color="#27140d" roughness={0.6} metalness={0.14} />
              </mesh>
              {/* Warm Lobby Glow Porthole Glass Window */}
              <mesh position={[0, 0.48, 0.038]}>
                <circleGeometry args={[0.18, 20]} />
                <meshStandardMaterial color="#451a03" emissive="#f59e0b" emissiveIntensity={0.48} />
              </mesh>
              {/* Stainless Push Handle Plate */}
              <mesh position={[leafX < 0 ? 0.34 : -0.34, -0.08, 0.05]}>
                <boxGeometry args={[0.08, 0.42, 0.04]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.85} />
              </mesh>
            </group>
          ))}

          {/* Illuminated ENTRY · EXIT Sign */}
          <mesh position={[0, 1.68, 0.08]}>
            <boxGeometry args={[1.18, 0.36, 0.08]} />
            <meshStandardMaterial color="#18100a" roughness={0.45} />
          </mesh>
          <mesh position={[0, 1.68, 0.13]}>
            <planeGeometry args={[1.12, 0.32]} />
            <meshBasicMaterial map={entryDoorSignTex} />
          </mesh>
          <pointLight position={[0, 1.55, 0.6]} color="#fbbf24" intensity={1.8} distance={5.5} decay={2} />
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
