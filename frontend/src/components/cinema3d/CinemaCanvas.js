import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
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
import { useAuth } from '../../context/AuthContext.js';
import { computeSeatViewingMetrics, getTopRecommendedSeatIds } from '../../utils/seatRecommendation.js';
import {
  AuditoriumEnvironment,
  extractYouTubeId,
  YouTube3DScreen,
} from './AuditoriumEnvironment.js';
import { CameraRig } from './CameraRig.js';
import { InstancedSeats } from './InstancedSeats.js';

class WebGLErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error, info) {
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

const StudioEnvironmentRig = ({ isSoftwareGl }) => {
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

function detectSoftwareWebGL() {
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

const PRESETS = [
  { id: 'overview', label: 'Hall Overview' },
  { id: 'screen', label: 'Screen View' },
  { id: 'front', label: 'Front Row' },
  { id: 'side', label: 'Side View' },
  { id: 'birdseye', label: "Bird's Eye" },
  { id: 'seat', label: 'Seat View' },
];

export const CinemaCanvas = ({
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
  const [quality, setQuality] = useState('auto');
  const [contextLost, setContextLost] = useState(false);
  const [preset, setPreset] = useState('overview');
  const [presetNonce, setPresetNonce] = useState(0);
  const [hoveredSeat, setHoveredSeat] = useState(null);
  const [focusedSeat, setFocusedSeat] = useState(null);
  const [showRecommendations, setShowRecommendations] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [filterOpen, setFilterOpen] = useState(false);
  const [navMenuOpen, setNavMenuOpen] = useState(false);
  const [busySeatId, setBusySeatId] = useState(null);

  const [activeTrailerMovieId, setActiveTrailerMovieId] = useState(movie.id);
  const [trailerPlaying, setTrailerPlaying] = useState(true);
  const [trailerMuted, setTrailerMuted] = useState(true);
  const [trailerInteractive, setTrailerInteractive] = useState(false);
  const [ytError, setYtError] = useState(false);
  const ytControllerRef = useRef(null);
  const css3dRootRef = useRef(null);
  const css3dCameraRef = useRef(null);
  const css3dObjectRef = useRef(null);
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
    const set = new Set(bookedSeats);
    otherReservedSeats.forEach((s) => set.add(s));
    return set;
  }, [bookedSeats, otherReservedSeats]);

  const recommendedSet = useMemo(
    () => getTopRecommendedSeatIds(auditorium.seats, auditorium.dimensions, unavailableSet, 6),
    [auditorium.seats, auditorium.dimensions, unavailableSet]
  );

  const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
  const effectiveQuality = useMemo(() => {
    if (quality !== 'auto') return quality;
    if (glProbe.isSoftwareGl || isMobileViewport) return 'light';
    return 'high';
  }, [quality, glProbe.isSoftwareGl, isMobileViewport]);

  const activePopupSeat = focusedSeat;
  const inspectSeat = hoveredSeat || focusedSeat;
  const inspectMetrics = useMemo(() => {
    if (!inspectSeat) return null;
    const isAvail = !bookedSet.has(inspectSeat.id) && !otherReservedSet.has(inspectSeat.id);
    return computeSeatViewingMetrics(inspectSeat, auditorium.dimensions, isAvail);
  }, [inspectSeat, auditorium.dimensions, bookedSet, otherReservedSet]);

  const hallVolume = useMemo(() => {
    if (!focusedSeat) return 85;
    const metrics = computeSeatViewingMetrics(focusedSeat, auditorium.dimensions, true);
    const distAtten = Math.max(0, Math.min(28, (metrics.distanceMeters - 7) * 1.4));
    const angleAtten = Math.min(10, Math.abs(metrics.horizontalAngleDeg) * 0.18);
    return Math.round(Math.max(62, Math.min(98, 98 - distAtten - angleAtten)));
  }, [focusedSeat, auditorium.dimensions]);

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

  const handleSeatClick = (seat) => {
    if (bookedSet.has(seat.id) || otherReservedSet.has(seat.id)) return;
    setFocusedSeat(seat);
    setFilterOpen(false);
    setNavMenuOpen(false);
    setPreset('seat');
    setPresetNonce((n) => n + 1);
  };

  const handleSelectPreset = (nextPreset) => {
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
      <div className="relative h-screen w-screen overflow-hidden bg-[#07080d] select-none">
        <Canvas
          style={{ position: 'absolute', inset: 0, zIndex: 1 }}
          shadows={effectiveQuality !== 'light'}
          dpr={effectiveQuality === 'high' ? [1, 2] : 1}
          camera={{ fov: 58, near: 0.2, far: 160, position: [-9, 9, 12] }}
          gl={{
            alpha: true,
            antialias: effectiveQuality !== 'light',
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 0.96,
          }}
          onCreated={({ gl }) => {
            gl.outputColorSpace = THREE.SRGBColorSpace;
            gl.setClearColor(0x000000, 0);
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

          <AuditoriumEnvironment
            dimensions={auditorium.dimensions}
            movieTitle={activeTrailerMovie.title}
            format={format}
            accentColor={activeTrailerMovie.accentColor}
            posterUrl={activeTrailerMovie.posterUrl}
            isSoftwareGl={glProbe.isSoftwareGl || effectiveQuality === 'light'}
            ytError={ytError}
            trailerInteractive={trailerInteractive}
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

          <CameraRig
            preset={preset}
            presetNonce={presetNonce}
            selectedSeat={focusedSeat}
            dimensions={auditorium.dimensions}
            isSoftwareGl={glProbe.isSoftwareGl || effectiveQuality === 'light'}
          />
        </Canvas>

        {/* Perspective-Synced 3D Cinema Screen YouTube Layer */}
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
              pointerEvents: 'none',
              zIndex: trailerInteractive ? 5 : 0,
              background: 'transparent',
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
                  visibility: 'hidden',
                  pointerEvents: 'none',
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

        {/* TOP-LEFT FLOATING TRANSLUCENT HEADER */}
        <div className="pointer-events-none absolute top-4 left-4 right-4 z-20 flex flex-wrap items-start justify-between gap-4 sm:top-6 sm:left-6 sm:right-6">
          <div className="pointer-events-auto flex flex-col gap-1">
            <div className="flex items-center gap-3">
              {isHomePage ? (
                <span className="font-display text-sm font-bold tracking-wider text-white">
                  PHIDIM <span className="text-[#2ee57b]">CINEMA HALL</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-1 text-xs font-medium text-white/80 hover:text-white"
                  aria-label="Back to movie details"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Back</span>
                </button>
              )}
              <span className="text-xs text-white/50">·</span>
              <span className="text-xs text-white/70">
                {cinemaName} · Panchthar
              </span>
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-base leading-snug text-white/75 drop-shadow sm:text-xl">
              <span>Selecting seats for</span>
              <select
                aria-label="Switch movie in 3D hall"
                value={movie.id}
                onChange={(e) => {
                  const nextMovShows = allShows.filter((s) => s.movieId === e.target.value);
                  if (nextMovShows[0]) onSwitchShow(nextMovShows[0].id);
                }}
                className="cursor-pointer rounded border border-white/25 bg-black/35 px-2 py-0.5 font-bold text-white backdrop-blur-xs hover:border-white/55 focus:outline-none"
              >
                {(nowShowingMovies.length > 0 ? nowShowingMovies : [movie]).map((m) => (
                  <option key={m.id} value={m.id} className="bg-slate-950 text-white">
                    {m.title}
                  </option>
                ))}
              </select>
              <span>on</span>
              <select
                aria-label="Switch showtime"
                value={show.id}
                onChange={(e) => onSwitchShow(e.target.value)}
                className="cursor-pointer rounded border border-white/25 bg-black/35 px-2 py-0.5 font-bold text-white backdrop-blur-xs hover:border-white/55 focus:outline-none"
              >
                {(showsForCurrentMovie.length > 0 ? showsForCurrentMovie : [show]).map((s) => (
                  <option key={s.id} value={s.id} className="bg-slate-950 text-white">
                    {s.date} {s.startTime}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-white/65">
              {countdownLabel && (
                <span className="font-mono-num text-[#2ee57b]">
                  Seat Hold Expires {countdownLabel}
                </span>
              )}
              {hoveredSeat && !focusedSeat && inspectMetrics && (
                <span className="text-white">
                  Hovering Seat {hoveredSeat.id} ({hoveredSeat.category} · NPR {hoveredSeat.priceNpr} · {inspectMetrics.qualityRating})
                </span>
              )}
            </div>
          </div>

          {/* TOP-RIGHT OUTLINED TRANSLUCENT ACTION BUTTONS */}
          <div className="pointer-events-auto relative flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenCheckout}
              className="inline-flex items-center gap-2 rounded border border-white/55 bg-black/30 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/15"
            >
              <span>Your Tickets</span>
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
              className={`inline-flex items-center gap-2 rounded border px-4 py-2.5 text-xs font-semibold backdrop-blur-xs transition-colors ${
                filterOpen
                  ? 'border-white bg-white/20 text-white'
                  : 'border-white/55 bg-black/30 text-white hover:bg-white/15'
              }`}
            >
              <span>Filter</span>
              <SlidersHorizontal className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setNavMenuOpen((v) => !v);
                setFilterOpen(false);
              }}
              aria-label="Open platform menu"
              className={`inline-flex items-center justify-center rounded border px-3 py-2.5 text-xs font-semibold backdrop-blur-xs transition-colors ${
                navMenuOpen
                  ? 'border-white bg-white/20 text-white'
                  : 'border-white/55 bg-black/30 text-white hover:bg-white/15'
              }`}
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Filter & Camera Presets Popover */}
            {filterOpen && (
              <div className="absolute top-full right-0 mt-2 w-72 rounded-lg border border-white/30 bg-black/75 p-4 text-xs text-white shadow-2xl backdrop-blur-md">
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
                      onChange={(e) => setQuality(e.target.value)}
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

        {/* BOTTOM-LEFT TRANSLUCENT YOUTUBE TRAILER & HALL SOUND HUD */}
        <div className="pointer-events-auto absolute bottom-5 left-4 z-20 max-w-md space-y-2 sm:bottom-7 sm:left-6">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="inline-flex items-center gap-1.5 rounded border border-white/40 bg-black/45 px-3 py-1.5 text-xs font-semibold tracking-wide text-white backdrop-blur-xs hover:bg-white/15"
            >
              {trailerPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{trailerPlaying ? 'TRAILER PLAYING' : 'PLAY TRAILER'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              className={`inline-flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-semibold tracking-wide backdrop-blur-xs transition-colors ${
                trailerMuted
                  ? 'border-amber-300/60 bg-black/45 text-amber-200 hover:bg-white/15'
                  : 'border-[#2ee57b]/70 bg-[#2ee57b]/20 text-[#2ee57b]'
              }`}
            >
              {trailerMuted ? (
                <>
                  <VolumeX className="h-3.5 w-3.5" /> HALL SOUND OFF (TAP TO UNMUTE)
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" /> HALL SOUND ON ({hallVolume}%)
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTrailerInteractive((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-[11px] font-medium backdrop-blur-xs ${
                trailerInteractive
                  ? 'border-[#2ee57b] bg-[#2ee57b]/20 text-[#2ee57b]'
                  : 'border-white/30 bg-black/40 text-white/80 hover:bg-white/15'
              }`}
              title="Enable clicking YouTube timeline/controls directly on the cinema screen"
            >
              <MousePointerClick className="h-3.5 w-3.5" />
              <span>{trailerInteractive ? 'Screen Interactive' : 'Orbit Hall'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded border border-white/25 bg-black/45 px-2.5 py-1 text-[11px] text-white/90 backdrop-blur-xs">
              <Film className="h-3.5 w-3.5 text-amber-300" />
              <span className="text-white/65">Screen Trailer:</span>
              <select
                aria-label="Choose YouTube trailer on hall screen"
                value={activeTrailerMovie.id}
                onChange={(e) => {
                  setActiveTrailerMovieId(e.target.value);
                  setTrailerPlaying(true);
                }}
                className="bg-transparent font-medium text-white focus:outline-none"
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
                className="rounded border border-white/35 bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/15"
              >
                Hall Overview
              </button>
            )}
          </div>
        </div>

        {/* BOTTOM-RIGHT HIGH-TRANSPARENCY SELECTED SEAT POPUP */}
        {activePopupSeat ? (
          <div className="pointer-events-auto absolute right-4 bottom-5 z-20 w-[min(360px,calc(100vw-32px))] rounded border border-white/35 bg-black/32 p-6 text-white shadow-2xl backdrop-blur-[4px] sm:right-6 sm:bottom-7">
            <div className="text-xs font-medium text-white/75">Selected seat</div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <div className="font-display text-2xl font-extrabold tracking-wide text-white uppercase">
                SEAT {activePopupSeat.id}
              </div>
              {inspectMetrics && (
                <span className="text-[11px] font-medium text-white/75">
                  {activePopupSeat.category} · {inspectMetrics.qualityRating}
                </span>
              )}
            </div>
            <div className="mt-0.5 font-mono-num text-sm font-medium text-white/85">
              PRICE: NPR {activePopupSeat.priceNpr}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              {popupIsBooked ? (
                <div className="flex-1 rounded border border-red-400/50 bg-red-500/20 px-4 py-3 text-center text-xs font-bold tracking-wide text-red-200 uppercase">
                  ALREADY BOOKED
                </div>
              ) : popupIsReserved ? (
                <div className="flex-1 rounded border border-amber-400/50 bg-amber-500/20 px-4 py-3 text-center text-xs font-bold tracking-wide text-amber-200 uppercase">
                  HELD BY GUEST
                </div>
              ) : popupIsInCart ? (
                <>
                  <button
                    type="button"
                    onClick={onOpenCheckout}
                    className="flex-1 rounded bg-[#2ee57b] px-4 py-3 text-xs font-bold tracking-wider text-slate-950 uppercase transition-colors hover:bg-[#46ee8c]"
                  >
                    CHECKOUT ({mySelectedSeats.length})
                  </button>
                  <button
                    type="button"
                    disabled={busySeatId === activePopupSeat.id}
                    onClick={handleRemoveClick}
                    className="rounded border border-white/50 bg-black/25 px-4 py-3 text-xs font-semibold tracking-wider text-white uppercase hover:bg-white/15 disabled:opacity-50"
                  >
                    REMOVE
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busySeatId === activePopupSeat.id}
                  onClick={handleAddClick}
                  className="flex-1 rounded bg-[#2ee57b] px-5 py-3 text-xs font-bold tracking-wider text-slate-950 uppercase transition-colors hover:bg-[#46ee8c] disabled:opacity-50"
                >
                  {busySeatId === activePopupSeat.id ? 'ADDING...' : 'ADD TO CART'}
                </button>
              )}

              <button
                type="button"
                onClick={handleCancelSeatPopup}
                className="rounded border border-white/50 bg-black/25 px-5 py-3 text-xs font-semibold tracking-wider text-white uppercase transition-colors hover:bg-white/15"
              >
                CANCEL
              </button>
            </div>
          </div>
        ) : (
          mySelectedSeats.length > 0 && (
            <div className="pointer-events-auto absolute right-4 bottom-5 z-20 w-[min(340px,calc(100vw-32px))] rounded border border-white/35 bg-black/32 p-5 text-white shadow-2xl backdrop-blur-[4px] sm:right-6 sm:bottom-7">
              <div className="text-xs font-medium text-white/75">Tickets in cart</div>
              <div className="mt-1 font-display text-xl font-bold text-white">
                {mySelectedSeats.length} {mySelectedSeats.length === 1 ? 'Seat' : 'Seats'} ({mySelectedSeats.join(', ')})
              </div>
              <div className="mt-4 flex items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenCheckout}
                  className="flex-1 rounded bg-[#2ee57b] px-5 py-3 text-xs font-bold tracking-wider text-slate-950 uppercase transition-colors hover:bg-[#46ee8c]"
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
