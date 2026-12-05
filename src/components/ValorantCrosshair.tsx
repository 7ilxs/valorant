import React from 'react';
import type { CrosshairSettings } from '../game/types';

export const ValorantCrosshairRenderer: React.FC<{
  crosshair: CrosshairSettings;
  movementErrorPx?: number;
  firingErrorPx?: number;
  zoomScale?: number;
}> = ({ crosshair, movementErrorPx = 0, firingErrorPx = 0, zoomScale = 1 }) => {
  const z = Math.max(1, zoomScale);
  const showMoveErr = crosshair.movementError ?? crosshair.dynamic;
  const showFireErr = crosshair.firingError ?? crosshair.dynamic;
  const extraOffset =
    (showMoveErr ? Math.min(20, movementErrorPx) : 0) +
    (showFireErr ? Math.min(18, firingErrorPx) : 0);
  const gap = Math.max(0, crosshair.gap + extraOffset) * z;
  const len = Math.max(0, crosshair.size) * z;
  const thick = Math.max(1, crosshair.thickness) * z;
  const innerOpacity = crosshair.innerOpacity ?? 1;
  const showOutlines = crosshair.outlines ?? true;
  const outlineThick = Math.max(1, crosshair.outlineThickness ?? 1) * z;
  const outlineOpacity = crosshair.outlineOpacity ?? 0.75;
  const outlineShadow = showOutlines
    ? `0 0 0 ${outlineThick}px rgba(0, 0, 0, ${outlineOpacity})`
    : 'none';
  const showDot = crosshair.centerDot ?? false;
  const dotSize = Math.max(1, crosshair.centerDotSize ?? 2) * z;
  const dotOpacity = crosshair.centerDotOpacity ?? 1;

  const showOuter = Boolean(crosshair.outerLines);
  const outerLen = Math.max(0, crosshair.outerLength ?? 2) * z;
  const outerThick = Math.max(1, crosshair.outerThickness ?? 2) * z;
  const outerGap = Math.max(0, (crosshair.outerOffset ?? 10) + extraOffset * 1.25) * z;
  const outerOpacity = crosshair.outerOpacity ?? 0.35;

  return (
    <div className="pointer-events-none relative h-0 w-0">
      {len > 0 && innerOpacity > 0 && (
        <>
          <div
            style={{
              position: 'absolute',
              left: -thick / 2,
              bottom: gap,
              width: thick,
              height: len,
              backgroundColor: crosshair.color,
              opacity: innerOpacity,
              boxShadow: outlineShadow,
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: -thick / 2,
              top: gap,
              width: thick,
              height: len,
              backgroundColor: crosshair.color,
              opacity: innerOpacity,
              boxShadow: outlineShadow,
            }}
          />
          <div
            style={{
              position: 'absolute',
              top: -thick / 2,
              right: gap,
              width: len,
              height: thick,
              backgroundColor: crosshair.color,
              opacity: innerOpacity,
              boxShadow: outlineShadow,
            }}
          />
          <div
            style={{
              position: 'absolute',
              top: -thick / 2,
              left: gap,
              width: len,
              height: thick,
              backgroundColor: crosshair.color,
              opacity: innerOpacity,
              boxShadow: outlineShadow,
            }}
          />
        </>
      )}

      {showOuter && outerLen > 0 && outerOpacity > 0 && (
        <>
          <div
            style={{
              position: 'absolute',
              left: -outerThick / 2,
              bottom: outerGap,
              width: outerThick,
              height: outerLen,
              backgroundColor: crosshair.color,
              opacity: outerOpacity,
              boxShadow: outlineShadow,
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: -outerThick / 2,
              top: outerGap,
              width: outerThick,
              height: outerLen,
              backgroundColor: crosshair.color,
              opacity: outerOpacity,
              boxShadow: outlineShadow,
            }}
          />
          <div
            style={{
              position: 'absolute',
              top: -outerThick / 2,
              right: outerGap,
              width: outerLen,
              height: outerThick,
              backgroundColor: crosshair.color,
              opacity: outerOpacity,
              boxShadow: outlineShadow,
            }}
          />
          <div
            style={{
              position: 'absolute',
              top: -outerThick / 2,
              left: outerGap,
              width: outerLen,
              height: outerThick,
              backgroundColor: crosshair.color,
              opacity: outerOpacity,
              boxShadow: outlineShadow,
            }}
          />
        </>
      )}

      {showDot && dotOpacity > 0 && (
        <div
          style={{
            position: 'absolute',
            left: -dotSize / 2,
            top: -dotSize / 2,
            width: dotSize,
            height: dotSize,
            backgroundColor: crosshair.color,
            opacity: dotOpacity,
            boxShadow: outlineShadow,
          }}
        />
      )}
    </div>
  );
};

export const ValorantSniperReticle: React.FC<{
  crosshair?: CrosshairSettings | null;
  zoomScale?: number;
}> = ({ crosshair, zoomScale = 1 }) => {
  const z = Math.max(1, zoomScale);
  const color = crosshair?.color || '#FF4655';
  const showDot = crosshair ? crosshair.centerDot !== false : true;
  const dotSize = Math.max(2, (crosshair?.centerDotSize ?? 2) * 2) * z;
  const dotOpacity = crosshair?.centerDotOpacity ?? 1;
  const showOutlines = crosshair ? crosshair.outlines !== false : false;
  const outlineThick = Math.max(1, crosshair?.outlineThickness ?? 1) * z;
  const outlineOpacity = crosshair?.outlineOpacity ?? 0.8;
  const lineThick = Math.max(1, Math.round(z * 0.5));

  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div className="w-full bg-slate-950/85" style={{ height: lineThick }} />
      <div className="absolute h-full bg-slate-950/85" style={{ width: lineThick }} />
      {showDot && dotOpacity > 0 && (
        <div
          className="absolute rounded-full"
          style={{
            width: dotSize,
            height: dotSize,
            backgroundColor: color,
            opacity: dotOpacity,
            boxShadow: showOutlines
              ? `0 0 0 ${outlineThick}px rgba(0, 0, 0, ${outlineOpacity}), 0 0 ${4 * z}px ${color}`
              : `0 0 ${4 * z}px ${color}`,
          }}
        />
      )}
    </div>
  );
};
