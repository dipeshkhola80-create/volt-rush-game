// Tachometer driven directly by the Transmission/engine simulation (no decorative animation).
export class Tach {
  constructor(canvas, spec) {
    this.g = canvas.getContext('2d'); this.s = spec; this.max = 8000;
    const d = Math.min(devicePixelRatio || 1, 2);
    canvas.width = canvas.height = 260 * d; canvas.style.width = canvas.style.height = '260px'; this.g.scale(d, d);
  }
  ang(r) { return Math.PI * 0.75 + (r / this.max) * Math.PI * 1.5; }
  arc(a, b, col, w, R = 112) { const g = this.g; g.beginPath(); g.arc(130, 130, R, a, b); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
  draw(tx) {
    const g = this.g, s = this.s, c = 130, hot = tx.rpm > s.redline - 500;
    g.clearRect(0, 0, 260, 260);
    g.fillStyle = 'rgba(6,10,22,.72)'; g.beginPath(); g.arc(c, c, 126, 0, 7); g.fill();
    this.arc(this.ang(0), this.ang(this.max), '#27304a', 10);
    this.arc(this.ang(0), this.ang(tx.rpm), hot ? '#ff4b3a' : '#00e5ff', 10);
    this.arc(this.ang(s.redline), this.ang(this.max), '#ff2a3d', 4, 124);
    g.fillStyle = '#cfd8ff'; g.font = '600 13px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i <= 8; i++) { const a = this.ang(i * 1000); g.fillText(i, c + Math.cos(a) * 88, c + Math.sin(a) * 88); }
    const a = this.ang(tx.rpm);
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(c + Math.cos(a) * 30, c + Math.sin(a) * 30); g.lineTo(c + Math.cos(a) * 100, c + Math.sin(a) * 100); g.stroke();
    g.fillStyle = tx.reject > 0 ? '#ff4b3a' : tx.shiftT > 0 ? '#ffd23a' : '#fff'; g.font = '800 64px system-ui'; g.fillText(tx.label, c, c + 6);
    g.font = '700 13px system-ui'; g.fillStyle = tx.mode === 'manual' ? '#7a9bff' : '#6df0a8'; g.fillText(tx.mode === 'manual' ? 'MANUAL' : 'AUTO', c, c + 44);
    g.fillStyle = tx.limiter ? '#ff2a3d' : '#9aa6c8'; g.fillText(tx.limiter ? 'LIMITER' : Math.round(tx.rpm / 10) * 10 + ' RPM', c, c + 62);
  }
}
