import React, { Component, ErrorInfo, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronLeft,
  Compass,
  Eye,
  Film,
  Menu,
  Monitor,
  MousePointerClick,
  Pause,
  Play,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Auditorium,
  AuditoriumSeatConfig,
  Cinema,
  Movie,
  SeatViewingMetrics,
  Show,
} from '../../../shared/types';
import { useAuth } from '../../context/AuthContext';
import { computeSeatViewingMetrics, getTopRecommendedSeatIds } from '../../utils/seatRecommendation';
import { AudienceFigures } from './AudienceFigures';
import {
  AuditoriumEnvironment,
  extractYouTubeId,
  YouTube3DScreen,
  YouTubePlayerController,
} from './AuditoriumEnvironment';
import { CameraPreset, CameraRig } from './CameraRig';
import { InstancedSeats } from './InstancedSeats';

export type QualityTier = 'auto' | 'high' | 'medium' | 'light';

interface CinemaCanvasProps {
  isHomePage?: boolean;
  auditorium: Auditorium;
  movie: Movie;
  show: Show;
  allMovies: Movie[];
  allShows: Show[];
  allCinemas: Cinema[];
  cinemaName: string;
  showDate: string;
  showTime: string;
  format: string;
  bookedSeats: string[];
  mySelectedSeats: string[];
  otherReservedSeats: string[];
  countdownLabel?: string | null;
  onSwitchShow: (nextShowId: string) => void;
  onAddSeatToCart: (seat: AuditoriumSeatConfig) => Promise<void>;
  onRemoveSeatFromCart: (seat: AuditoriumSeatConfig) => Promise<void>;
  onOpenCheckout: () => void;
  onBack?: () => void;
  onFallbackTo2D: () => void;
}

class WebGLErrorBoundary extends Component<
  { children: ReactNode; onFallback: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('3D Cinema fallback activated:', error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#07080d] p-8 text-center">
          <Monitor className="mb-3 h-10 w-10 text-amber-400" />
          <h3 className="text-lg font-semibold text-white">3D Viewport Unavailable</h3>
          <p className="mt-1 max-w-md text-sm text-slate-300">
            WebGL rendering is unavailable on this device. Switch to the synchronized 2D seat map to continue booking.
          </p>
          <button
            type="button"
            onClick={this.props.onFallback}
            className="mt-4 rounded-lg bg-[#2ee57b] px-4 py-2 text-sm font-bold text-slate-950"
          >
            Open 2D Seat Map
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const StudioEnvironmentRig: React.FC<{ isSoftwareGl: boolean }> = ({ isSoftwareGl }) => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.fog = new THREE.FogExp2('#07080d', isSoftwareGl ? 0.012 : 0.016);
    return () => {
      envTex.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, isSoftwareGl]);

  return null;
};

function detectSoftwareWebGL(): { available: boolean; isSoftwareGl: boolean } {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { available: false, isSoftwareGl: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { available: true, isSoftwareGl };
  } catch {
    return { available: false, isSoftwareGl: true };
  }
}

const PRESETS: { id: CameraPreset; label: string }[] = [
  { id: 'overview', label: 'Hall Overview' },
  { id: 'screen', label: 'Screen View' },
  { id: 'front', label: 'Front Row' },
  { id: 'side', label: 'Side View' },
  { id: 'birdseye', label: "Bird's Eye" },
  { id: 'seat', label: 'Seat View' },
];

export const CinemaCanvas: React.FC<CinemaCanvasProps> = ({
  isHomePage,
  auditorium,
  movie,
  show,
  allMovies,
  allShows,
  allCinemas,
  cinemaName,
  showDate,
  showTime,
  format,
  bookedSeats,
  mySelectedSeats,
  otherReservedSeats,
  countdownLabel,
  onSwitchShow,
  onAddSeatToCart,
  onRemoveSeatFromCart,
  onOpenCheckout,
  onBack,
  onFallbackTo2D,
}) => {
  const { user, isAdmin, logout, setAuthModalOpen } = useAuth();
  const glProbe = useMemo(() => detectSoftwareWebGL(), []);
  const [quality, setQuality] = useState<QualityTier>('auto');
  const [contextLost, setContextLost] = useState(false);
  const [preset, setPreset] = useState<CameraPreset>('overview');
  const [presetNonce, setPresetNonce] = useState(0);
  const [hoveredSeat, setHoveredSeat] = useState<AuditoriumSeatConfig | null>(null);
  const [focusedSeat, setFocusedSeat] = useState<AuditoriumSeatConfig | null>(null);
  const [showRecommendations, setShowRecommendations] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [filterOpen, setFilterOpen] = useState(false);
  const [navMenuOpen, setNavMenuOpen] = useState(false);
  const [busySeatId, setBusySeatId] = useState<string | null>(null);

  // Live YouTube Trailer inside the 3D Screen state
  const [activeTrailerMovieId, setActiveTrailerMovieId] = useState<string>(movie.id);
  const [trailerPlaying, setTrailerPlaying] = useState<boolean>(true);
  const [trailerMuted, setTrailerMuted] = useState<boolean>(true);
  const [trailerInteractive, setTrailerInteractive] = useState<boolean>(false);
  const [ytError, setYtError] = useState<boolean>(false);
  const ytControllerRef = useRef<YouTubePlayerController | null>(null);
  const css3dRootRef = useRef<HTMLDivElement | null>(null);
  const css3dCameraRef = useRef<HTMLDivElement | null>(null);
  const css3dObjectRef = useRef<HTMLDivElement | null>(null);
  const css3dRefs = useMemo(
    () => ({
      rootRef: css3dRootRef,
      cameraRef: css3dCameraRef,
      objectRef: css3dObjectRef,
    }),
    []
  );

  useEffect(() => {
    setActiveTrailerMovieId(movie.id);
  }, [movie.id]);

  const activeTrailerMovie = useMemo(
    () => allMovies.find((m) => m.id === activeTrailerMovieId) || movie,
    [allMovies, activeTrailerMovieId, movie]
  );

  useEffect(() => {
    setYtError(false);
  }, [activeTrailerMovie.trailerUrl]);

  const youtubeId = useMemo(
    () => extractYouTubeId(activeTrailerMovie.trailerUrl) || 'ezVWwTbDyjE',
    [activeTrailerMovie.trailerUrl]
  );
  const innerScreenW = Math.max(12, auditorium.dimensions.screenWidth - 0.4);
  const innerScreenH = innerScreenW * (9 / 16);
  const pxW = Math.round(innerScreenW * 50);
  const pxH = Math.round(innerScreenH * 50);

  const bookedSet = useMemo(() => new Set(bookedSeats), [bookedSeats]);
  const mySelectedSet = useMemo(() => new Set(mySelectedSeats), [mySelectedSeats]);
  const otherReservedSet = useMemo(() => new Set(otherReservedSeats), [otherReservedSeats]);

  const unavailableSet = useMemo(() => {
    const set = new Set<string>(bookedSeats);
    otherReservedSeats.forEach((s) => set.add(s));
    return set;
  }, [bookedSeats, otherReservedSeats]);

  const recommendedSet = useMemo(
    () => getTopRecommendedSeatIds(auditorium.seats, auditorium.dimensions, unavailableSet, 6),
    [auditorium.seats, auditorium.dimensions, unavailableSet]
  );

  const [viewport, setViewport] = useState<{ width: number; height: number }>(() =>
    typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1280, height: 720 }
  );

  useEffect(() => {
    const onResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const isMobileViewport = viewport.width < 768;
  const isPortraitViewport = viewport.width < viewport.height;
  const isLandscapeShort = viewport.height < 520 && viewport.width > viewport.height;

  const effectiveQuality: 'high' | 'medium' | 'light' = useMemo(() => {
    if (quality !== 'auto') return quality;
    if (glProbe.isSoftwareGl || isMobileViewport) return 'light';
    return 'high';
  }, [quality, glProbe.isSoftwareGl, isMobileViewport]);

  const activePopupSeat = focusedSeat;
  const inspectSeat = hoveredSeat || focusedSeat;
  const inspectMetrics: SeatViewingMetrics | null = useMemo(() => {
    if (!inspectSeat) return null;
    const isAvail = !bookedSet.has(inspectSeat.id) && !otherReservedSet.has(inspectSeat.id);
    return computeSeatViewingMetrics(inspectSeat, auditorium.dimensions, isAvail);
  }, [inspectSeat, auditorium.dimensions, bookedSet, otherReservedSet]);

  // Spatial hall volume calculation: closer / centered seats receive booming cinema volume (72..98%)
  const hallVolume = useMemo(() => {
    if (!focusedSeat) return 85;
    const metrics = computeSeatViewingMetrics(focusedSeat, auditorium.dimensions, true);
    const distAtten = Math.max(0, Math.min(28, (metrics.distanceMeters - 7) * 1.4));
    const angleAtten = Math.min(10, Math.abs(metrics.horizontalAngleDeg) * 0.18);
    return Math.round(Math.max(62, Math.min(98, 98 - distAtten - angleAtten)));
  }, [focusedSeat, auditorium.dimensions]);

  // Synchronous gesture handlers for YouTube Player API so unmuted hall sound works reliably
  const handleStartWithSound = () => {
    setTrailerMuted(false);
    setTrailerPlaying(true);
    ytControllerRef.current?.unMuteAndPlay(hallVolume);
  };

  const handleTogglePlay = () => {
    if (trailerPlaying) {
      setTrailerPlaying(false);
      ytControllerRef.current?.pause();
    } else {
      setTrailerPlaying(true);
      if (trailerMuted) {
        ytControllerRef.current?.play();
      } else {
        ytControllerRef.current?.unMuteAndPlay(hallVolume);
      }
    }
  };

  const handleToggleSound = () => {
    if (trailerMuted) {
      setTrailerMuted(false);
      setTrailerPlaying(true);
      ytControllerRef.current?.unMuteAndPlay(hallVolume);
    } else {
      setTrailerMuted(true);
      ytControllerRef.current?.mute();
    }
  };

  const handleSeatClick = (seat: AuditoriumSeatConfig) => {
    setFocusedSeat(seat);
    setFilterOpen(false);
    setNavMenuOpen(false);
    setPreset('seat');
    setPresetNonce((n) => n + 1);
  };

  const handleSelectPreset = (nextPreset: CameraPreset) => {
    if (nextPreset === 'seat' && !focusedSeat) {
      const firstSelected = auditorium.seats.find((s) => mySelectedSet.has(s.id));
      const firstRecommended = auditorium.seats.find((s) => recommendedSet.has(s.id));
      setFocusedSeat(
        firstSelected || firstRecommended || auditorium.seats[Math.floor(auditorium.seats.length / 2)]
      );
    }
    setPreset(nextPreset);
    setPresetNonce((n) => n + 1);
  };

  const handleAddClick = async () => {
    if (!focusedSeat) return;
    setBusySeatId(focusedSeat.id);
    try {
      await onAddSeatToCart(focusedSeat);
    } finally {
      setBusySeatId(null);
    }
  };

  const handleRemoveClick = async () => {
    if (!focusedSeat) return;
    setBusySeatId(focusedSeat.id);
    try {
      await onRemoveSeatFromCart(focusedSeat);
    } finally {
      setBusySeatId(null);
    }
  };

  const handleCancelSeatPopup = () => {
    setFocusedSeat(null);
    setPreset('overview');
    setPresetNonce((n) => n + 1);
  };

  // Shows available for quick movie & showtime switching right from the homepage 3D hall
  const nowShowingMovies = useMemo(
    () => allMovies.filter((m) => m.status === 'now_showing' && allShows.some((s) => s.movieId === m.id)),
    [allMovies, allShows]
  );

  const showsForCurrentMovie = useMemo(
    () => allShows.filter((s) => s.movieId === movie.id).slice(0, 12),
    [allShows, movie.id]
  );

  if (!glProbe.available || contextLost) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#07080d] p-8 text-center">
        <Monitor className="mb-3 h-10 w-10 text-amber-400" />
        <h3 className="text-lg font-semibold text-white">2D Mode Active</h3>
        <p className="mt-1 max-w-md text-sm text-slate-300">
          WebGL hardware rendering is unavailable or paused. Use the synchronized 2D seat map below.
        </p>
        <button
          type="button"
          onClick={onFallbackTo2D}
          className="mt-4 rounded-lg bg-[#2ee57b] px-4 py-2 text-sm font-bold text-slate-950"
        >
          Switch to 2D Seat Map
        </button>
      </div>
    );
  }

  const popupIsBooked = activePopupSeat ? bookedSet.has(activePopupSeat.id) : false;
  const popupIsReserved = activePopupSeat ? otherReservedSet.has(activePopupSeat.id) : false;
  const popupIsInCart = activePopupSeat ? mySelectedSet.has(activePopupSeat.id) : false;

  return (
    <WebGLErrorBoundary onFallback={onFallbackTo2D}>
      <div className="relative h-[100dvh] w-full overflow-hidden bg-[#07080d] touch-none overscroll-none select-none">
        {/* Perspective-Synced 3D Cinema Screen YouTube Layer (Behind WebGL Canvas so seats & viewers occlude it) */}
        {!ytError && (
          <div
            ref={css3dRootRef}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              overflow: 'hidden',
              pointerEvents: trailerInteractive ? 'auto' : 'none',
              zIndex: trailerInteractive ? 15 : 1,
            }}
          >
            <div
              ref={css3dCameraRef}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                transformStyle: 'preserve-3d',
                pointerEvents: 'none',
              }}
            >
              <div
                ref={css3dObjectRef}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  pointerEvents: trailerInteractive ? 'auto' : 'none',
                }}
              >
                <YouTube3DScreen
                  youtubeId={youtubeId}
                  movieTitle={activeTrailerMovie.title}
                  pxW={pxW}
                  pxH={pxH}
                  trailerPlaying={trailerPlaying}
                  trailerMuted={trailerMuted}
                  trailerInteractive={trailerInteractive}
                  hallVolume={hallVolume}
                  onStartWithSound={handleStartWithSound}
                  onControllerReady={(ctrl) => {
                    ytControllerRef.current = ctrl;
                  }}
                  onPlaybackSync={(playing) => setTrailerPlaying(playing)}
                  onError={() => setYtError(true)}
                />
              </div>
            </div>
          </div>
        )}

        <Canvas
          style={{ position: 'relative', zIndex: 2, touchAction: 'none' }}
          shadows={effectiveQuality !== 'light'}
          dpr={effectiveQuality === 'high' ? [1, 2] : 1}
          camera={{
            fov: isPortraitViewport ? 68 : 52,
            near: 0.2,
            far: 120,
            position: isPortraitViewport ? [-2.1, 10.3, 13.6] : [-9, 10, 12.8],
          }}
          gl={{
            alpha: true,
            premultipliedAlpha: true,
            antialias: effectiveQuality !== 'light',
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 0.96,
          }}
          onCreated={({ gl }) => {
            gl.outputColorSpace = THREE.SRGBColorSpace;
            const dom = gl.domElement;
            dom.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              setContextLost(true);
            });
            dom.addEventListener('webglcontextrestored', () => {
              setContextLost(false);
            });
          }}
        >
          <color attach="background" args={['#07080d']} />
          <StudioEnvironmentRig isSoftwareGl={glProbe.isSoftwareGl} />

          {/* Moody QFX Cinema Hall Dark Lighting */}
          <hemisphereLight args={['#94a3b8', '#08090e', 0.26]} />
          <directionalLight
            position={[7, 11, 9]}
            intensity={0.58}
            color="#e2e8f0"
            castShadow={effectiveQuality !== 'light'}
            shadow-mapSize-width={effectiveQuality === 'high' ? 1024 : 512}
            shadow-mapSize-height={effectiveQuality === 'high' ? 1024 : 512}
            shadow-camera-left={-15}
            shadow-camera-right={15}
            shadow-camera-top={15}
            shadow-camera-bottom={-15}
            shadow-bias={-0.0005}
            shadow-normalBias={0.02}
          />
          <directionalLight position={[-9, 8, -4]} intensity={0.3} color="#fcd34d" />

          {/* CameraRig mounted before AuditoriumEnvironment so camera clamps/updates run prior to CSS3D sync */}
          <CameraRig
            preset={preset}
            presetNonce={presetNonce}
            selectedSeat={focusedSeat}
            dimensions={auditorium.dimensions}
            isSoftwareGl={glProbe.isSoftwareGl || effectiveQuality === 'light'}
          />

          <AuditoriumEnvironment
            dimensions={auditorium.dimensions}
            movieTitle={activeTrailerMovie.title}
            format={format}
            accentColor={activeTrailerMovie.accentColor}
            posterUrl={activeTrailerMovie.posterUrl}
            isSoftwareGl={glProbe.isSoftwareGl || effectiveQuality === 'light'}
            ytError={ytError}
            trailerInteractive={trailerInteractive}
            onScreenClick={() => {
              if (trailerMuted || !trailerPlaying) {
                handleStartWithSound();
              } else {
                handleTogglePlay();
              }
            }}
            css3dRefs={css3dRefs}
          />

          <InstancedSeats
            seats={auditorium.seats}
            dimensions={auditorium.dimensions}
            bookedSet={bookedSet}
            mySelectedSet={mySelectedSet}
            otherReservedSet={otherReservedSet}
            recommendedSet={recommendedSet}
            hoveredSeatId={hoveredSeat?.id || null}
            focusedSeatId={focusedSeat?.id || null}
            showRecommendations={showRecommendations}
            categoryFilter={categoryFilter}
            onHoverSeat={setHoveredSeat}
            onClickSeat={handleSeatClick}
          />

          <AudienceFigures
            seats={auditorium.seats}
            dimensions={auditorium.dimensions}
            bookedSet={bookedSet}
            mySelectedSet={mySelectedSet}
          />
        </Canvas>

        {/* TOP-LEFT FLOATING TRANSLUCENT HEADER */}
        <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-20 flex flex-wrap items-start justify-between gap-2 sm:top-5 sm:right-6 sm:left-6 sm:gap-4">
          <div className="pointer-events-auto flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {isHomePage ? (
                <span className="font-display text-xs font-bold tracking-wider text-white sm:text-sm">
                  PHIDIM <span className="text-[#2ee57b]">CINEMA HALL</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex min-h-[32px] items-center gap-1 text-xs font-medium text-white/85 hover:text-white"
                  aria-label="Back to movie details"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Back</span>
                </button>
              )}
              <span className="hidden text-xs text-white/50 sm:inline">·</span>
              <span className="hidden text-xs text-white/70 sm:inline">
                Phidim Cinema Hall · Panchthar
              </span>
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs leading-snug text-white/75 drop-shadow sm:text-base lg:text-lg">
              <span className="hidden md:inline">Selecting seats for</span>
              <select
                aria-label="Switch movie in 3D hall"
                value={movie.id}
                onChange={(e) => {
                  const nextMovShows = allShows.filter((s) => s.movieId === e.target.value);
                  if (nextMovShows[0]) onSwitchShow(nextMovShows[0].id);
                }}
                className="min-h-[34px] max-w-[min(185px,calc(100vw-165px))] cursor-pointer truncate rounded border border-white/25 bg-black/50 px-2 py-1 text-xs font-bold text-white backdrop-blur-xs hover:border-white/55 focus:outline-none sm:max-w-[260px] sm:text-sm lg:max-w-[300px]"
              >
                {(nowShowingMovies.length > 0 ? nowShowingMovies : [movie]).map((m) => (
                  <option key={m.id} value={m.id} className="bg-slate-950 text-white">
                    {m.title}
                  </option>
                ))}
              </select>
              <span className="hidden md:inline">on</span>
              <select
                aria-label="Switch showtime"
                value={show.id}
                onChange={(e) => onSwitchShow(e.target.value)}
                className="min-h-[34px] max-w-[132px] cursor-pointer rounded border border-white/25 bg-black/50 px-2 py-1 text-xs font-bold text-white backdrop-blur-xs hover:border-white/55 focus:outline-none sm:max-w-none sm:text-sm"
              >
                {(showsForCurrentMovie.length > 0 ? showsForCurrentMovie : [show]).map((s) => (
                  <option key={s.id} value={s.id} className="bg-slate-950 text-white">
                    {s.date.slice(5)} {s.startTime}
                  </option>
                ))}
              </select>
            </div>

            {/* Quick 1-Tap Hall Views & 2D Switcher for Mobile & Tablet */}
            {!isLandscapeShort && (
              <div className="mt-0.5 flex max-w-full items-center gap-1.5 overflow-x-auto pb-0.5 lg:hidden">
                {[
                  { id: 'overview' as CameraPreset, label: 'Overview' },
                  { id: 'screen' as CameraPreset, label: 'Screen' },
                  { id: 'front' as CameraPreset, label: 'Front' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectPreset(item.id)}
                    className={`shrink-0 rounded border px-2 py-1 text-[11px] font-medium backdrop-blur-xs transition-colors ${
                      preset === item.id
                        ? 'border-[#2ee57b] bg-[#2ee57b]/20 text-[#2ee57b]'
                        : 'border-white/25 bg-black/45 text-white/85 hover:bg-white/15'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onFallbackTo2D}
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-white/25 bg-black/45 px-2 py-1 text-[11px] font-medium text-white/90 backdrop-blur-xs hover:bg-white/15"
                >
                  <Eye className="h-3 w-3 text-sky-300" />
                  <span>2D Seats</span>
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/65 sm:text-xs">
              {countdownLabel && (
                <span className="font-mono-num text-[#2ee57b]">
                  Hold Expires {countdownLabel}
                </span>
              )}
              {hoveredSeat && !focusedSeat && inspectMetrics && (
                <span className="hidden text-white sm:inline">
                  Hovering Seat {hoveredSeat.id} ({hoveredSeat.category} · NPR {hoveredSeat.priceNpr} · {inspectMetrics.qualityRating})
                </span>
              )}
            </div>
          </div>

          {/* TOP-RIGHT OUTLINED TRANSLUCENT ACTION BUTTONS */}
          <div className="pointer-events-auto relative flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onOpenCheckout}
              className="inline-flex items-center gap-1.5 rounded border border-white/55 bg-black/40 px-2.5 py-2 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/15 sm:gap-2 sm:px-4 sm:py-2.5"
            >
              <span className="sm:hidden">Tickets</span>
              <span className="hidden sm:inline">Your Tickets</span>
              <ShoppingCart className="h-4 w-4" />
              {mySelectedSeats.length > 0 && (
                <span className="ml-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#2ee57b] px-1.5 font-mono-num text-[11px] font-bold text-slate-950">
                  {mySelectedSeats.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setFilterOpen((v) => !v);
                setNavMenuOpen(false);
              }}
              aria-label="Filter seats and camera view"
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-2 text-xs font-semibold backdrop-blur-xs transition-colors sm:gap-2 sm:px-4 sm:py-2.5 ${
                filterOpen
                  ? 'border-white bg-white/20 text-white'
                  : 'border-white/55 bg-black/40 text-white hover:bg-white/15'
              }`}
            >
              <span className="hidden sm:inline">Filter</span>
              <SlidersHorizontal className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setNavMenuOpen((v) => !v);
                setFilterOpen(false);
              }}
              aria-label="Open platform menu"
              className={`inline-flex items-center justify-center rounded border px-2.5 py-2 text-xs font-semibold backdrop-blur-xs transition-colors sm:px-3 sm:py-2.5 ${
                navMenuOpen
                  ? 'border-white bg-white/20 text-white'
                  : 'border-white/55 bg-black/40 text-white hover:bg-white/15'
              }`}
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Filter & Camera Presets Popover */}
            {filterOpen && (
              <div className="absolute top-full right-0 mt-2 max-h-[72dvh] w-[min(288px,calc(100vw-24px))] overflow-y-auto rounded-lg border border-white/30 bg-black/80 p-4 text-xs text-white shadow-2xl backdrop-blur-md">
                <div className="flex items-center justify-between border-b border-white/15 pb-2">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <Compass className="h-3.5 w-3.5 text-[#2ee57b]" />
                    Camera & Hall View
                  </span>
                  <button
                    type="button"
                    onClick={() => setFilterOpen(false)}
                    className="text-white/60 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                  {PRESETS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        handleSelectPreset(item.id);
                        setFilterOpen(false);
                      }}
                      className={`rounded border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                        preset === item.id
                          ? 'border-[#2ee57b] bg-[#2ee57b]/20 text-[#2ee57b]'
                          : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/10'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="mt-3 border-t border-white/15 pt-3">
                  <div className="mb-1.5 text-[11px] font-semibold text-white/75">
                    Seat Category Filter
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {['ALL', 'Standard', 'Premium', 'VIP', 'Recliner', 'Couple'].map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`rounded px-2 py-1 text-[11px] ${
                          categoryFilter === cat
                            ? 'bg-white text-slate-950 font-semibold'
                            : 'border border-white/20 text-white/80 hover:bg-white/10'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-3 flex flex-col gap-2 border-t border-white/15 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowRecommendations((v) => !v)}
                    className={`flex items-center justify-between rounded border px-2.5 py-1.5 text-[11px] ${
                      showRecommendations
                        ? 'border-white/60 bg-white/15 text-white'
                        : 'border-white/20 text-white/70'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5" /> Best View Markers
                    </span>
                    <span>{showRecommendations ? 'ON' : 'OFF'}</span>
                  </button>

                  <label className="flex items-center justify-between rounded border border-white/20 px-2.5 py-1.5 text-[11px]">
                    <span>3D Quality</span>
                    <select
                      value={quality}
                      onChange={(e) => setQuality(e.target.value as QualityTier)}
                      className="bg-transparent text-right text-white focus:outline-none"
                    >
                      <option value="auto" className="bg-slate-950">Auto</option>
                      <option value="high" className="bg-slate-950">High</option>
                      <option value="medium" className="bg-slate-950">Medium</option>
                      <option value="light" className="bg-slate-950">Light</option>
                    </select>
                  </label>

                  <button
                    type="button"
                    onClick={onFallbackTo2D}
                    className="flex items-center justify-center gap-1.5 rounded border border-white/25 bg-white/10 py-1.5 text-[11px] font-medium text-white hover:bg-white/20"
                  >
                    <Eye className="h-3.5 w-3.5" /> Switch to 2D Seat Map
                  </button>
                </div>
              </div>
            )}

            {/* Quick Navigation & Account Menu */}
            {navMenuOpen && (
              <div className="absolute top-full right-0 mt-2 w-56 rounded-lg border border-white/30 bg-black/80 p-3 text-xs text-white shadow-2xl backdrop-blur-md">
                <div className="mb-2 flex items-center justify-between border-b border-white/15 pb-2">
                  <span className="font-semibold">Phidim Cinema Hall</span>
                  <button
                    type="button"
                    onClick={() => setNavMenuOpen(false)}
                    className="text-white/60 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex flex-col gap-1">
                  <Link to="/movies" className="rounded px-2.5 py-1.5 hover:bg-white/10">
                    All Movies & Trailers
                  </Link>
                  <Link to="/cinemas" className="rounded px-2.5 py-1.5 hover:bg-white/10">
                    Cinemas & Halls
                  </Link>
                  <Link to="/offers" className="rounded px-2.5 py-1.5 hover:bg-white/10">
                    Offers & Promo Codes
                  </Link>
                  <Link to="/my-tickets" className="rounded px-2.5 py-1.5 hover:bg-white/10">
                    My Tickets & Passes
                  </Link>
                  {isAdmin && (
                    <Link to="/admin" className="rounded px-2.5 py-1.5 text-[#2ee57b] hover:bg-white/10">
                      Admin Console
                    </Link>
                  )}
                </div>
                <div className="mt-2 border-t border-white/15 pt-2">
                  {user ? (
                    <div className="space-y-1.5">
                      <div className="truncate px-2 text-[11px] text-white/65">
                        {user.displayName || user.email}
                      </div>
                      <button
                        type="button"
                        onClick={logout}
                        className="w-full rounded border border-white/25 py-1.5 text-[11px] font-medium hover:bg-white/10"
                      >
                        Sign Out
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setNavMenuOpen(false);
                        setAuthModalOpen(true);
                      }}
                      className="w-full rounded bg-[#2ee57b] py-1.5 text-[11px] font-bold text-slate-950"
                    >
                      Sign In / Register
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* BOTTOM-LEFT TRANSLUCENT YOUTUBE TRAILER & HALL SOUND HUD (adapts cleanly for portrait/landscape phones & tablets) */}
        <div
          className={`pointer-events-auto absolute z-20 space-y-1.5 sm:space-y-2 ${
            isLandscapeShort
              ? 'bottom-2.5 left-2.5 max-w-[calc(100vw-350px)]'
              : activePopupSeat
                ? 'right-2.5 bottom-[164px] left-2.5 max-w-md sm:right-auto sm:bottom-6 sm:left-6'
                : mySelectedSeats.length > 0
                  ? 'right-2.5 bottom-[132px] left-2.5 max-w-md sm:right-auto sm:bottom-6 sm:left-6'
                  : 'right-2.5 bottom-3 left-2.5 max-w-md sm:right-auto sm:bottom-6 sm:left-6'
          }`}
        >
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-white/40 bg-black/55 px-2.5 py-1.5 text-[11px] font-semibold tracking-wide text-white backdrop-blur-xs hover:bg-white/15 sm:px-3 sm:text-xs"
            >
              {trailerPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span className="sm:hidden">{trailerPlaying ? 'PLAYING' : 'PLAY'}</span>
              <span className="hidden sm:inline">{trailerPlaying ? 'TRAILER PLAYING' : 'PLAY TRAILER'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded border px-2.5 py-1.5 text-[11px] font-semibold tracking-wide backdrop-blur-xs transition-colors sm:px-3 sm:text-xs ${
                trailerMuted
                  ? 'border-amber-300/60 bg-black/55 text-amber-200 hover:bg-white/15'
                  : 'border-[#2ee57b]/70 bg-[#2ee57b]/20 text-[#2ee57b]'
              }`}
            >
              {trailerMuted ? (
                <>
                  <VolumeX className="h-3.5 w-3.5" />
                  <span className="sm:hidden">UNMUTE</span>
                  <span className="hidden sm:inline">HALL SOUND OFF (TAP TO UNMUTE)</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  <span className="sm:hidden">SOUND {hallVolume}%</span>
                  <span className="hidden sm:inline">HALL SOUND ({hallVolume}%)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTrailerInteractive((v) => !v)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded border px-2 py-1.5 text-[11px] font-medium backdrop-blur-xs sm:px-2.5 ${
                trailerInteractive
                  ? 'border-[#2ee57b] bg-[#2ee57b]/20 text-[#2ee57b]'
                  : 'border-white/30 bg-black/45 text-white/80 hover:bg-white/15'
              }`}
              title="Enable clicking YouTube timeline/controls directly on the cinema screen"
            >
              <MousePointerClick className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{trailerInteractive ? 'Screen Interactive' : 'Orbit Hall'}</span>
              <span className="sm:hidden">{trailerInteractive ? 'Screen' : 'Orbit'}</span>
            </button>
          </div>

          {!isLandscapeShort && (
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <label className="inline-flex max-w-full items-center gap-1.5 rounded border border-white/25 bg-black/55 px-2.5 py-1 text-[11px] text-white/90 backdrop-blur-xs">
                <Film className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                <span className="hidden text-white/65 sm:inline">Screen Trailer:</span>
                <select
                  aria-label="Choose YouTube trailer on hall screen"
                  value={activeTrailerMovie.id}
                  onChange={(e) => {
                    setActiveTrailerMovieId(e.target.value);
                    setTrailerPlaying(true);
                  }}
                  className="max-w-[165px] truncate bg-transparent font-medium text-white focus:outline-none sm:max-w-none"
                >
                  {allMovies.map((m) => (
                    <option key={m.id} value={m.id} className="bg-slate-950 text-white">
                      {m.title}
                    </option>
                  ))}
                </select>
              </label>

              {preset === 'seat' && (
                <button
                  type="button"
                  onClick={() => handleSelectPreset('overview')}
                  className="rounded border border-white/35 bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/15"
                >
                  Hall Overview
                </button>
              )}
            </div>
          )}
        </div>

        {/* BOTTOM-RIGHT HIGH-TRANSPARENCY SELECTED SEAT POPUP */}
        {activePopupSeat ? (
          <div
            className={`pointer-events-auto absolute z-20 max-h-[45dvh] overflow-y-auto rounded-lg border border-white/35 bg-black/48 text-white shadow-2xl backdrop-blur-[6px] ${
              isLandscapeShort
                ? 'right-2.5 bottom-2.5 w-[310px] p-3.5'
                : 'right-2.5 bottom-2.5 left-2.5 p-3.5 sm:right-6 sm:bottom-6 sm:left-auto sm:w-[360px] sm:p-6'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-medium text-white/75 sm:text-xs">Selected seat</div>
              {inspectMetrics && (
                <span className="text-[11px] font-medium text-white/80">
                  {activePopupSeat.category} · {inspectMetrics.qualityRating}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-baseline justify-between gap-2">
              <div className="font-display text-lg font-extrabold tracking-wide text-white uppercase sm:text-2xl">
                SEAT {activePopupSeat.id}
              </div>
              <div className="font-mono-num text-xs font-semibold text-[#2ee57b] sm:text-sm">
                NPR {activePopupSeat.priceNpr}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 sm:mt-4 sm:gap-3">
              {popupIsBooked ? (
                <div className="flex-1 rounded border border-red-400/50 bg-red-500/20 px-3 py-2.5 text-center text-xs font-bold tracking-wide text-red-200 uppercase sm:py-3">
                  OCCUPIED · BOOKED
                </div>
              ) : popupIsReserved ? (
                <div className="flex-1 rounded border border-amber-400/50 bg-amber-500/20 px-3 py-2.5 text-center text-xs font-bold tracking-wide text-amber-200 uppercase sm:py-3">
                  HELD BY GUEST
                </div>
              ) : popupIsInCart ? (
                <>
                  <button
                    type="button"
                    onClick={onOpenCheckout}
                    className="min-h-[40px] flex-1 rounded bg-[#2ee57b] px-4 py-2 text-xs font-bold tracking-wider text-slate-950 uppercase transition-colors hover:bg-[#46ee8c] sm:py-3"
                  >
                    CHECKOUT ({mySelectedSeats.length})
                  </button>
                  <button
                    type="button"
                    disabled={busySeatId === activePopupSeat.id}
                    onClick={handleRemoveClick}
                    className="min-h-[40px] rounded border border-white/50 bg-black/25 px-3.5 py-2 text-xs font-semibold tracking-wider text-white uppercase hover:bg-white/15 disabled:opacity-50 sm:px-4 sm:py-3"
                  >
                    REMOVE
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busySeatId === activePopupSeat.id}
                  onClick={handleAddClick}
                  className="min-h-[40px] flex-1 rounded bg-[#2ee57b] px-4 py-2 text-xs font-bold tracking-wider text-slate-950 uppercase transition-colors hover:bg-[#46ee8c] disabled:opacity-50 sm:px-5 sm:py-3"
                >
                  {busySeatId === activePopupSeat.id ? 'ADDING...' : 'ADD TO CART'}
                </button>
              )}

              <button
                type="button"
                onClick={handleCancelSeatPopup}
                className="min-h-[40px] rounded border border-white/50 bg-black/25 px-3.5 py-2 text-xs font-semibold tracking-wider text-white uppercase transition-colors hover:bg-white/15 sm:px-5 sm:py-3"
              >
                CANCEL
              </button>
            </div>
          </div>
        ) : (
          mySelectedSeats.length > 0 && (
            <div
              className={`pointer-events-auto absolute z-20 rounded-lg border border-white/35 bg-black/48 text-white shadow-2xl backdrop-blur-[6px] ${
                isLandscapeShort
                  ? 'right-2.5 bottom-2.5 w-[290px] p-3.5'
                  : 'right-2.5 bottom-2.5 left-2.5 p-3.5 sm:right-6 sm:bottom-6 sm:left-auto sm:w-[340px] sm:p-5'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-medium text-white/75 sm:text-xs">Tickets in cart</div>
                <span className="font-mono-num text-[11px] text-[#2ee57b]">
                  {mySelectedSeats.length} {mySelectedSeats.length === 1 ? 'Seat' : 'Seats'}
                </span>
              </div>
              <div className="mt-0.5 truncate font-display text-base font-bold text-white sm:text-xl">
                {mySelectedSeats.join(', ')}
              </div>
              <div className="mt-2.5 flex items-center gap-3 sm:mt-4">
                <button
                  type="button"
                  onClick={onOpenCheckout}
                  className="min-h-[40px] flex-1 rounded bg-[#2ee57b] px-5 py-2 text-xs font-bold tracking-wider text-slate-950 uppercase transition-colors hover:bg-[#46ee8c] sm:py-3"
                >
                  CHECKOUT NOW
                </button>
              </div>
            </div>
          )
        )}
      </div>
    </WebGLErrorBoundary>
  );
};
