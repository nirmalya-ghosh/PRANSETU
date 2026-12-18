import React, { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';

export interface HeatSignalPoint {
  id: string;
  lat: number;
  lng: number;
  intensity: number; // 0..1
  isCritical: boolean;
  isSelected: boolean;
}

interface TacticalCanvasOverlayProps {
  points: HeatSignalPoint[];
  radarCenter: { lat: number; lng: number } | null;
  showHeatmap: boolean;
  showRadar: boolean;
}

export const TacticalCanvasOverlay: React.FC<TacticalCanvasOverlayProps> = ({
  points,
  radarCenter,
  showHeatmap,
  showRadar
}) => {
  const map = useMap();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointsRef = useRef(points);
  const radarCenterRef = useRef(radarCenter);
  const flagsRef = useRef({ showHeatmap, showRadar });

  pointsRef.current = points;
  radarCenterRef.current = radarCenter;
  flagsRef.current = { showHeatmap, showRadar };

  useEffect(() => {
    const container = map.getContainer();
    if (!container) return;

    const canvas = document.createElement('canvas');
    canvas.style.position = 'absolute';
    canvas.style.top = '0';
    canvas.style.left = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '450';
    container.appendChild(canvas);
    canvasRef.current = canvas;

    let sweepAngle = 0;
    let rafId = 0;

    const resizeCanvas = () => {
      const size = map.getSize();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(size.x * dpr) || canvas.height !== Math.round(size.y * dpr)) {
        canvas.width = Math.round(size.x * dpr);
        canvas.height = Math.round(size.y * dpr);
      }
    };

    const drawFrame = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      resizeCanvas();

      const size = map.getSize();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.x, size.y);

      const { showHeatmap: drawHeat, showRadar: drawRad } = flagsRef.current;
      const zoom = map.getZoom();

      // 1. Real-time SOS Thermal Density Heatmap
      if (drawHeat && pointsRef.current.length > 0) {
        const radius = Math.max(36, Math.min(115, 22 + (zoom - 9) * 11));
        for (const pt of pointsRef.current) {
          if (!Number.isFinite(pt.lat) || !Number.isFinite(pt.lng)) continue;
          const px = map.latLngToContainerPoint(L.latLng(pt.lat, pt.lng));
          if (px.x < -radius || px.y < -radius || px.x > size.x + radius || px.y > size.y + radius) {
            continue;
          }

          const grad = ctx.createRadialGradient(px.x, px.y, 2, px.x, px.y, radius * (0.85 + pt.intensity * 0.45));
          if (pt.isCritical) {
            grad.addColorStop(0, 'rgba(255, 70, 95, 0.58)');
            grad.addColorStop(0.28, 'rgba(239, 68, 68, 0.36)');
            grad.addColorStop(0.62, 'rgba(249, 115, 22, 0.16)');
            grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
          } else {
            grad.addColorStop(0, 'rgba(251, 191, 36, 0.48)');
            grad.addColorStop(0.35, 'rgba(245, 158, 11, 0.25)');
            grad.addColorStop(0.7, 'rgba(14, 165, 233, 0.10)');
            grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
          }

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px.x, px.y, radius * (0.85 + pt.intensity * 0.45), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2. Tactical 360-deg SAR Radar Sweep & Reticle around Locked SOS Target
      if (drawRad && radarCenterRef.current) {
        const centerPt = map.latLngToContainerPoint(
          L.latLng(radarCenterRef.current.lat, radarCenterRef.current.lng)
        );
        const maxR = Math.min(size.x, size.y) * 0.42;

        // Subtle dark radar vignette + concentric metric rings
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = 1;
        [0.25, 0.5, 0.75, 1].forEach((ratio) => {
          ctx.beginPath();
          ctx.arc(centerPt.x, centerPt.y, maxR * ratio, 0, Math.PI * 2);
          ctx.stroke();
        });

        // Crosshair axes
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(centerPt.x - maxR, centerPt.y);
        ctx.lineTo(centerPt.x + maxR, centerPt.y);
        ctx.moveTo(centerPt.x, centerPt.y - maxR);
        ctx.lineTo(centerPt.x, centerPt.y + maxR);
        ctx.stroke();
        ctx.setLineDash([]);

        // Rotating sweep wedge
        sweepAngle = (sweepAngle + 0.022) % (Math.PI * 2);
        const wedgeSpan = 0.65;
        ctx.save();
        ctx.translate(centerPt.x, centerPt.y);
        ctx.rotate(sweepAngle);
        const sweepGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, maxR);
        sweepGrad.addColorStop(0, 'rgba(16, 185, 129, 0.28)');
        sweepGrad.addColorStop(0.7, 'rgba(56, 189, 248, 0.10)');
        sweepGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = sweepGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, maxR, -wedgeSpan, 0);
        ctx.closePath();
        ctx.fill();

        // Leading bright radar beam edge
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(maxR, 0);
        ctx.stroke();
        ctx.restore();

        // Highlight target-lock brackets around selected or critical live beacons
        for (const pt of pointsRef.current) {
          if (!pt.isSelected && !pt.isCritical) continue;
          const p = map.latLngToContainerPoint(L.latLng(pt.lat, pt.lng));
          const b = pt.isSelected ? 18 : 13;
          const c = pt.isSelected ? 'rgba(56, 189, 248, 0.9)' : 'rgba(248, 113, 113, 0.65)';
          ctx.strokeStyle = c;
          ctx.lineWidth = pt.isSelected ? 2 : 1.25;
          const leg = 5;
          // 4 corner tactical brackets
          ctx.beginPath();
          ctx.moveTo(p.x - b, p.y - b + leg);
          ctx.lineTo(p.x - b, p.y - b);
          ctx.lineTo(p.x - b + leg, p.y - b);

          ctx.moveTo(p.x + b - leg, p.y - b);
          ctx.lineTo(p.x + b, p.y - b);
          ctx.lineTo(p.x + b, p.y - b + leg);

          ctx.moveTo(p.x - b, p.y + b - leg);
          ctx.lineTo(p.x - b, p.y + b);
          ctx.lineTo(p.x - b + leg, p.y + b);

          ctx.moveTo(p.x + b - leg, p.y + b);
          ctx.lineTo(p.x + b, p.y + b);
          ctx.lineTo(p.x + b, p.y + b - leg);
          ctx.stroke();
        }
      }

      ctx.restore();

      if (drawRad) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const scheduleRedraw = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(drawFrame);
    };

    map.on('move zoom viewreset resize', scheduleRedraw);
    scheduleRedraw();

    return () => {
      window.cancelAnimationFrame(rafId);
      map.off('move zoom viewreset resize', scheduleRedraw);
      if (canvas.parentElement) {
        canvas.parentElement.removeChild(canvas);
      }
      canvasRef.current = null;
    };
  }, [map, showHeatmap, showRadar]);

  return null;
};
