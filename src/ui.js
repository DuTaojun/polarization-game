import { currentLevel, intensity, setFirstAngle, setSecondAngle } from './game.js';

const W = 720;
const H = 300;
const BEAM_Y = 150;
const FIRST_X = 250;
const SECOND_X = 460;
const DETECTOR_X = 650;
const RADIUS = 44;

function drawBeam(ctx, x1, x2, value) {
  const width = 2 + value * 14;
  ctx.save();
  ctx.strokeStyle = `rgba(218, 138, 30, ${0.25 + value * 0.75})`;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, BEAM_Y);
  ctx.lineTo(x2, BEAM_Y);
  ctx.stroke();
  ctx.restore();
}

function drawPolarizer(ctx, cx, angle, locked) {
  const rad = (angle * Math.PI) / 180;
  const hx = cx + Math.cos(rad) * (RADIUS + 16);
  const hy = BEAM_Y - Math.sin(rad) * (RADIUS + 16);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, BEAM_Y, RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = locked ? '#f1efe8' : '#e6f1fb';
  ctx.fill();
  ctx.strokeStyle = locked ? '#888780' : '#185fa5';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(rad) * RADIUS, BEAM_Y + Math.sin(rad) * RADIUS);
  ctx.lineTo(cx + Math.cos(rad) * RADIUS, BEAM_Y - Math.sin(rad) * RADIUS);
  ctx.strokeStyle = locked ? '#5f5e5a' : '#0c447c';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(hx, hy, 8, 0, Math.PI * 2);
  ctx.fillStyle = locked ? '#b4b2a9' : '#378add';
  ctx.fill();

  ctx.fillStyle = locked ? '#5f5e5a' : '#0c447c';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(locked ? '固定' : `${Math.round(angle)}°`, cx, BEAM_Y + RADIUS + 24);
  ctx.restore();
}

function drawDetector(ctx, value) {
  ctx.save();
  ctx.fillStyle = '#f1efe8';
  ctx.fillRect(DETECTOR_X - 14, BEAM_Y - 32, 28, 64);
  ctx.fillStyle = `rgba(24, 95, 165, ${0.15 + value * 0.85})`;
  ctx.fillRect(DETECTOR_X - 14, BEAM_Y - 32, 28, 64 * value);
  ctx.strokeStyle = '#5f5e5a';
  ctx.lineWidth = 1;
  ctx.strokeRect(DETECTOR_X - 14, BEAM_Y - 32, 28, 64);
  ctx.fillStyle = '#5f5e5a';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('探测器', DETECTOR_X, BEAM_Y + 52);
  ctx.restore();
}

export function draw(canvas, state) {
  const ctx = canvas.getContext('2d');
  const level = currentLevel(state);
  ctx.clearRect(0, 0, W, H);

  drawBeam(ctx, 30, FIRST_X, 1);
  drawBeam(ctx, FIRST_X, SECOND_X, 0.5);
  drawBeam(ctx, SECOND_X, DETECTOR_X, intensity(state));

  drawPolarizer(ctx, FIRST_X, state.firstAngle, !level.rotateFirst);
  drawPolarizer(ctx, SECOND_X, state.secondAngle, false);
  drawDetector(ctx, intensity(state));
}

function pointerAngle(event, canvas, cx) {
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * W;
  const y = ((event.clientY - rect.top) / rect.height) * H;
  return (Math.atan2(-(y - BEAM_Y), x - cx) * 180) / Math.PI;
}

export function bindPointer(canvas, state) {
  let dragging = null;

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * W;
    const y = ((event.clientY - rect.top) / rect.height) * H;
    const level = currentLevel(state);

    if (Math.hypot(x - SECOND_X, y - BEAM_Y) < 80) {
      dragging = 'second';
    } else if (level.rotateFirst && Math.hypot(x - FIRST_X, y - BEAM_Y) < 80) {
      dragging = 'first';
    } else {
      return;
    }

    canvas.classList.add('dragging');
    canvas.setPointerCapture(event.pointerId);
    const angle = pointerAngle(event, canvas, dragging === 'second' ? SECOND_X : FIRST_X);
    if (dragging === 'second') setSecondAngle(state, angle);
    else setFirstAngle(state, angle);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const angle = pointerAngle(event, canvas, dragging === 'second' ? SECOND_X : FIRST_X);
    if (dragging === 'second') setSecondAngle(state, angle);
    else setFirstAngle(state, angle);
  });

  const stop = () => {
    dragging = null;
    canvas.classList.remove('dragging');
  };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
}
