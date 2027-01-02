import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  MoveRight,
  Navigation,
  RotateCcw,
  Smartphone,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Tour360Hotspot } from '../types/parcela';
import {
  buildRadarConePath,
  clampFovDeg,
  clampPitchDeg,
  computeCompassHeading,
  getCardinalLabel,
  normalizeYawDeg,
  projectHotspotToScreen,
  screenToYawPitch,
} from '../utils/tour360';

export interface Tour360ViewerProps {
  imageUrl: string;
  alt?: string;
  northOffset?: number;
  initialYaw?: number;
  initialPitch?: number;
  hotspots?: Tour360Hotspot[];
  onHotspotClick?: (hotspot: Tour360Hotspot) => void;
  placementMode?: boolean;
  onPickCoords?: (coords: { yaw: number; pitch: number }) => void;
  onHeadingChange?: (headingDeg: number, fovDeg: number) => void;
  showRadar?: boolean;
  radarPoints?: Array<{ id: string; label?: string; relX: number; relY: number; active?: boolean }>;
  compact?: boolean;
  className?: string;
  testId?: string;
}

const VERT_SHADER = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAG_SHADER = `
  precision mediump float;
  varying vec2 v_uv;
  uniform sampler2D u_tex;
  uniform float u_yaw;
  uniform float u_pitch;
  uniform float u_fov;
  uniform float u_aspect;

  const float PI = 3.14159265359;

  void main() {
    float halfH = tan(u_fov * 0.5);
    vec3 dir = normalize(vec3(v_uv.x * halfH * u_aspect, v_uv.y * halfH, -1.0));

    float cosP = cos(u_pitch);
    float sinP = sin(u_pitch);
    vec3 rx = vec3(dir.x, dir.y * cosP - dir.z * sinP, dir.y * sinP + dir.z * cosP);

    float cosY = cos(u_yaw);
    float sinY = sin(u_yaw);
    vec3 worldDir = normalize(vec3(rx.x * cosY - rx.z * sinY, rx.y, rx.x * sinY + rx.z * cosY));

    float lon = atan(worldDir.x, -worldDir.z);
    float lat = asin(clamp(worldDir.y, -1.0, 1.0));

    float u = fract((lon / (2.0 * PI)) + 0.5);
    float v = clamp(0.5 - (lat / PI), 0.001, 0.999);

    gl_FragColor = texture2D(u_tex, vec2(u, v));
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function Tour360Viewer({
  imageUrl,
  alt = 'Vista panorámica 360°',
  northOffset = 0,
  initialYaw = 0,
  initialPitch = 0,
  hotspots = [],
  onHotspotClick,
  placementMode = false,
  onPickCoords,
  onHeadingChange,
  showRadar = true,
  radarPoints,
  compact = false,
  className = '',
  testId = 'tour360-viewer',
}: Tour360ViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const glStateRef = useRef<{
    gl: WebGLRenderingContext;
    program: WebGLProgram;
    texture: WebGLTexture;
    uYaw: WebGLUniformLocation | null;
    uPitch: WebGLUniformLocation | null;
    uFov: WebGLUniformLocation | null;
    uAspect: WebGLUniformLocation | null;
  } | null>(null);
  const modeRef = useRef<'webgl' | '2d'>('webgl');

  const [camera, setCamera] = useState(() => ({
    yaw: normalizeYawDeg(initialYaw),
    pitch: clampPitchDeg(initialPitch),
    fov: compact ? 80 : 75,
  }));
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  const [viewport, setViewport] = useState({ width: 800, height: 480 });
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const [loadedUrl, setLoadedUrl] = useState<string>('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [gyroEnabled, setGyroEnabled] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    startYaw: number;
    startPitch: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, startYaw: 0, startPitch: 0 });

  const renderFrame = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img) return;
    const cam = cameraRef.current;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(canvas.clientWidth || viewportRef.current.width));
    const height = Math.max(1, Math.round(canvas.clientHeight || viewportRef.current.height));
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    if (modeRef.current === 'webgl' && glStateRef.current) {
      const { gl, program, texture, uYaw, uPitch, uFov, uAspect } = glStateRef.current;
      gl.viewport(0, 0, targetW, targetH);
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1f(uYaw, (cam.yaw * Math.PI) / 180);
      gl.uniform1f(uPitch, (cam.pitch * Math.PI) / 180);
      gl.uniform1f(uFov, (cam.fov * Math.PI) / 180);
      gl.uniform1f(uAspect, width / height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return;
    }

    // 2D Canvas seamless equirectangular wraparound fallback
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const imgW = img.naturalWidth || img.width || 1000;
    const imgH = img.naturalHeight || img.height || 500;
    const hFov = cam.fov * (width / height);
    const scaleX = imgW / 360;
    const scaleY = imgH / 180;
    const viewSrcW = Math.min(imgW, Math.max(1, hFov * scaleX));
    const viewSrcH = Math.min(imgH, Math.max(1, cam.fov * scaleY));

    const centerX = ((normalizeYawDeg(cam.yaw) / 360) * imgW + imgW) % imgW;
    const centerY = imgH * 0.5 - (cam.pitch / 180) * imgH;
    let srcX = centerX - viewSrcW / 2;
    const srcY = Math.max(0, Math.min(imgH - viewSrcH, centerY - viewSrcH / 2));

    if (srcX < 0) srcX += imgW;

    if (srcX + viewSrcW <= imgW) {
      ctx.drawImage(img, srcX, srcY, viewSrcW, viewSrcH, 0, 0, width, height);
    } else {
      const part1SrcW = imgW - srcX;
      const part2SrcW = viewSrcW - part1SrcW;
      const part1DstW = (part1SrcW / viewSrcW) * width;
      ctx.drawImage(img, srcX, srcY, part1SrcW, viewSrcH, 0, 0, part1DstW, height);
      ctx.drawImage(img, 0, srcY, part2SrcW, viewSrcH, part1DstW, 0, width - part1DstW, height);
    }
  }, []);

  // Initialize WebGL context once per canvas mount
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let gl: WebGLRenderingContext | null = null;
    try {
      gl = canvas.getContext('webgl', { preserveDrawingBuffer: false, antialias: true });
    } catch {
      gl = null;
    }

    if (!gl) {
      modeRef.current = '2d';
      glStateRef.current = null;
      return;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SHADER);
    if (!vs || !fs) {
      modeRef.current = '2d';
      glStateRef.current = null;
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      modeRef.current = '2d';
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      modeRef.current = '2d';
      return;
    }

    const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const texture = gl.createTexture();
    if (!texture) {
      modeRef.current = '2d';
      return;
    }
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // WebGL 1 requires CLAMP_TO_EDGE for NPOT textures; horizontal 360° wrap is handled via fract(u) in FRAG_SHADER.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const uTex = gl.getUniformLocation(program, 'u_tex');
    if (uTex) gl.uniform1i(uTex, 0);

    modeRef.current = 'webgl';
    glStateRef.current = {
      gl,
      program,
      texture,
      uYaw: gl.getUniformLocation(program, 'u_yaw'),
      uPitch: gl.getUniformLocation(program, 'u_pitch'),
      uFov: gl.getUniformLocation(program, 'u_fov'),
      uAspect: gl.getUniformLocation(program, 'u_aspect'),
    };

    const handleLost = (e: Event) => {
      e.preventDefault();
      modeRef.current = '2d';
      glStateRef.current = null;
      renderFrame();
    };
    canvas.addEventListener('webglcontextlost', handleLost);
    return () => {
      canvas.removeEventListener('webglcontextlost', handleLost);
    };
  }, [renderFrame]);

  // Reset camera when changing scene URL or initial orientation
  useEffect(() => {
    setCamera({
      yaw: normalizeYawDeg(initialYaw),
      pitch: clampPitchDeg(initialPitch),
      fov: compact ? 80 : 75,
    });
  }, [imageUrl, initialYaw, initialPitch, compact]);

  // Load texture image
  useEffect(() => {
    if (!imageUrl) {
      setLoadError('No hay imagen panorámica asignada.');
      return;
    }
    let cancelled = false;
    setLoadError(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      imageRef.current = img;
      if (modeRef.current === 'webgl' && glStateRef.current) {
        const { gl, texture } = glStateRef.current;
        try {
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        } catch {
          // Si hay CORS estricto, fallback a 2D canvas
          modeRef.current = '2d';
        }
      }
      setLoadedUrl(imageUrl);
      renderFrame();
      requestAnimationFrame(renderFrame);
    };
    img.onerror = () => {
      if (cancelled) return;
      setLoadError('No se pudo cargar la fotografía panorámica 360°.');
    };
    img.src = imageUrl;

    return () => {
      cancelled = true;
    };
  }, [imageUrl, renderFrame]);

  // Observe container dimensions
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // Re-render on camera or viewport updates
  useEffect(() => {
    const id = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(id);
  }, [camera, viewport, loadedUrl, renderFrame]);

  // Broadcast live compass heading
  const headingDeg = useMemo(
    () => computeCompassHeading(camera.yaw, northOffset),
    [camera.yaw, northOffset]
  );

  useEffect(() => {
    onHeadingChange?.(headingDeg, camera.fov);
  }, [headingDeg, camera.fov, onHeadingChange]);

  // Mobile gyroscope orientation handler
  useEffect(() => {
    if (!gyroEnabled) return;
    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (event.alpha === null || event.beta === null) return;
      setCamera((prev) => ({
        ...prev,
        yaw: normalizeYawDeg(360 - event.alpha!),
        pitch: clampPitchDeg(event.beta! - 90),
      }));
    };
    window.addEventListener('deviceorientation', handleOrientation);
    return () => window.removeEventListener('deviceorientation', handleOrientation);
  }, [gyroEnabled]);

  const handleToggleGyro = async () => {
    if (gyroEnabled) {
      setGyroEnabled(false);
      return;
    }
    const devOrientation = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOrientation?.requestPermission === 'function') {
      try {
        const perm = await devOrientation.requestPermission();
        if (perm !== 'granted') return;
      } catch {
        return;
      }
    }
    setGyroEnabled(true);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest('[data-tour-ui="true"]')) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      startYaw: cameraRef.current.yaw,
      startPitch: cameraRef.current.pitch,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 4) {
      dragRef.current.moved = true;
    }
    const sens = (cameraRef.current.fov / Math.max(300, viewport.height)) * 0.9;
    setCamera((prev) => ({
      ...prev,
      yaw: normalizeYawDeg(dragRef.current.startYaw - dx * sens),
      pitch: clampPitchDeg(dragRef.current.startPitch + dy * sens),
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    setIsDragging(false);

    if (!wasMoved && placementMode && onPickCoords && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const coords = screenToYawPitch({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        cameraYaw: cameraRef.current.yaw,
        cameraPitch: cameraRef.current.pitch,
        fovDeg: cameraRef.current.fov,
        width: rect.width,
        height: rect.height,
      });
      onPickCoords(coords);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    setCamera((prev) => ({
      ...prev,
      fov: clampFovDeg(prev.fov + e.deltaY * 0.04),
    }));
  };

  const projectedHotspots = useMemo(() => {
    return hotspots
      .map((hs) => ({
        hs,
        pos: projectHotspotToScreen({
          hotspotYaw: hs.yaw,
          hotspotPitch: hs.pitch,
          cameraYaw: camera.yaw,
          cameraPitch: camera.pitch,
          fovDeg: camera.fov,
          width: viewport.width,
          height: viewport.height,
        }),
      }))
      .filter((item) => item.pos.visible);
  }, [hotspots, camera, viewport]);

  const cardinal = getCardinalLabel(headingDeg);
  const radarConePath = buildRadarConePath(44, 44, 34, headingDeg, camera.fov);
  const isLoading = !loadError && loadedUrl !== imageUrl;

  return (
    <div
      ref={containerRef}
      data-testid={testId}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      role="application"
      aria-label={alt}
      className={`relative w-full h-full overflow-hidden select-none touch-none bg-stone-950 ${
        placementMode ? 'cursor-crosshair' : isDragging ? 'cursor-grabbing' : 'cursor-grab'
      } ${className}`}
    >
      <canvas
        ref={canvasRef}
        data-testid={`${testId}-canvas`}
        className="block w-full h-full"
      />

      {/* Loading / Error State */}
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-stone-950/75 text-white text-xs font-semibold pointer-events-none">
          Cargando panorama 360°…
        </div>
      )}
      {loadError && (
        <div className="absolute inset-0 flex items-center justify-center bg-stone-950/90 text-rose-200 text-xs font-semibold px-6 text-center">
          {loadError}
        </div>
      )}

      {/* Projected 3D Hotspots */}
      {projectedHotspots.map(({ hs, pos }) => (
        <button
          key={hs.id}
          type="button"
          data-tour-ui="true"
          data-testid={`hotspot-${hs.id}`}
          onClick={(e) => {
            e.stopPropagation();
            onHotspotClick?.(hs);
          }}
          style={{
            left: `${pos.x}px`,
            top: `${pos.y}px`,
            transform: 'translate(-50%, -50%)',
          }}
          className="group absolute z-20 flex flex-col items-center gap-1 cursor-pointer focus:outline-none"
          title={hs.label || 'Ir a siguiente escena'}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-stone-900 shadow-lg ring-2 ring-emerald-500/70 transition-transform duration-150 group-hover:scale-110">
            <MoveRight className="h-4 w-4 text-[#2D6A4F]" aria-hidden="true" />
          </span>
          {hs.label && (
            <span className="whitespace-nowrap rounded-md bg-stone-950/85 px-2 py-0.5 text-[11px] font-semibold text-white shadow">
              {hs.label}
            </span>
          )}
        </button>
      ))}

      {/* Placement Mode Banner */}
      {placementMode && (
        <div
          data-tour-ui="true"
          className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-lg bg-amber-500 text-stone-950 px-3 py-1.5 text-xs font-bold shadow-lg"
        >
          <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Haz clic en el panorama para ubicar la flecha</span>
        </div>
      )}

      {/* Top-Right Compass synced to north_offset */}
      <div
        data-tour-ui="true"
        data-testid={`${testId}-compass`}
        className="absolute top-3 right-3 z-20 flex items-center gap-2 rounded-lg bg-stone-950/80 backdrop-blur-sm border border-white/15 px-2.5 py-1.5 text-white shadow-md"
      >
        <div
          className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10"
          style={{ transform: `rotate(${-headingDeg}deg)` }}
          aria-hidden="true"
        >
          <Navigation className="h-3.5 w-3.5 text-emerald-400 fill-emerald-400/30" />
        </div>
        <div className="leading-none">
          <div className="text-[11px] font-bold font-mono-nums tabular-nums">
            {Math.round(headingDeg)}° {cardinal}
          </div>
          {!compact && (
            <div className="text-[9px] text-white/60 uppercase tracking-wider">Brújula</div>
          )}
        </div>
      </div>

      {/* Mini-Map Radar with Vision Cone */}
      {showRadar && !compact && (
        <div
          data-tour-ui="true"
          data-testid={`${testId}-radar`}
          className="absolute bottom-3 left-3 z-20 rounded-xl bg-stone-950/80 backdrop-blur-sm border border-white/15 p-2 text-white shadow-lg"
          aria-label="Radar de orientación 360°"
        >
          <svg width="88" height="88" viewBox="0 0 88 88" className="block">
            <circle cx="44" cy="44" r="36" fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
            <circle cx="44" cy="44" r="22" fill="none" stroke="rgba(255,255,255,0.12)" strokeDasharray="2 2" strokeWidth="1" />
            <line x1="44" y1="8" x2="44" y2="80" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
            <line x1="8" y1="44" x2="80" y2="44" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
            <text x="44" y="6" textAnchor="middle" fill="#6ee7b7" fontSize="8" fontWeight="700">
              N
            </text>
            <path d={radarConePath} fill="rgba(52, 211, 153, 0.34)" stroke="#34d399" strokeWidth="1" />
            {radarPoints?.map((pt) => (
              <circle
                key={pt.id}
                cx={44 + pt.relX * 28}
                cy={44 + pt.relY * 28}
                r={pt.active ? 3.5 : 2.5}
                fill={pt.active ? '#34d399' : '#f8fafc'}
                stroke="#0f172a"
                strokeWidth="1"
              />
            ))}
            <circle cx="44" cy="44" r="4" fill="#ffffff" stroke="#065f46" strokeWidth="1.5" />
          </svg>
          <div className="mt-1 flex items-center justify-center gap-1 text-[9px] text-white/75 font-mono-nums tabular-nums">
            <Compass className="h-2.5 w-2.5 text-emerald-400" aria-hidden="true" />
            <span>Campo {Math.round(camera.fov)}°</span>
          </div>
        </div>
      )}

      {/* Compact Controls Bottom-Right */}
      <div
        data-tour-ui="true"
        className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5 rounded-lg bg-stone-950/80 backdrop-blur-sm border border-white/15 p-1 text-white shadow-md"
      >
        <button
          type="button"
          onClick={() => setCamera((p) => ({ ...p, fov: clampFovDeg(p.fov - 12) }))}
          aria-label="Acercar zoom"
          className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-white/15 transition-colors cursor-pointer"
        >
          <ZoomIn className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setCamera((p) => ({ ...p, fov: clampFovDeg(p.fov + 12) }))}
          aria-label="Alejar zoom"
          className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-white/15 transition-colors cursor-pointer"
        >
          <ZoomOut className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setCamera({ yaw: normalizeYawDeg(initialYaw), pitch: clampPitchDeg(initialPitch), fov: compact ? 80 : 75 })}
          aria-label="Restablecer vista"
          className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-white/15 transition-colors cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        {typeof window !== 'undefined' && 'DeviceOrientationEvent' in window && !compact && (
          <button
            type="button"
            onClick={() => void handleToggleGyro()}
            aria-label="Activar giroscopio móvil"
            title="Giroscopio móvil"
            className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer ${
              gyroEnabled ? 'bg-emerald-600 text-white' : 'hover:bg-white/15 text-white/90'
            }`}
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
