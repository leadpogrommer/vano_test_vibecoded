'use strict';

const el = id => document.getElementById(id);
const svgNS = 'http://www.w3.org/2000/svg';
function svg(tag, attributes = {}) {
  const node = document.createElementNS(svgNS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

let questions = [];
let index = 0;
let imageSize = null;
let selected = null;
let renderId = 0;

function toggleLabel(labelIndex) {
  selected = selected === labelIndex ? null : labelIndex;
  for (const button of el('labels').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', Number(button.value) === selected);
  }
  drawFigure();
}

// Keep the numbered origins outside the photograph and space neighboring labels apart.
function positionBadges(items, height) {
  items.sort((a, b) => a.centerY - b.centerY);
  const gap = Math.min(30, (height - 36) / Math.max(1, items.length - 1));
  let previous = 18 - gap;
  for (const item of items) {
    item.badgeY = Math.max(previous + gap, item.centerY);
    previous = item.badgeY;
  }
  let ceiling = height - 18;
  for (const item of items.slice().reverse()) {
    item.badgeY = Math.min(ceiling, item.badgeY);
    ceiling = item.badgeY - gap;
  }
}

function addArrow(group, x, y, tx, ty) {
  const angle = Math.atan2(ty - y, tx - x);
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const baseX = tx - 8 * dx, baseY = ty - 8 * dy;
  const path = 'M ' + x + ' ' + y + ' L ' + baseX + ' ' + baseY;
  group.append(svg('path', { d: path, class: 'arrow-shadow' }), svg('path', { d: path, class: 'arrow-line' }));
  const points = [[tx, ty], [baseX - 3.4 * dy, baseY + 3.4 * dx], [baseX + 3.4 * dy, baseY - 3.4 * dx]];
  group.append(svg('polygon', { points: points.map(p => p.join(',')).join(' '), class: 'arrow-tip' }));
}

function drawFigure() {
  if (!imageSize) return;
  const question = questions[index];
  const { width, height } = el('figure').getBoundingClientRect();
  if (!width || !height) return;
  const scale = Math.min((width - 82) / imageSize.width, (height - 24) / imageSize.height);
  const w = imageSize.width * scale, h = imageSize.height * scale;
  const left = (width - w) / 2, top = (height - h) / 2;
  el('figure').setAttribute('viewBox', [0, 0, width, height].join(' '));
  const drawing = document.createDocumentFragment();
  drawing.append(svg('image', { href: question.imageUrl, x: left, y: top, width: w, height: h }));
  const sides = [[], []];
  question.labels.forEach(({ points }, labelIndex) => {
    if (!points.length) return;
    const centerX = points.reduce((sum, p) => sum + p[0], 0) / points.length;
    const centerY = top + scale * points.reduce((sum, p) => sum + p[1], 0) / points.length;
    const side = centerX < imageSize.width / 2 ? 0 : 1;
    sides[side].push({ labelIndex, points, centerY, badgeX: side ? left + w + 19 : left - 19 });
  });
  sides.forEach(items => positionBadges(items, height));
  const items = sides.flat().sort((a, b) => Number(a.labelIndex === selected) - Number(b.labelIndex === selected));
  for (const item of items) {
    const muted = selected !== null && selected !== item.labelIndex;
    const group = svg('g', { class: muted ? 'annotation is-muted' : 'annotation' });
    for (const [x, y] of item.points) addArrow(group, item.badgeX, item.badgeY, left + x * scale, top + y * scale);
    const number = svg('text', { x: item.badgeX, y: item.badgeY, class: 'callout-text' });
    number.textContent = item.labelIndex + 1;
    group.append(svg('circle', { cx: item.badgeX, cy: item.badgeY, r: 10, class: 'callout' }), number);
    drawing.append(group);
  }
  el('drawing').replaceChildren(drawing);
}

async function showQuestion(nextIndex) {
  if (nextIndex < 0 || nextIndex >= questions.length) return;
  index = nextIndex;
  const request = ++renderId;
  const question = questions[index];
  selected = null;
  imageSize = null;
  el('drawing').replaceChildren();
  el('questions').value = index;
  el('slide-number').textContent = 'Slide ' + question.slide_num;
  el('caption').textContent = question.slide_title;
  el('figure-title').textContent = question.slide_title;
  el('label-count').textContent = question.labels.length;
  el('position').textContent = 'Question ' + (index + 1) + ' of ' + questions.length;
  el('prev').disabled = index === 0;
  el('next').disabled = index === questions.length - 1;
  el('labels').replaceChildren(...question.labels.map(({ label }, i) => {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.className = 'label';
    button.value = i;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => toggleLabel(i));
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = i + 1;
    button.append(badge, document.createTextNode(label));
    li.append(button);
    return li;
  }));
  const status = el('image-status');
  status.textContent = 'Loading image…';
  status.hidden = false;
  const photo = new Image();
  photo.src = question.imageUrl;
  try {
    await photo.decode();
    if (request !== renderId) return;
    imageSize = { width: photo.naturalWidth, height: photo.naturalHeight };
    status.hidden = true;
    drawFigure();
  } catch {
    if (request === renderId) status.textContent = 'Unable to load ' + question.image_path;
  }
}

async function init() {
  try {
    questions = await window.atlas.readQuestions();
    if (!questions.length) {
      el('status').textContent = 'No questions in slides.json.';
      return;
    }
    const picker = el('questions');
    questions.forEach((question, i) => picker.add(new Option((i + 1) + '. ' + question.slide_title, i)));
    picker.disabled = false;
    picker.addEventListener('change', () => showQuestion(Number(picker.value)));
    el('prev').addEventListener('click', () => showQuestion(index - 1));
    el('next').addEventListener('click', () => showQuestion(index + 1));
    document.addEventListener('keydown', event => {
      if (event.target === picker || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        showQuestion(index + (event.key === 'ArrowRight' ? 1 : -1));
      }
    });
    el('status').hidden = true;
    el('viewer').hidden = false;
    new ResizeObserver(drawFigure).observe(el('stage'));
    await showQuestion(0);
  } catch (error) {
    el('status').hidden = false;
    el('status').textContent = 'Unable to open the question data. ' + error.message;
  }
}
init();
