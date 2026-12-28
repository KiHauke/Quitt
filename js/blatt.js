// Blatt, das von unten kommt. Eine Feder steuert die Position, deshalb lässt es sich
// jederzeit greifen, umkehren und mit Schwung wegwerfen.
const ruhig = matchMedia('(prefers-reduced-motion: reduce)');

export class Blatt {
  constructor(dialog, { beimSchliessen } = {}) {
    this.dialog = dialog;
    this.panel = dialog.querySelector('.panel');
    this.schleier = dialog.querySelector('.schleier');
    this.beimSchliessen = beimSchliessen;
    this.y = 0; this.v = 0; this.offen = false;

    dialog.addEventListener('cancel', (e) => {
      if (e.target !== dialog) return; // z. B. abgebrochene Dateiauswahl
      e.preventDefault(); this.schliesse();
    });
    dialog.addEventListener('close', () => { cancelAnimationFrame(this.bild); if (this.offen) this.#melde(); });
    this.schleier.addEventListener('click', () => this.schliesse());
    dialog.querySelectorAll('[data-zu]').forEach((b) => b.addEventListener('click', () => this.schliesse()));
    this.#ziehen(dialog.querySelector('.griff'));
  }

  oeffne() {
    this.offen = true;
    if (!this.dialog.open) {
      this.dialog.showModal();
      this.panel.querySelector('.inhalt').scrollTop = 0;
      this.y = this.weg; this.v = 0;
    }
    this.#feder(0);
  }

  schliesse() {
    if (!this.offen) return;
    this.#melde();
    this.#feder(this.weg);
  }

  #melde() { this.offen = false; this.beimSchliessen?.(); }

  /** Strecke, bis das Blatt ganz aus dem Bild ist */
  get weg() { return this.dialog.clientHeight - this.panel.offsetTop; }

  #zeichne() {
    const anteil = Math.max(0, Math.min(1, 1 - this.y / this.weg));
    this.schleier.style.opacity = anteil;
    if (ruhig.matches && !this.zieht) {
      this.panel.style.transform = 'none';
      this.panel.style.opacity = anteil;
    } else {
      this.panel.style.transform = `translateY(${this.y}px)`;
      this.panel.style.opacity = 1;
    }
  }

  #feder(ziel, daempfung = 1, antwort = 0.34) {
    cancelAnimationFrame(this.bild);
    const w = (2 * Math.PI) / antwort;
    let zuletzt = performance.now();
    const schritt = (jetzt) => {
      let rest = Math.min(0.064, Math.max(0, (jetzt - zuletzt) / 1000));
      zuletzt = jetzt;
      while (rest > 0) {
        const dt = Math.min(rest, 1 / 240);
        this.v += (-w * w * (this.y - ziel) - 2 * daempfung * w * this.v) * dt;
        this.y += this.v * dt;
        rest -= dt;
      }
      const draussen = ziel > 0 && this.y > ziel - 3;
      if (draussen || (Math.abs(this.y - ziel) < 0.4 && Math.abs(this.v) < 8)) {
        this.y = ziel; this.v = 0; this.#zeichne();
        if (ziel > 0) this.dialog.close();
        return;
      }
      this.#zeichne();
      this.bild = requestAnimationFrame(schritt);
    };
    this.#zeichne();
    this.bild = requestAnimationFrame(schritt);
  }

  #ziehen(griff) {
    let start = null, spur = [];
    griff.addEventListener('pointerdown', (e) => {
      if (e.button || start || e.target.closest('button')) return;
      cancelAnimationFrame(this.bild); // mitten in der Bewegung greifen
      griff.setPointerCapture(e.pointerId);
      start = { id: e.pointerId, versatz: e.clientY - this.y };
      spur = [[e.timeStamp, e.clientY]];
      this.zieht = true;
    });
    griff.addEventListener('pointermove', (e) => {
      if (e.pointerId !== start?.id) return;
      const y = e.clientY - start.versatz;
      this.y = y < 0 ? -gummi(-y, this.weg) : y;
      spur.push([e.timeStamp, e.clientY]);
      spur = spur.filter(([t]) => e.timeStamp - t < 90);
      this.#zeichne();
    });
    const ende = (e) => {
      if (e.pointerId !== start?.id) return;
      start = null; this.zieht = false;
      const [t0, y0] = spur[0], [t1, y1] = spur.at(-1);
      const ruht = e.timeStamp - t1 > 80;
      this.v = !ruht && t1 > t0 ? ((y1 - y0) / (t1 - t0)) * 1000 : 0;
      const landung = this.y + (this.v / 1000) * 0.99 / (1 - 0.99);
      if (e.type === 'pointerup' && landung > this.weg / 2) {
        if (this.offen) this.schliesse(); else this.#feder(this.weg);
      } else if (this.offen) this.#feder(0, this.v ? 0.8 : 1);
      else this.oeffneWieder();
    };
    griff.addEventListener('pointerup', ende);
    griff.addEventListener('pointercancel', ende);
  }

  /** Ein schon schließendes Blatt wurde gefangen und zurückgeschoben. */
  oeffneWieder() { this.beimZurueckholen?.(); this.offen = true; this.#feder(0, 0.8); }
}

const gummi = (x, groesse, c = 0.55) => (x * groesse * c) / (groesse + c * x);
