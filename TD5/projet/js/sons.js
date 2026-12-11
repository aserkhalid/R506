// ------------------------------------------------------------------
// sons.js : tous les bruitages sont fabriques avec la Web Audio API
// (pas de fichier mp3 a telecharger)
// ------------------------------------------------------------------
let ctx = null;
let maitre = null;
let tamponBruit = null;
const rien = function () {};

function bruit() {
    const s = ctx.createBufferSource();
    s.buffer = tamponBruit;
    s.loop = true;
    return s;
}

// enveloppe de volume : montee, tenue, descente
function enveloppe(gain, t0, montee, tenue, descente, niveau) {
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(niveau, t0 + montee);
    gain.gain.setValueAtTime(niveau, t0 + montee + tenue);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + montee + tenue + descente);
}

function relier() {
    let precedent = arguments[0];
    for (let i = 1; i < arguments.length; i++) { precedent.connect(arguments[i]); precedent = arguments[i]; }
    return precedent;
}

export const Sons = {
    actif: true,

    init: function () {
        if (ctx) { ctx.resume(); return; }
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        const compresseur = ctx.createDynamicsCompressor();
        maitre = ctx.createGain();
        maitre.gain.value = 0.7;
        relier(maitre, compresseur, ctx.destination);
        tamponBruit = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const d = tamponBruit.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    },

    ok: function () { return ctx && this.actif; },

    // petit "toc" quand un sceau est reconnu
    tic: function () {
        if (!this.ok()) return;
        const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(1200, t);
        o.frequency.exponentialRampToValueAtTime(600, t + 0.08);
        enveloppe(g, t, 0.003, 0, 0.12, 0.35);
        relier(o, g, maitre);
        o.start(t); o.stop(t + 0.2);
    },

    // coup de tambour grave quand une technique se declenche
    gong: function () {
        if (!this.ok()) return;
        const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.setValueAtTime(140, t);
        o.frequency.exponentialRampToValueAtTime(45, t + 0.5);
        enveloppe(g, t, 0.005, 0.05, 0.7, 0.9);
        relier(o, g, maitre);
        o.start(t); o.stop(t + 1);
        const b = bruit(), f = ctx.createBiquadFilter(), gb = ctx.createGain();
        f.type = 'lowpass'; f.frequency.value = 900;
        enveloppe(gb, t, 0.002, 0, 0.25, 0.5);
        relier(b, f, gb, maitre);
        b.start(t); b.stop(t + 0.4);
    },

    souffle: function (duree) {
        if (!this.ok()) return;
        duree = duree || 0.8;
        const t = ctx.currentTime, b = bruit(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        f.type = 'bandpass'; f.Q.value = 1.2;
        f.frequency.setValueAtTime(300, t);
        f.frequency.exponentialRampToValueAtTime(2500, t + duree * 0.5);
        f.frequency.exponentialRampToValueAtTime(400, t + duree);
        enveloppe(g, t, duree * 0.3, 0, duree * 0.7, 0.8);
        relier(b, f, g, maitre);
        b.start(t); b.stop(t + duree + 0.1);
    },

    pouf: function () {
        if (!this.ok()) return;
        const t = ctx.currentTime, b = bruit(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(2000, t);
        f.frequency.exponentialRampToValueAtTime(200, t + 0.4);
        enveloppe(g, t, 0.005, 0.02, 0.4, 0.9);
        relier(b, f, g, maitre);
        b.start(t); b.stop(t + 0.5);
    },

    explosion: function () {
        if (!this.ok()) return;
        const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.setValueAtTime(110, t);
        o.frequency.exponentialRampToValueAtTime(30, t + 1);
        enveloppe(g, t, 0.01, 0.1, 1, 1);
        relier(o, g, maitre);
        o.start(t); o.stop(t + 1.3);
        const b = bruit(), f = ctx.createBiquadFilter(), gb = ctx.createGain();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(3000, t);
        f.frequency.exponentialRampToValueAtTime(150, t + 1.4);
        enveloppe(gb, t, 0.005, 0.1, 1.4, 1);
        relier(b, f, gb, maitre);
        b.start(t); b.stop(t + 1.7);
    },

    // flammes : grondement + crepitements
    flammes: function (duree) {
        if (!this.ok()) return;
        const t = ctx.currentTime, b = bruit(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        f.type = 'lowpass'; f.frequency.value = 700;
        enveloppe(g, t, 0.1, duree - 0.4, 0.3, 0.7);
        relier(b, f, g, maitre);
        b.start(t); b.stop(t + duree);
        for (let i = 0; i < duree * 25; i++) {
            const tc = t + Math.random() * duree, c = bruit(), fc = ctx.createBiquadFilter(), gc = ctx.createGain();
            fc.type = 'highpass'; fc.frequency.value = 2500;
            enveloppe(gc, tc, 0.001, 0, 0.02 + Math.random() * 0.03, 0.2 + Math.random() * 0.3);
            relier(c, fc, gc, maitre);
            c.start(tc); c.stop(tc + 0.08);
        }
    },

    // cri de corbeau : dent de scie qui descend + filtre nasal
    croa: function (delai) {
        if (!this.ok()) return;
        const t0 = ctx.currentTime + (delai || 0);
        const base = 450 + Math.random() * 250;
        const n = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
            const t = t0 + i * 0.26, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
            const dist = ctx.createWaveShaper();
            const courbe = new Float32Array(256);
            for (let k = 0; k < 256; k++) { const x = k / 128 - 1; courbe[k] = Math.tanh(x * 4); }
            dist.curve = courbe;
            o.type = 'sawtooth';
            o.frequency.setValueAtTime(base * 1.15, t);
            o.frequency.exponentialRampToValueAtTime(base * 0.75, t + 0.2);
            f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 3;
            enveloppe(g, t, 0.01, 0.08, 0.12, 0.35);
            relier(o, dist, f, g, maitre);
            o.start(t); o.stop(t + 0.3);
        }
    },

    // battements d'ailes
    battements: function (duree) {
        if (!this.ok()) return;
        const t0 = ctx.currentTime;
        for (let tc = 0; tc < duree; tc += 0.05 + Math.random() * 0.06) {
            const t = t0 + tc, b = bruit(), f = ctx.createBiquadFilter(), g = ctx.createGain();
            f.type = 'lowpass'; f.frequency.value = 500 + Math.random() * 400;
            enveloppe(g, t, 0.01, 0, 0.07, 0.25 * (1 - tc / duree) + 0.05);
            relier(b, f, g, maitre);
            b.start(t); b.stop(t + 0.1);
        }
    },

    // foudre : pepiements aigus + gresillement (comme mille oiseaux)
    foudre: function () {
        if (!this.ok()) return rien;
        const t = ctx.currentTime;
        const sortie = ctx.createGain();
        sortie.gain.setValueAtTime(0.0001, t);
        sortie.gain.exponentialRampToValueAtTime(0.5, t + 0.2);
        sortie.connect(maitre);
        const o = ctx.createOscillator(), go = ctx.createGain();
        o.type = 'square';
        go.gain.value = 0.12;
        relier(o, go, sortie);
        o.start(t);
        const b = bruit(), f = ctx.createBiquadFilter(), gb = ctx.createGain();
        f.type = 'highpass'; f.frequency.value = 3000;
        gb.gain.value = 0.5;
        relier(b, f, gb, sortie);
        b.start(t);
        // la frequence et le gresillement changent tout le temps
        const timer = setInterval(function () {
            const now = ctx.currentTime;
            o.frequency.setValueAtTime(1800 + Math.random() * 2600, now);
            gb.gain.setValueAtTime(Math.random() < 0.5 ? 0.6 : 0.05, now);
        }, 35);
        return function () {
            clearInterval(timer);
            const now = ctx.currentTime;
            sortie.gain.cancelScheduledValues(now);
            sortie.gain.setValueAtTime(0.5, now);
            sortie.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
            o.stop(now + 0.35); b.stop(now + 0.35);
        };
    },

    eclair: function () {
        if (!this.ok()) return;
        const t = ctx.currentTime, b = bruit(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        f.type = 'highpass'; f.frequency.value = 800;
        enveloppe(g, t, 0.001, 0.05, 0.5, 1);
        relier(b, f, g, maitre);
        b.start(t); b.stop(t + 0.7);
        this.explosion();
    },

    // bourdonnement de la sphere (le volume suit sa taille)
    bourdon: function () {
        if (!this.ok()) return { stop: rien, niveau: rien };
        const t = ctx.currentTime, sortie = ctx.createGain(), f = ctx.createBiquadFilter();
        sortie.gain.value = 0.0001;
        f.type = 'lowpass'; f.frequency.value = 900;
        relier(f, sortie, maitre);
        const oscs = [110, 112.5, 220.7].map(function (fr) {
            const o = ctx.createOscillator();
            o.type = 'sawtooth'; o.frequency.value = fr;
            o.connect(f); o.start(t);
            return o;
        });
        const lfo = ctx.createOscillator(), glfo = ctx.createGain();
        lfo.frequency.value = 9; glfo.gain.value = 300;
        relier(lfo, glfo, f.frequency);
        lfo.start(t);
        return {
            niveau: function (v) { sortie.gain.setTargetAtTime(0.0001 + v * 0.35, ctx.currentTime, 0.1); },
            stop: function () {
                const now = ctx.currentTime;
                sortie.gain.setTargetAtTime(0.0001, now, 0.08);
                oscs.concat([lfo]).forEach(function (o) { o.stop(now + 0.5); });
            }
        };
    },

    teleport: function () {
        if (!this.ok()) return;
        const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(150, t);
        o.frequency.exponentialRampToValueAtTime(2200, t + 0.7);
        enveloppe(g, t, 0.05, 0.4, 0.4, 0.4);
        relier(o, g, maitre);
        o.start(t); o.stop(t + 1);
        this.souffle(1);
    }
};
