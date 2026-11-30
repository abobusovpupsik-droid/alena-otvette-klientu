/**
 * Боссфайт.
 *
 * Сердечко (ДУША = самообладание Алёны) живёт в квадратном боксе СПРАВА
 * от списка реплик — как и требовалось. Ход игрока: выбрать ACT/АГРЕССИЮ/
 * ПОЩАДУ. Ход босса: атака-паттерн, которую надо переждать, уводя душу.
 *
 * Режимы души (SOUL modes) меняют физику: green — щит, blue — гравитация,
 * purple — строки-платформы (см. REFERENCES.md §6).
 */
import { el, clear, esc } from '../ui/dom';
import { sfx } from '../engine/audio';
import { store } from '../engine/state';
import { career } from '../sim/career';
import { bus, EV } from '../engine/bus';
import { PATTERNS, type Bullet, type AttackPattern } from './patterns';
import { BOSSES, type BossAct, type BossDef } from './defs';

const VOICE_COLOR: Record<string, string> = {
  protocol: '#19e3ff',
  empathy: '#3ddc97',
  meme: '#c9ff2e',
  aggro: '#ff2d78',
  ignore: '#8a7fa0',
  escalate: '#9d5cff',
  secret: '#ffb02e',
};

export type BossResult = 'spare' | 'kill' | 'lose';

type Mode = 'normal' | 'green' | 'blue' | 'purple';

export class BossFight {
  private def: BossDef;
  private hp: number;
  private composure: number;
  private maxComposure: number;
  private phase = 0;
  private broken = new Set<string>();
  private usedOnce = new Set<string>();
  private log: string[] = [];

  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private logEl!: HTMLElement;
  private actsEl!: HTMLElement;
  private hpBar!: HTMLElement;
  private enemyBar!: HTMLElement;
  private nameEl!: HTMLElement;
  private hintEl!: HTMLElement;
  private modeEl!: HTMLElement;

  private W = 148;
  private H = 148;
  private soul = { x: 74, y: 74, vx: 0, vy: 0 };
  private bullets: Bullet[] = [];
  private keys = new Set<string>();
  private raf: number | null = null;
  private attacking = false;
  private attackT = 0;
  private pattern: AttackPattern | null = null;
  private mode: Mode = 'normal';
  private shieldAngle = 0;
  private grounded = false;
  private iframes = 0;
  private rngState = store.s.seed ^ 0x5bd1e995;
  private resolveFn: ((r: BossResult) => void) | null = null;
  private keyHandler: (e: KeyboardEvent) => void;
  private keyUpHandler: (e: KeyboardEvent) => void;
  private finished = false;

  constructor(bossId: string) {
    this.def = BOSSES[bossId];
    this.hp = this.def.hp;
    this.maxComposure = this.def.composure + (store.s.difficulty === 'cozy' ? 8 : store.s.difficulty === 'hardcore' ? -4 : 0);
    this.composure = this.maxComposure;

    this.root = el('div', 'fight');
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.W * 2;
    this.canvas.height = this.H * 2;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.scale(2, 2);

    this.keyHandler = (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd'].includes(k)) {
        e.preventDefault();
        this.keys.add(k);
      }
    };
    this.keyUpHandler = (e) => this.keys.delete(e.key.toLowerCase());

    this.build();
  }

  get element(): HTMLElement {
    return this.root;
  }

  private rnd(): number {
    this.rngState = (this.rngState + 0x6d2b79f5) >>> 0;
    let t = this.rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // ───────────────────────────────── разметка

  private build(): void {
    const left = el('div', 'fight-left');
    this.logEl = el('div', 'fight-log');
    this.actsEl = el('div', 'fight-acts');
    left.append(this.logEl, this.actsEl);

    const right = el('div', 'fight-right');
    this.nameEl = el('div', 'fight-name', this.def.title);
    this.enemyBar = el('div', 'fight-ehp');
    this.enemyBar.innerHTML = '<i style="width:100%"></i>';
    this.modeEl = el('div', 'fight-mode fm-normal', 'NORMAL');

    const box = el('div', 'fight-box');
    box.appendChild(this.canvas);

    this.hpBar = el('div', 'fight-hp');
    this.hpBar.innerHTML = `<span>СО</span><span class="tr"><i style="width:100%"></i></span><span class="v">${this.composure}/${this.maxComposure}</span>`;

    this.hintEl = el('div', 'fight-hint', '');

    const dpad = el('div', 'fight-pad');
    const mk = (label: string, key: string, cls = '') => {
      const b = el('button', cls, label);
      const down = (e: Event) => {
        e.preventDefault();
        this.keys.add(key);
      };
      const up = () => this.keys.delete(key);
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointerleave', up);
      b.addEventListener('pointercancel', up);
      return b;
    };
    dpad.append(
      el('div', 'sp'),
      mk('▲', 'arrowup'),
      el('div', 'sp'),
      mk('◀', 'arrowleft'),
      mk('▼', 'arrowdown'),
      mk('▶', 'arrowright'),
    );

    right.append(this.nameEl, this.enemyBar, this.modeEl, box, this.hpBar, dpad);
    this.root.append(left, right);
    left.append(this.hintEl);
  }

  // ───────────────────────────────── запуск

  start(): Promise<BossResult> {
    document.body.classList.add('fighting');
    window.addEventListener('keydown', this.keyHandler, { passive: false });
    window.addEventListener('keyup', this.keyUpHandler);
    bus.emit(EV.bossStart, this.def.id);
    sfx.bossTurn();

    this.pushLog(this.def.intro);
    this.pushLog(this.def.phases[0].intro);
    this.renderActs();
    this.loop();

    return new Promise<BossResult>((res) => {
      this.resolveFn = res;
    });
  }

  private destroy(): void {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.keyHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    document.body.classList.remove('fighting');
    bus.emit(EV.bossEnd, this.def.id);
  }

  private finish(r: BossResult): void {
    if (this.finished) return;
    this.finished = true;
    this.destroy();
    career.noteBoss(this.def.id);
    const out = r === 'spare' ? this.def.onSpare : r === 'kill' ? this.def.onKill : this.def.onLose;
    store.apply(out.effects, `Боссфайт: ${this.def.title}`, out.text.filter(Boolean).join(' '));
    this.resolveFn?.(r);
  }

  // ───────────────────────────────── лог и кнопки

  private pushLog(lines: string[]): void {
    for (const l of lines) this.log.push(l);
    while (this.log.length > 14) this.log.shift();
    this.logEl.innerHTML = this.log.map((l) => esc(l)).join('<br>');
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }

  private actAvailable(a: BossAct): boolean {
    if (a.phase !== undefined && this.phase + 1 < a.phase) return false;
    if (a.once && this.usedOnce.has(a.id)) return false;
    if (a.cond?.flags && !a.cond.flags.every((f) => store.has(f))) return false;
    if (a.cond?.notFlags && a.cond.notFlags.some((f) => store.has(f))) return false;
    return true;
  }

  private renderActs(): void {
    clear(this.actsEl);
    const sparable = this.hp <= this.def.spareAt;
    this.nameEl.className = `fight-name${sparable ? ' spare' : ''}`;
    this.hintEl.textContent = sparable
      ? '> имя подсвечено: пощада доступна'
      : this.pattern?.tell ?? '> анализ диалога: противник проговаривается в репликах';

    for (const a of this.def.acts) {
      if (!this.actAvailable(a)) continue;
      const b = el('button', 'fact', a.label);
      b.style.setProperty('--fc', VOICE_COLOR[a.voice] ?? '#ffffff');
      if (this.broken.has(a.id)) {
        b.classList.add('broken');
        b.disabled = true;
      }
      b.onclick = () => this.playerAct(a);
      this.actsEl.appendChild(b);
    }

    const spare = el('button', 'fact', 'Пощадить');
    spare.style.setProperty('--fc', '#ffb02e');
    if (this.broken.has('spare')) {
      spare.classList.add('broken');
      spare.disabled = true;
    }
    spare.onclick = () => this.playerSpare();
    this.actsEl.appendChild(spare);
  }

  private lockActs(): void {
    Array.from(this.actsEl.children).forEach((n) => ((n as HTMLButtonElement).disabled = true));
  }

  // ───────────────────────────────── ход игрока

  private playerAct(a: BossAct): void {
    if (this.attacking || this.finished) return;
    this.lockActs();
    sfx.tap();
    this.pushLog(['', `> ${a.say}`, `  ${this.def.client === 'wolves' ? '' : '— '}${a.reply}`]);
    if (a.once) this.usedOnce.add(a.id);
    if (a.effects) store.apply(a.effects, `Ход в бою: ${a.label}`, a.reply);
    if (a.heal) this.healComposure(a.heal);

    this.hp = Math.max(0, this.hp - a.dmg);
    this.updateEnemyBar();

    if (this.hp <= 0) {
      // «добила» — для Ласточки/Регламента/Волков это отдельный исход
      setTimeout(() => this.finish('kill'), 500);
      return;
    }
    this.checkPhase();
    setTimeout(() => this.beginAttack(), 650);
  }

  private playerSpare(): void {
    if (this.attacking || this.finished) return;
    if (this.hp > this.def.spareAt) {
      sfx.bad();
      this.pushLog(['', this.def.spareEarly]);
      this.lockActs();
      setTimeout(() => this.beginAttack(), 600);
      return;
    }
    sfx.spare();
    this.lockActs();
    setTimeout(() => this.finish('spare'), 700);
  }

  private checkPhase(): void {
    for (let i = this.def.phases.length - 1; i > this.phase; i--) {
      if (this.hp <= this.def.phases[i].atHp) {
        this.phase = i;
        const ph = this.def.phases[i];
        this.pushLog(['', ...ph.intro]);
        if (ph.breaks) {
          this.broken.add(ph.breaks);
          sfx.shatter();
          bus.emit(EV.glitch, { level: 'light' });
        }
        break;
      }
    }
  }

  private updateEnemyBar(): void {
    const p = Math.max(0, this.hp / this.def.hp);
    (this.enemyBar.firstElementChild as HTMLElement).style.width = `${p * 100}%`;
  }

  private updateHpBar(): void {
    const p = Math.max(0, this.composure / this.maxComposure);
    const track = this.hpBar.querySelector('.tr > i') as HTMLElement;
    track.style.width = `${p * 100}%`;
    track.style.background = p > 0.5 ? '#ffd93d' : p > 0.25 ? '#ff9f2a' : '#ff4a4a';
    (this.hpBar.querySelector('.v') as HTMLElement).textContent = `${Math.max(0, Math.ceil(this.composure))}/${this.maxComposure}`;
  }

  private healComposure(n: number): void {
    this.composure = Math.min(this.maxComposure, this.composure + n);
    this.updateHpBar();
    sfx.heal();
  }

  // ───────────────────────────────── ход босса

  private beginAttack(): void {
    if (this.finished) return;
    const ph = this.def.phases[this.phase];
    const id = ph.patterns[Math.floor(this.rnd() * ph.patterns.length)];
    this.pattern = PATTERNS[id];
    this.mode = (this.pattern.mode ?? 'normal') as Mode;
    this.modeEl.className = `fight-mode fm-${this.mode}`;
    this.modeEl.textContent = this.mode.toUpperCase();
    this.hintEl.textContent = this.pattern.tell;
    this.bullets = [];
    this.attackT = 0;
    this.attacking = true;
    this.soul.x = this.W / 2;
    this.soul.y = this.mode === 'blue' || this.mode === 'purple' ? this.H - 16 : this.H / 2;
    this.soul.vx = 0;
    this.soul.vy = 0;
    this.shieldAngle = 0;
    sfx.bossTurn();
  }

  private endAttack(): void {
    this.attacking = false;
    this.pattern = null;
    this.bullets = [];
    this.mode = 'normal';
    this.modeEl.className = 'fight-mode fm-normal';
    this.modeEl.textContent = 'ХОД ИГРОКА';
    this.renderActs();
  }

  // ───────────────────────────────── цикл

  private last = 0;

  private loop = (): void => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;

    if (this.attacking && this.pattern) {
      this.step(dt);
      this.attackT += dt;
      if (this.attackT >= this.pattern.duration) this.endAttack();
    }
    this.draw();
    if (!this.finished) this.raf = requestAnimationFrame(this.loop);
  };

  private step(dt: number): void {
    const speed = 92;
    const k = this.keys;
    const lf = k.has('arrowleft') || k.has('a');
    const rt = k.has('arrowright') || k.has('d');
    const up = k.has('arrowup') || k.has('w');
    const dn = k.has('arrowdown') || k.has('s');

    if (this.mode === 'green') {
      // щит: душа в центре, поворачивается
      this.soul.x = this.W / 2;
      this.soul.y = this.H / 2;
      if (lf) this.shieldAngle -= 4.2 * dt;
      if (rt) this.shieldAngle += 4.2 * dt;
      if (up) this.shieldAngle = -Math.PI / 2;
      if (dn) this.shieldAngle = Math.PI / 2;
    } else if (this.mode === 'blue' || this.mode === 'purple') {
      // гравитация + прыжок
      const g = 420;
      this.soul.vy += g * dt;
      if (up && this.grounded) {
        this.soul.vy = -168;
        this.grounded = false;
        sfx.tap();
      }
      this.soul.vx = (rt ? 1 : 0) * speed - (lf ? 1 : 0) * speed;
      this.soul.x += this.soul.vx * dt;
      this.soul.y += this.soul.vy * dt;
      const floor = this.H - 8;
      if (this.soul.y >= floor) {
        this.soul.y = floor;
        this.soul.vy = 0;
        this.grounded = true;
      }
    } else {
      let dx = (rt ? 1 : 0) - (lf ? 1 : 0);
      let dy = (dn ? 1 : 0) - (up ? 1 : 0);
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      this.soul.x += dx * speed * dt;
      this.soul.y += dy * speed * dt;
    }
    this.soul.x = Math.max(6, Math.min(this.W - 6, this.soul.x));
    this.soul.y = Math.max(6, Math.min(this.H - 6, this.soul.y));

    // спавн
    const self = this;
    this.pattern!.tick({
      t: this.attackT,
      dt,
      w: this.W,
      h: this.H,
      soul: this.soul,
      rnd: () => this.rnd(),
      spawn(b) {
        self.bullets.push({
          r: 4,
          glyph: '•',
          life: 7,
          ...b,
        } as Bullet);
      },
    });

    // движение пуль
    if (this.iframes > 0) this.iframes -= dt;
    for (const b of this.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.angle !== undefined && b.spin) b.angle += b.spin * dt;
      // звёзды отскакивают от пола
      if (b.glyph === '★' && b.y > this.H - 6) {
        b.y = this.H - 6;
        b.vy = -Math.abs(b.vy) * 0.72;
      }
      const dx = b.x - this.soul.x;
      const dy = b.y - this.soul.y;
      const hitR = b.r + 4;
      if (dx * dx + dy * dy < hitR * hitR) {
        if (b.heal) {
          b.life = 0;
          this.healComposure(1);
          continue;
        }
        if (this.mode === 'green') {
          // щит блокирует с той стороны, куда повёрнут
          const ba = Math.atan2(-dy, -dx);
          let diff = Math.abs(normAngle(ba - this.shieldAngle));
          if (diff < 0.95) {
            b.life = 0;
            sfx.tap();
            continue;
          }
        }
        if (this.iframes <= 0) {
          b.life = 0;
          this.hit();
        }
      }
    }
    this.bullets = this.bullets.filter(
      (b) => b.life > 0 && b.x > -24 && b.x < this.W + 24 && b.y > -24 && b.y < this.H + 24,
    );
  }

  private hit(): void {
    const dmg = store.s.difficulty === 'hardcore' ? 2 : 1;
    this.composure -= dmg;
    this.iframes = 0.6;
    this.updateHpBar();
    sfx.hit();
    store.add('stress', 1.2);
    navigator.vibrate?.(40);
    if (this.composure <= 0) {
      this.attacking = false;
      setTimeout(() => this.finish('lose'), 450);
    }
  }

  private draw(): void {
    const c = this.ctx;
    c.clearRect(0, 0, this.W, this.H);
    c.fillStyle = '#000';
    c.fillRect(0, 0, this.W, this.H);

    if (this.mode === 'purple') {
      c.strokeStyle = 'rgba(184,111,219,.5)';
      c.lineWidth = 1;
      for (const y of [24, 60, 96]) {
        c.beginPath();
        c.moveTo(0, y + 8);
        c.lineTo(this.W, y + 8);
        c.stroke();
      }
    }
    if (this.mode === 'blue') {
      c.fillStyle = 'rgba(42,74,154,.3)';
      c.fillRect(0, this.H - 4, this.W, 4);
    }

    // пули
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const b of this.bullets) {
      c.save();
      c.translate(b.x, b.y);
      if (b.angle) c.rotate(b.angle);
      c.fillStyle = b.heal ? '#5ef07a' : '#ffffff';
      c.font = `bold ${Math.round(b.r * 2.4)}px ui-monospace, monospace`;
      c.fillText(b.glyph, 0, 0);
      c.restore();
    }

    // душа
    const blink = this.iframes > 0 && Math.floor(this.iframes * 14) % 2 === 0;
    if (!blink) {
      c.save();
      c.translate(this.soul.x, this.soul.y);
      c.fillStyle =
        this.mode === 'green' ? '#5ef07a' : this.mode === 'blue' ? '#5aa3ff' : this.mode === 'purple' ? '#c98ae8' : '#ff2f4a';
      drawHeart(c, 0, 0, 5.2);
      c.restore();
    }
    if (this.mode === 'green') {
      c.save();
      c.translate(this.soul.x, this.soul.y);
      c.rotate(this.shieldAngle);
      c.strokeStyle = '#5ef07a';
      c.lineWidth = 2.4;
      c.beginPath();
      c.arc(0, 0, 11, -0.95, 0.95);
      c.stroke();
      c.restore();
    }

    if (!this.attacking) {
      c.fillStyle = 'rgba(255,255,255,.35)';
      c.font = '9px ui-monospace, monospace';
      c.fillText('ВАШ ХОД', this.W / 2, 12);
    } else {
      const left = Math.max(0, (this.pattern?.duration ?? 0) - this.attackT);
      c.fillStyle = 'rgba(255,255,255,.3)';
      c.font = '9px ui-monospace, monospace';
      c.fillText(`${left.toFixed(1)}с`, this.W / 2, 12);
    }
  }
}

function drawHeart(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  c.beginPath();
  c.moveTo(x, y + s * 0.75);
  c.bezierCurveTo(x - s * 1.5, y - s * 0.3, x - s * 0.6, y - s * 1.3, x, y - s * 0.4);
  c.bezierCurveTo(x + s * 0.6, y - s * 1.3, x + s * 1.5, y - s * 0.3, x, y + s * 0.75);
  c.closePath();
  c.fill();
}

function normAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
