import React from 'react';
import type { CrosshairSettings } from '../game/types';

export const ValorantCrosshairRenderer: React.FC<{
  crosshair: CrosshairSettings;
  movementErrorPx?: number;
  firingErrorPx?: number;
}> = ({ crosshair, movementErrorPx = 0, firingErrorPx = 0 }) => {
  const showMoveErr = crosshair.movementError ?? crosshair.dynamic;
  const showFireErr = crosshair.firingError ?? crosshair.dynamic;
  const extraOffset =
    (showMoveErr ? Math.min(20, movementErrorPx) : 0) +
    (showFireErr ? Math.min(18, firingErrorPx) : 0);
  const gap = Math.max(0, crosshair.gap + extraOffset);
  const len = Math.max(0, crosshair.size);
  const thick = Math.max(1, crosshair.thickness);
  const innerOpacity = crosshair.innerOpacity ?? 1;
  const showOutlines = crosshair.outlines ?? true;
  const outlineThick = Math.max(1, crosshair.outlineThickness ?? 1);
  const outlineOpacity = crosshair.outlineOpacity ?? 0.75;
  const outlineShadow = showOutlines
    ? `0 0 0 ${outlineThick}px rgba(0, 0, 0, ${outlineOpacity})`
    : 'none';
  const showDot = crosshair.centerDot ?? false;
  const dotSize = Math.max(1, crosshair.centerDotSize ?? 2);
  const dotOpacity = crosshair.centerDotOpacity ?? 1;

  // Outer Lines
  const showOuter = Boolean(crosshair.outerLines);
  const outerLen = Math.max(0, crosshair.outerLength ?? 2);
  const outerThick = Math.max(1, crosshair.outerThickness ?? 2);
  const outerGap = Math.max(0, (crosshair.outerOffset ?? 10) + extraOffset * 1.25);
  const outerOpacity = crosshair.outerOpacity ?? 0.35;

  return (
    <div className="pointer-events-none relative h-0 w-0">
      {/* Inner Lines */}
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

      {/* Outer Lines */}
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

      {/* Optional Center Dot */}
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
