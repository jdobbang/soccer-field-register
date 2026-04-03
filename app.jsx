import React, { useState, useRef, useCallback, useEffect } from 'react';

// 축구장 키포인트 초기 템플릿 (정규화된 좌표 0-1, 이미지 기준)
const createInitialKeypoints = () => ({
  // 코너 4개
  cornerTopLeft: { x: 0.1, y: 0.1, id: 'cornerTopLeft', label: 'TL' },
  cornerTopRight: { x: 0.9, y: 0.1, id: 'cornerTopRight', label: 'TR' },
  cornerBottomLeft: { x: 0.1, y: 0.9, id: 'cornerBottomLeft', label: 'BL' },
  cornerBottomRight: { x: 0.9, y: 0.9, id: 'cornerBottomRight', label: 'BR' },
  
  // 센터라인
  centerTop: { x: 0.5, y: 0.1, id: 'centerTop', label: 'CT' },
  centerBottom: { x: 0.5, y: 0.9, id: 'centerBottom', label: 'CB' },
  
  // 센터서클 (중심 + 4개 포인트)
  centerCircleCenter: { x: 0.5, y: 0.5, id: 'centerCircleCenter', label: 'CC' },
  centerCircleTop: { x: 0.5, y: 0.38, id: 'centerCircleTop', label: 'C1' },
  centerCircleBottom: { x: 0.5, y: 0.62, id: 'centerCircleBottom', label: 'C2' },
  centerCircleLeft: { x: 0.42, y: 0.5, id: 'centerCircleLeft', label: 'C3' },
  centerCircleRight: { x: 0.58, y: 0.5, id: 'centerCircleRight', label: 'C4' },
  
  // 왼쪽 페널티박스 (4개)
  penaltyLeftTopOuter: { x: 0.1, y: 0.3, id: 'penaltyLeftTopOuter', label: 'PL1' },
  penaltyLeftBottomOuter: { x: 0.1, y: 0.7, id: 'penaltyLeftBottomOuter', label: 'PL2' },
  penaltyLeftTopInner: { x: 0.25, y: 0.3, id: 'penaltyLeftTopInner', label: 'PL3' },
  penaltyLeftBottomInner: { x: 0.25, y: 0.7, id: 'penaltyLeftBottomInner', label: 'PL4' },
  
  // 오른쪽 페널티박스 (4개)
  penaltyRightTopOuter: { x: 0.9, y: 0.3, id: 'penaltyRightTopOuter', label: 'PR1' },
  penaltyRightBottomOuter: { x: 0.9, y: 0.7, id: 'penaltyRightBottomOuter', label: 'PR2' },
  penaltyRightTopInner: { x: 0.75, y: 0.3, id: 'penaltyRightTopInner', label: 'PR3' },
  penaltyRightBottomInner: { x: 0.75, y: 0.7, id: 'penaltyRightBottomInner', label: 'PR4' },
});

// 연결선 정의
const connections = [
  // 외곽선
  ['cornerTopLeft', 'cornerTopRight'],
  ['cornerTopRight', 'cornerBottomRight'],
  ['cornerBottomRight', 'cornerBottomLeft'],
  ['cornerBottomLeft', 'cornerTopLeft'],
  
  // 센터라인
  ['centerTop', 'centerBottom'],
  ['cornerTopLeft', 'centerTop'],
  ['centerTop', 'cornerTopRight'],
  ['cornerBottomLeft', 'centerBottom'],
  ['centerBottom', 'cornerBottomRight'],
  
  // 센터서클
  ['centerCircleCenter', 'centerCircleTop'],
  ['centerCircleCenter', 'centerCircleBottom'],
  ['centerCircleCenter', 'centerCircleLeft'],
  ['centerCircleCenter', 'centerCircleRight'],
  ['centerCircleTop', 'centerCircleRight'],
  ['centerCircleRight', 'centerCircleBottom'],
  ['centerCircleBottom', 'centerCircleLeft'],
  ['centerCircleLeft', 'centerCircleTop'],
  
  // 왼쪽 페널티박스
  ['penaltyLeftTopOuter', 'penaltyLeftTopInner'],
  ['penaltyLeftTopInner', 'penaltyLeftBottomInner'],
  ['penaltyLeftBottomInner', 'penaltyLeftBottomOuter'],
  ['cornerTopLeft', 'penaltyLeftTopOuter'],
  ['penaltyLeftTopOuter', 'penaltyLeftBottomOuter'],
  ['penaltyLeftBottomOuter', 'cornerBottomLeft'],
  
  // 오른쪽 페널티박스
  ['penaltyRightTopOuter', 'penaltyRightTopInner'],
  ['penaltyRightTopInner', 'penaltyRightBottomInner'],
  ['penaltyRightBottomInner', 'penaltyRightBottomOuter'],
  ['cornerTopRight', 'penaltyRightTopOuter'],
  ['penaltyRightTopOuter', 'penaltyRightBottomOuter'],
  ['penaltyRightBottomOuter', 'cornerBottomRight'],
];

// 인접 포인트 맵 생성
const buildAdjacencyMap = () => {
  const map = {};
  connections.forEach(([a, b]) => {
    if (!map[a]) map[a] = [];
    if (!map[b]) map[b] = [];
    if (!map[a].includes(b)) map[a].push(b);
    if (!map[b].includes(a)) map[b].push(a);
  });
  return map;
};

const adjacencyMap = buildAdjacencyMap();

// 체커보드 패턴 컴포넌트
const CheckerboardPattern = () => (
  <pattern id="checkerboard" width="20" height="20" patternUnits="userSpaceOnUse">
    <rect width="10" height="10" fill="#2a2a3a"/>
    <rect x="10" y="10" width="10" height="10" fill="#2a2a3a"/>
    <rect x="10" width="10" height="10" fill="#1a1a2a"/>
    <rect y="10" width="10" height="10" fill="#1a1a2a"/>
  </pattern>
);

export default function SoccerFieldOverlay() {
  const [image, setImage] = useState(null);
  const [imageSize, setImageSize] = useState({ width: 600, height: 400 });
  const [keypoints, setKeypoints] = useState(createInitialKeypoints());
  const [dragging, setDragging] = useState(null);
  const [panning, setPanning] = useState(null);
  const [shiftPressed, setShiftPressed] = useState(false);
  
  // 뷰포트 상태: 팬/줌
  const [viewport, setViewport] = useState({
    offsetX: 150,
    offsetY: 100,
    scale: 1,
  });
  
  const containerRef = useRef(null);
  const [containerSize, setContainerSize] = useState({ width: 900, height: 600 });

  // 컨테이너 크기 감지
  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setContainerSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // Shift 키 감지
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Shift') setShiftPressed(true);
    };
    const handleKeyUp = (e) => {
      if (e.key === 'Shift') setShiftPressed(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // 이미지 업로드 처리
  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          setImageSize({ width: img.width, height: img.height });
          setImage(event.target.result);
          
          // 이미지 중앙에 맞춰서 뷰포트 초기화
          const scale = Math.min(
            (containerSize.width - 100) / img.width,
            (containerSize.height - 100) / img.height,
            1
          );
          setViewport({
            offsetX: (containerSize.width - img.width * scale) / 2,
            offsetY: (containerSize.height - img.height * scale) / 2,
            scale,
          });
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    }
  };

  // 스프링 물리 적용
  const applySpringPhysics = useCallback((points, movedId, dx, dy) => {
    const newPoints = { ...points };
    const visited = new Set([movedId]);
    const queue = [{ id: movedId, factor: 1 }];
    
    while (queue.length > 0) {
      const { id, factor } = queue.shift();
      const neighbors = adjacencyMap[id] || [];
      
      neighbors.forEach(neighborId => {
        if (!visited.has(neighborId)) {
          visited.add(neighborId);
          const newFactor = factor * 0.5;
          
          // 범위 제한 없음 - 이미지 바깥으로 나갈 수 있음
          newPoints[neighborId] = {
            ...newPoints[neighborId],
            x: newPoints[neighborId].x + dx * newFactor,
            y: newPoints[neighborId].y + dy * newFactor,
          };
          
          if (newFactor > 0.1) {
            queue.push({ id: neighborId, factor: newFactor });
          }
        }
      });
    }
    
    return newPoints;
  }, []);

  // 화면 좌표 → 정규화 좌표 변환
  const screenToNormalized = useCallback((screenX, screenY) => {
    const x = (screenX - viewport.offsetX) / (imageSize.width * viewport.scale);
    const y = (screenY - viewport.offsetY) / (imageSize.height * viewport.scale);
    return { x, y };
  }, [viewport, imageSize]);

  // 정규화 좌표 → 화면 좌표 변환
  const normalizedToScreen = useCallback((normX, normY) => {
    const x = normX * imageSize.width * viewport.scale + viewport.offsetX;
    const y = normY * imageSize.height * viewport.scale + viewport.offsetY;
    return { x, y };
  }, [viewport, imageSize]);

  // 마우스 위치 얻기
  const getMousePos = useCallback((e) => {
    const rect = containerRef.current.getBoundingClientRect();
    return {
      screenX: e.clientX - rect.left,
      screenY: e.clientY - rect.top,
    };
  }, []);

  // 휠 줌
  const handleWheel = useCallback((e) => {
    e.preventDefault();
    const { screenX, screenY } = getMousePos(e);
    const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
    
    setViewport(prev => {
      const newScale = Math.max(0.1, Math.min(5, prev.scale * zoomFactor));
      
      // 마우스 위치 기준으로 줌
      const mouseNormX = (screenX - prev.offsetX) / (imageSize.width * prev.scale);
      const mouseNormY = (screenY - prev.offsetY) / (imageSize.height * prev.scale);
      const newOffsetX = screenX - mouseNormX * imageSize.width * newScale;
      const newOffsetY = screenY - mouseNormY * imageSize.height * newScale;
      
      return {
        offsetX: newOffsetX,
        offsetY: newOffsetY,
        scale: newScale,
      };
    });
  }, [getMousePos, imageSize]);

  // 포인트 드래그 시작
  const handlePointMouseDown = (e, pointId) => {
    e.stopPropagation();
    const { screenX, screenY } = getMousePos(e);
    const norm = screenToNormalized(screenX, screenY);
    setDragging({ id: pointId, startX: norm.x, startY: norm.y });
  };

  // 캔버스 팬 시작
  const handleCanvasMouseDown = (e) => {
    const { screenX, screenY } = getMousePos(e);
    setPanning({ startX: screenX, startY: screenY, startOffsetX: viewport.offsetX, startOffsetY: viewport.offsetY });
  };

  // 마우스 이동
  const handleMouseMove = useCallback((e) => {
    const { screenX, screenY } = getMousePos(e);
    
    // 포인트 드래그 중
    if (dragging) {
      const norm = screenToNormalized(screenX, screenY);
      const dx = norm.x - dragging.startX;
      const dy = norm.y - dragging.startY;
      
      setKeypoints(prev => {
        const updated = { ...prev };
        
        updated[dragging.id] = {
          ...updated[dragging.id],
          x: prev[dragging.id].x + dx,
          y: prev[dragging.id].y + dy,
        };
        
        if (shiftPressed) {
          return applySpringPhysics(updated, dragging.id, dx, dy);
        }
        
        return updated;
      });
      
      setDragging(prev => ({ ...prev, startX: norm.x, startY: norm.y }));
    }
    
    // 캔버스 팬 중
    if (panning) {
      const dx = screenX - panning.startX;
      const dy = screenY - panning.startY;
      setViewport(prev => ({
        ...prev,
        offsetX: panning.startOffsetX + dx,
        offsetY: panning.startOffsetY + dy,
      }));
    }
  }, [dragging, panning, shiftPressed, applySpringPhysics, screenToNormalized, getMousePos]);

  const handleMouseUp = () => {
    setDragging(null);
    setPanning(null);
  };

  // JSON 내보내기
  const exportJSON = () => {
    const data = {
      imageSize,
      keypoints: Object.fromEntries(
        Object.entries(keypoints).map(([id, point]) => [
          id,
          {
            pixelX: point.x * imageSize.width,
            pixelY: point.y * imageSize.height,
            normalizedX: point.x,
            normalizedY: point.y,
          }
        ])
      ),
      connections,
    };
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'soccer-field-keypoints.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  // 뷰 리셋
  const resetView = () => {
    const scale = Math.min(
      (containerSize.width - 100) / imageSize.width,
      (containerSize.height - 100) / imageSize.height,
      1
    );
    setViewport({
      offsetX: (containerSize.width - imageSize.width * scale) / 2,
      offsetY: (containerSize.height - imageSize.height * scale) / 2,
      scale,
    });
  };

  // 키포인트 리셋
  const resetKeypoints = () => {
    setKeypoints(createInitialKeypoints());
  };

  // 이미지 영역 계산
  const imgScreenX = viewport.offsetX;
  const imgScreenY = viewport.offsetY;
  const imgScreenWidth = imageSize.width * viewport.scale;
  const imgScreenHeight = imageSize.height * viewport.scale;

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #0f0f1a 0%, #1a1a2e 50%, #16213e 100%)',
      padding: '20px',
      fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
    }}>
      {/* 헤더 */}
      <div style={{
        maxWidth: '1100px',
        margin: '0 auto 16px',
      }}>
        <h1 style={{
          color: '#00ff88',
          fontSize: '24px',
          fontWeight: '700',
          margin: '0 0 6px',
          textShadow: '0 0 20px rgba(0, 255, 136, 0.3)',
          letterSpacing: '2px',
        }}>
          ⚽ FIELD CALIBRATOR
        </h1>
        <p style={{
          color: '#888',
          fontSize: '12px',
          margin: 0,
        }}>
          드래그: 개별 이동 • <span style={{ color: '#ffcc00' }}>Shift+드래그</span>: 체인 이동 • 
          <span style={{ color: '#4a9eff' }}> 휠</span>: 줌 • <span style={{ color: '#4a9eff' }}>빈 공간 드래그</span>: 팬
        </p>
      </div>

      {/* 컨트롤 패널 */}
      <div style={{
        maxWidth: '1100px',
        margin: '0 auto 12px',
        display: 'flex',
        gap: '10px',
        flexWrap: 'wrap',
        alignItems: 'center',
      }}>
        <label style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 16px',
          background: 'linear-gradient(135deg, #00ff88 0%, #00cc6a 100%)',
          borderRadius: '6px',
          cursor: 'pointer',
          fontSize: '12px',
          fontWeight: '600',
          color: '#000',
          boxShadow: '0 4px 15px rgba(0, 255, 136, 0.3)',
        }}>
          📁 이미지 업로드
          <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
        </label>
        
        <button onClick={exportJSON} style={{
          padding: '8px 16px',
          background: 'linear-gradient(135deg, #4a9eff 0%, #0066cc 100%)',
          border: 'none',
          borderRadius: '6px',
          cursor: 'pointer',
          fontSize: '12px',
          fontWeight: '600',
          color: '#fff',
          boxShadow: '0 4px 15px rgba(74, 158, 255, 0.3)',
        }}>
          💾 JSON 내보내기
        </button>
        
        <button onClick={resetView} style={{
          padding: '8px 16px',
          background: 'linear-gradient(135deg, #9966ff 0%, #6633cc 100%)',
          border: 'none',
          borderRadius: '6px',
          cursor: 'pointer',
          fontSize: '12px',
          fontWeight: '600',
          color: '#fff',
          boxShadow: '0 4px 15px rgba(153, 102, 255, 0.3)',
        }}>
          🔍 뷰 리셋
        </button>
        
        <button onClick={resetKeypoints} style={{
          padding: '8px 16px',
          background: 'linear-gradient(135deg, #ff6b6b 0%, #cc0000 100%)',
          border: 'none',
          borderRadius: '6px',
          cursor: 'pointer',
          fontSize: '12px',
          fontWeight: '600',
          color: '#fff',
          boxShadow: '0 4px 15px rgba(255, 107, 107, 0.3)',
        }}>
          🔄 포인트 리셋
        </button>

        <div style={{ flex: 1 }} />

        {shiftPressed && (
          <div style={{
            padding: '8px 12px',
            background: 'rgba(255, 204, 0, 0.2)',
            border: '1px solid #ffcc00',
            borderRadius: '6px',
            fontSize: '11px',
            color: '#ffcc00',
          }}>
            🔗 체인 이동 모드
          </div>
        )}
        
        <div style={{
          padding: '8px 12px',
          background: 'rgba(255,255,255,0.05)',
          borderRadius: '6px',
          fontSize: '11px',
          color: '#888',
        }}>
          줌: {(viewport.scale * 100).toFixed(0)}%
        </div>
      </div>

      {/* 메인 캔버스 */}
      <div
        ref={containerRef}
        onWheel={handleWheel}
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        style={{
          maxWidth: '1100px',
          height: '600px',
          margin: '0 auto',
          background: '#0a0a14',
          borderRadius: '12px',
          overflow: 'hidden',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.1)',
          cursor: panning ? 'grabbing' : (dragging ? 'grabbing' : 'grab'),
          position: 'relative',
        }}
      >
        <svg
          width="100%"
          height="100%"
          style={{ position: 'absolute', inset: 0 }}
        >
          <defs>
            <CheckerboardPattern />
          </defs>
          
          {/* 체커보드 배경 (전체) */}
          <rect width="100%" height="100%" fill="url(#checkerboard)" />
          
          {/* 이미지 영역 */}
          {image && (
            <image
              href={image}
              x={imgScreenX}
              y={imgScreenY}
              width={imgScreenWidth}
              height={imgScreenHeight}
              preserveAspectRatio="none"
            />
          )}
          
          {/* 이미지 없을 때 플레이스홀더 */}
          {!image && (
            <g>
              <rect
                x={imgScreenX}
                y={imgScreenY}
                width={imgScreenWidth}
                height={imgScreenHeight}
                fill="#1a1a2e"
                stroke="#333"
                strokeWidth="2"
                strokeDasharray="8 4"
              />
              <text
                x={imgScreenX + imgScreenWidth / 2}
                y={imgScreenY + imgScreenHeight / 2}
                fill="#555"
                fontSize="16"
                textAnchor="middle"
                dominantBaseline="middle"
              >
                🖼️ 이미지를 업로드하세요
              </text>
            </g>
          )}
          
          {/* 이미지 경계선 표시 */}
          {image && (
            <rect
              x={imgScreenX}
              y={imgScreenY}
              width={imgScreenWidth}
              height={imgScreenHeight}
              fill="none"
              stroke="rgba(255,255,255,0.3)"
              strokeWidth="1"
              strokeDasharray="4 2"
            />
          )}
          
          {/* 연결선 */}
          {connections.map(([from, to], idx) => {
            const p1 = keypoints[from];
            const p2 = keypoints[to];
            if (!p1 || !p2) return null;
            const screen1 = normalizedToScreen(p1.x, p1.y);
            const screen2 = normalizedToScreen(p2.x, p2.y);
            return (
              <line
                key={idx}
                x1={screen1.x}
                y1={screen1.y}
                x2={screen2.x}
                y2={screen2.y}
                stroke="#00ff88"
                strokeWidth="2"
                strokeOpacity="0.7"
              />
            );
          })}
          
          {/* 키포인트들 */}
          {Object.values(keypoints).map((point) => {
            const screen = normalizedToScreen(point.x, point.y);
            const isActive = dragging?.id === point.id;
            const isOutside = point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1;
            
            return (
              <g
                key={point.id}
                onMouseDown={(e) => handlePointMouseDown(e, point.id)}
                style={{ cursor: 'grab' }}
              >
                {/* 그림자 */}
                <circle
                  cx={screen.x}
                  cy={screen.y + 1}
                  r={7}
                  fill="rgba(0,0,0,0.3)"
                />
                {/* 외곽 글로우 */}
                <circle
                  cx={screen.x}
                  cy={screen.y}
                  r={9}
                  fill="none"
                  stroke={isActive ? '#ffcc00' : (isOutside ? '#ff6b6b' : '#00ff88')}
                  strokeWidth="1.5"
                  strokeOpacity="0.5"
                />
                {/* 메인 원 */}
                <circle
                  cx={screen.x}
                  cy={screen.y}
                  r={6}
                  fill={isActive ? '#ffcc00' : (isOutside ? '#ff6b6b' : '#00ff88')}
                  stroke="#fff"
                  strokeWidth="1.5"
                />
                {/* 라벨 */}
                <text
                  x={screen.x}
                  y={screen.y}
                  fill="#000"
                  fontSize="5"
                  fontWeight="bold"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  style={{ pointerEvents: 'none' }}
                >
                  {point.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* 상태 표시 */}
      <div style={{
        maxWidth: '1100px',
        margin: '12px auto 0',
        padding: '12px 16px',
        background: 'rgba(0,0,0,0.3)',
        borderRadius: '8px',
        fontSize: '11px',
        color: '#666',
        display: 'flex',
        gap: '24px',
        flexWrap: 'wrap',
      }}>
        <div>
          📐 이미지: <span style={{ color: '#00ff88' }}>{imageSize.width} × {imageSize.height}</span>
        </div>
        <div>
          📍 키포인트: <span style={{ color: '#00ff88' }}>{Object.keys(keypoints).length}개</span>
        </div>
        <div>
          🔗 연결선: <span style={{ color: '#00ff88' }}>{connections.length}개</span>
        </div>
        <div>
          🎯 모드: <span style={{ color: shiftPressed ? '#ffcc00' : '#00ff88' }}>
            {shiftPressed ? '체인 이동' : '개별 이동'}
          </span>
        </div>
        <div>
          📍 바깥 포인트: <span style={{ color: '#ff6b6b' }}>
            {Object.values(keypoints).filter(p => p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1).length}개
          </span>
        </div>
      </div>
    </div>
  );
}
