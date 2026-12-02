import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Point, Question } from './questions';

interface Size {
  width: number;
  height: number;
}

interface Badge {
  labelIndex: number;
  points: Point[];
  badgeX: number;
  badgeY: number;
}

// Keep the numbered origins outside the photograph and space neighboring labels apart.
function positionBadges(items: Badge[], height: number) {
  items.sort((a, b) => a.badgeY - b.badgeY);
  const gap = Math.min(30, (height - 36) / Math.max(1, items.length - 1));
  let previous = 18 - gap;
  for (const item of items) {
    item.badgeY = Math.max(previous + gap, item.badgeY);
    previous = item.badgeY;
  }
  let ceiling = height - 18;
  for (const item of items.slice().reverse()) {
    item.badgeY = Math.min(ceiling, item.badgeY);
    ceiling = item.badgeY - gap;
  }
}

function Arrow({ x, y, targetX, targetY }: { x: number; y: number; targetX: number; targetY: number }) {
  const angle = Math.atan2(targetY - y, targetX - x);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const baseX = targetX - 8 * dx;
  const baseY = targetY - 8 * dy;
  const path = `M ${x} ${y} L ${baseX} ${baseY}`;
  const points = [[targetX, targetY], [baseX - 3.4 * dy, baseY + 3.4 * dx], [baseX + 3.4 * dy, baseY - 3.4 * dx]];
  return <>
    <path d={path} className="arrow-shadow" />
    <path d={path} className="arrow-line" />
    <polygon points={points.map(point => point.join(',')).join(' ')} className="arrow-tip" />
  </>;
}

function Drawing({ question, stage, photo, selected, testing }: FigureProps & { stage: Size; photo: Size }) {
  const scale = Math.min((stage.width - 82) / photo.width, (stage.height - 24) / photo.height);
  const width = photo.width * scale;
  const height = photo.height * scale;
  const left = (stage.width - width) / 2;
  const top = (stage.height - height) / 2;
  const sides: [Badge[], Badge[]] = [[], []];
  question.labels.forEach(({ points }, labelIndex) => {
    if (!points.length) return;
    const centerX = points.reduce((sum, point) => sum + point[0], 0) / points.length;
    const centerY = points.reduce((sum, point) => sum + point[1], 0) / points.length;
    const side = centerX < photo.width / 2 ? 0 : 1;
    sides[side].push({ labelIndex, points, badgeY: top + scale * centerY, badgeX: side ? left + width + 19 : left - 19 });
  });
  sides.forEach(items => positionBadges(items, stage.height));
  const badges = sides.flat().sort((a, b) => Number(a.labelIndex === selected) - Number(b.labelIndex === selected));

  return <g id="drawing">
    <image href={question.imageUrl} x={left} y={top} width={width} height={height} />
    {badges.map(({ labelIndex, badgeX, badgeY, points }) => (
      <g key={labelIndex} className={selected !== null && selected !== labelIndex ? 'annotation is-muted' : 'annotation'}>
        {points.map(([x, y], i) => <Arrow key={i} x={badgeX} y={badgeY} targetX={left + x * scale} targetY={top + y * scale} />)}
        {!testing && <>
          <circle cx={badgeX} cy={badgeY} r={10} className="callout" />
          <text x={badgeX} y={badgeY} className="callout-text">{labelIndex + 1}</text>
        </>}
      </g>
    ))}
  </g>;
}

interface FigureProps {
  question: Question;
  selected: number | null;
  testing: boolean;
}

type Photo = { status: 'loading' | 'failed' } | { status: 'ready'; size: Size };

export function Figure({ question, selected, testing }: FigureProps) {
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [photo, setPhoto] = useState<Photo>({ status: 'loading' });

  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      setSize({ width, height });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    const image = new Image();
    image.src = question.imageUrl;
    image.decode().then(() => {
      if (active) setPhoto({ status: 'ready', size: { width: image.naturalWidth, height: image.naturalHeight } });
    }, () => {
      if (active) setPhoto({ status: 'failed' });
    });
    return () => { active = false; };
  }, [question.imageUrl]);

  return <div id="stage" ref={stage}>
    <svg id="figure" role="img" aria-labelledby="figure-title" viewBox={size ? `0 0 ${size.width} ${size.height}` : undefined}>
      <title id="figure-title">{testing ? 'Specimen with arrows pointing to one structure' : question.slide_title}</title>
      {size && size.width > 82 && size.height > 24 && photo.status === 'ready' &&
        <Drawing stage={size} photo={photo.size} question={question} selected={selected} testing={testing} />}
    </svg>
    {photo.status !== 'ready' && <p id="image-status" role="status">
      {photo.status === 'loading' ? 'Loading image…' : `Unable to load ${question.image_path}`}
    </p>}
  </div>;
}
