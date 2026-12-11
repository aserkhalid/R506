// ------------------------------------------------------------------
// main.js : chef d'orchestre
// webcam -> IA (mains + silhouette) -> sceaux -> techniques -> effets
// ------------------------------------------------------------------
import { Sons } from './sons.js';
import { ICONES_POSE, SCEAUX, SCEAU, TECHNIQUES, poseMain, Lecteur } from './mains.js';
import { Effets3D } from './effets3d.js';
import { Particules } from './particules.js';
import { Teleport } from './teleport.js';

const $ = function (id) { return document.getElementById(id); };
const hasard = function (a, b) { return a + Math.random() * (b - a); };

// photo utilisee par le mode demo (sans camera)
const PHOTO_DEMO = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/19/Smiling_adolescent_girl_giving_V-sign.jpg/960px-Smiling_adolescent_girl_giving_V-sign.jpg';

// ------------------------------------------------------------------
// ecran : 3 calques superposes (video composee / 3D / particules 2D)
// ------------------------------------------------------------------
const scene = $('scene');
const ecran = $('ecran');
const ctx = ecran.getContext('2d');
const effets3d = new Effets3D($('c3d'));
const particules = new Particules($('fx'));
const teleport = new Teleport($('panneauTeleport'), $('miniCarte'), $('texteTeleport'));
let W = 0, H = 0;

function redimensionner() {
    W = innerWidth;
    H = innerHeight;
    ecran.width = $('fx').width = W;
    ecran.height = $('fx').height = H;
    effets3d.resize(W, H);
}
addEventListener('resize', redimensionner);
redimensionner();

// ------------------------------------------------------------------
// source d'image + canvas de travail (hors ecran)
// ------------------------------------------------------------------
const video = $('video');
let source = null, srcW = 640, srcH = 480;
const SEG_W = 256;
let SEG_H = 192;
function nouveauCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
let cImage, cMasquePetit, cMasque, cPersonne, cFond, cTmp, cSeg;
let clones = [];          // memoire des dernieres silhouettes (pour les clones en retard)
let indexClone = 0;
const NB_MEMOIRE = 36;

function preparerCanvas() {
    SEG_H = Math.round(SEG_W * srcH / srcW);
    cImage = nouveauCanvas(srcW, srcH);
    cMasque = nouveauCanvas(srcW, srcH);
    cPersonne = nouveauCanvas(srcW, srcH);
    cFond = nouveauCanvas(srcW, srcH);
    cTmp = nouveauCanvas(srcW, srcH);
    cSeg = nouveauCanvas(SEG_W, SEG_H);
    cMasquePetit = nouveauCanvas(SEG_W, SEG_H);
    clones = [];
    for (let i = 0; i < NB_MEMOIRE; i++) clones.push(nouveauCanvas(srcW / 2, srcH / 2));
}

// placement "cover" de la video sur l'ecran, en miroir
function cadrage() {
    const s = Math.max(W / srcW, H / srcH);
    return { s: s, dw: srcW * s, dh: srcH * s, ox: (W - srcW * s) / 2, oy: (H - srcH * s) / 2 };
}
function versEcran(x, y) {
    const c = cadrage();
    return { x: W - (c.ox + x * c.s), y: c.oy + y * c.s };
}

// ------------------------------------------------------------------
// IA : ml5 handPose (2 mains) + bodySegmentation (silhouette)
// ------------------------------------------------------------------
let handPose = null, segmenteur = null;
let mainsBrutes = [];
let masque = null, masqueNeuf = false, aMasque = false;
let iaActive = false, imagesIA = 0;
let silhouette = { centre: null, points: [], hauteur: 0 }; // calcule a chaque nouveau masque

function detecter(modele, entree) {
    return new Promise(function (ok) { modele.detect(entree, ok); });
}

// charge handPose avec le moteur MediaPipe "lite" : 7x plus rapide et il marche sur telephone
// (le moteur par defaut utilise WebGPU, souvent bloque ou bugge sur mobile et PC d'ecole :
// le modele se charge mais ne trouve jamais de main). Secours : tfjs + WebGL.
async function chargerHandPose(maxHands) {
    try { await ml5.tf.setBackend('webgl'); await ml5.tf.ready(); } catch (e) { console.warn(e); }
    const charger = function (options) {
        return Promise.race([
            new Promise(function (ok) { const m = ml5.handPose(options, function () { ok(m); }); }),
            new Promise(function (ok, ko) { setTimeout(function () { ko(new Error('chargement trop long')); }, 25000); })
        ]);
    };
    try { return await charger({ maxHands: maxHands, runtime: 'mediapipe', modelType: 'lite' }); }
    catch (e) { console.warn('MediaPipe indisponible, secours tfjs', e); return await charger({ maxHands: maxHands, modelType: 'lite' }); }
}

async function chargerIA() {
    statut('🧠 Chargement de l\'IA des mains...');
    handPose = await chargerHandPose(2);
    statut('🧠 Chargement de l\'IA silhouette...');
    segmenteur = await new Promise(function (ok) { const m = ml5.bodySegmentation('SelfieSegmentation', { maskType: 'person' }, function () { ok(m); }); });
    statut('✅ IA prête : faites des sceaux !');
}

// les deux IA tournent l'une apres l'autre, en continu
async function boucleIA() {
    while (iaActive) {
        try {
            mainsBrutes = (await detecter(handPose, source)).filter(function (m) { return m.confidence > 0.6; });
            cSeg.getContext('2d').drawImage(source, 0, 0, SEG_W, SEG_H);
            const r = await detecter(segmenteur, cSeg);
            masque = r.mask;
            masqueNeuf = true;
            imagesIA++;
        } catch (e) {
            console.error(e);
        }
        await new Promise(function (ok) { setTimeout(ok, 0); });
    }
}

// a partir du masque : centre de la personne + points au hasard sur son corps
function analyserSilhouette() {
    const d = masque.data;
    let sx = 0, sy = 0, n = 0, haut = SEG_H, bas = 0;
    const points = [];
    for (let y = 0; y < SEG_H; y += 2) {
        for (let x = 0; x < SEG_W; x += 2) {
            if (d[(y * SEG_W + x) * 4 + 3] < 128) { // alpha faible = personne
                sx += x; sy += y; n++;
                if (y < haut) haut = y;
                if (y > bas) bas = y;
                if (Math.random() < 0.08) points.push([x, y]);
            }
        }
    }
    if (n < 30) { silhouette = { centre: null, points: [], hauteur: 0 }; return; }
    const k = srcW / SEG_W;
    silhouette.centre = versEcran(sx / n * k, sy / n * k);
    silhouette.points = points.map(function (p) { return versEcran(p[0] * k, p[1] * k); });
    silhouette.hauteur = (bas - haut) * k * cadrage().s;
}

// ------------------------------------------------------------------
// etat des techniques
// ------------------------------------------------------------------
const etat = {
    invisible: 0, invisibleCible: 0,
    clones: null,
    foudre: null,
    sphere: null,
    teleport: null, teleportAlpha: 0,
    secousse: 0
};
let mainsEcran = [];

function centreAction() {
    if (mainsEcran.length >= 2) return { x: (mainsEcran[0].paume.x + mainsEcran[1].paume.x) / 2, y: (mainsEcran[0].paume.y + mainsEcran[1].paume.y) / 2 };
    if (mainsEcran.length === 1) return mainsEcran[0].paume;
    if (silhouette.centre) return { x: silhouette.centre.x, y: silhouette.centre.y - silhouette.hauteur * 0.15 };
    return { x: W / 2, y: H / 2 };
}
function mainOuverte() {
    return mainsEcran.find(function (m) { return m.pose === 'ouverte'; }) || mainsEcran[0] || null;
}
function pointsCorps(n) {
    if (silhouette.points.length > 10) {
        const res = [];
        for (let i = 0; i < n; i++) res.push(silhouette.points[Math.floor(Math.random() * silhouette.points.length)]);
        return res;
    }
    const c = centreAction(), res = [];
    for (let i = 0; i < n; i++) res.push({ x: c.x + hasard(-150, 150), y: c.y + hasard(-250, 250) });
    return res;
}
// toutes les mains visibles sont fermees (apres le sceau du Chien, une main est deja un poing)
function tousLesPoings() {
    return mainsEcran.length > 0 && mainsEcran.every(function (m) { return m.pose === 'poing'; });
}
function centreCorps() { return silhouette.centre || { x: W / 2, y: H / 2 }; }

// --- 1. dispersion des corbeaux ---
function corbeaux() {
    const centre = centreCorps();
    if (etat.invisibleCible === 0) {
        // disparition : le corps se transforme en corbeaux
        const pts = pointsCorps(90);
        effets3d.nueeDepart(pts, centre);
        particules.plumes(pointsCorps(60));
        particules.fumee(centre.x, centre.y, 25, 160, true);
        particules.flasher('120,0,20', 0.35);
        particules.sombre = 0.75;
        etat.invisibleCible = 1;
        effets3d.corbeauxGardiens(centre, true);
        Sons.souffle(1.2);
        Sons.battements(2.5);
        for (let i = 0; i < 6; i++) Sons.croa(i * 0.25 + Math.random() * 0.2);
    } else {
        // reapparition : les corbeaux reviennent et reforment le corps
        effets3d.corbeauxGardiens(centre, false);
        effets3d.nueeRetour(centre, 70, 1.6);
        Sons.battements(1.6);
        for (let i = 0; i < 4; i++) Sons.croa(i * 0.3);
        particules.sombre = 0.6;
        setTimeout(function () {
            etat.invisibleCible = 0;
            particules.fumee(centre.x, centre.y, 20, 140, true);
            particules.plumes(pointsCorps(40));
            Sons.pouf();
        }, 1200);
    }
}

// --- 2. boule de feu ---
function feu() {
    const p = centreAction();
    Sons.flammes(2.2);
    let n = 0;
    // souffle de flammes pendant 0,8 s
    const souffle = setInterval(function () {
        const q = centreAction();
        particules.feu(q.x, q.y, 14, 700);
        if (++n > 16) clearInterval(souffle);
    }, 50);
    particules.flasher('255,140,40', 0.2);
    setTimeout(function () {
        const q = centreAction();
        effets3d.bouleDeFeu(q.x, q.y, function () {
            // la boule arrive sur l'ecran : explosion
            particules.explosion(W / 2, H / 2);
            particules.flasher('255,150,50', 0.85);
            etat.secousse = 30;
            Sons.explosion();
        });
        Sons.souffle(1.4);
    }, 500);
    return p;
}

// --- 3. lame de foudre ---
function foudre() {
    arreterFoudre();
    const stop = Sons.foudre();
    etat.foudre = { debut: performance.now(), stop: stop, pretFrappe: false };
    particules.foudre.actif = true;
    particules.foudre.force = 0.3;
    particules.flasher('170,200,255', 0.5);
}
function frapperFoudre() {
    const f = particules.foudre;
    const angle = hasard(0, Math.PI * 2);
    for (let i = 0; i < 4; i++) {
        const a = angle + hasard(-0.5, 0.5);
        particules.frappe(f.x, f.y, f.x + Math.cos(a) * 2000, f.y + Math.sin(a) * 2000);
    }
    particules.etincelles(f.x, f.y, 80, '170,210,255');
    particules.lueurs(f.x, f.y, 40, 'bleu', 60);
    particules.onde(f.x, f.y, '150,200,255', Math.max(W, H));
    particules.flasher('220,235,255', 0.9);
    etat.secousse = 25;
    Sons.eclair();
    arreterFoudre();
}
function arreterFoudre() {
    if (!etat.foudre) return;
    etat.foudre.stop();
    etat.foudre = null;
    particules.foudre.actif = false;
}

// --- 4. clones d'ombre ---
function lancerClones() {
    if (etat.clones) { finirClones(); return; }
    etat.clones = { debut: performance.now(), duree: 15000 };
    const c = centreCorps(), cad = cadrage();
    for (let k = 1; k <= 4; k++) {
        const x = c.x + positionClone(k, cad).dx * -1;
        setTimeout(function () { particules.fumee(x, c.y, 18, 90); Sons.pouf(); }, k * 120);
    }
}
function positionClone(k, cad) {
    const cote = k % 2 ? 1 : -1, rang = Math.ceil(k / 2);
    return { dx: cote * rang * cad.dw * 0.22, echelle: 1 - rang * 0.08, retard: k * 6 };
}
function finirClones() {
    if (!etat.clones) return;
    const c = centreCorps(), cad = cadrage();
    for (let k = 1; k <= 4; k++) particules.fumee(c.x - positionClone(k, cad).dx, c.y, 18, 90);
    Sons.pouf();
    etat.clones = null;
}

// --- 5. sphere tourbillon ---
function sphere() {
    arreterSphere();
    etat.sphere = { debut: performance.now(), son: Sons.bourdon() };
    const m = mainOuverte(), p = m ? m.paume : centreAction();
    effets3d.placerSphere(p.x, p.y - 80, m ? m.taille : 120);
    effets3d.activerSphere();
    particules.lueurs(p.x, p.y, 30, 'cyan', 40);
}
function lancerSphere() {
    if (!etat.sphere) return;
    etat.sphere.son.stop();
    etat.sphere.lancee = true;
    Sons.souffle(0.8);
    effets3d.lancerSphere(function () {
        particules.onde(W / 2, H / 2, '120,230,255', Math.max(W, H));
        particules.lueurs(W / 2, H / 2, 120, 'cyan', 200);
        particules.flasher('190,240,255', 0.85);
        etat.secousse = 28;
        Sons.explosion();
        etat.sphere = null;
    });
}
function arreterSphere() {
    if (!etat.sphere) return;
    etat.sphere.son.stop();
    etat.sphere = null;
    effets3d.eteindreSphere();
}

// --- 6. teleportation ---
async function teleportation() {
    Sons.teleport();
    particules.flasher('230,255,235', 0.9);
    const c = centreCorps();
    particules.lueurs(c.x, c.y, 80, 'vert', 200);
    particules.onde(c.x, c.y, '126,231,135', Math.max(W, H));
    particules.fumee(c.x, c.y, 15, 200);
    const dest = await teleport.suivante();
    if (!dest) { statut('⚠️ Téléportation impossible (pas de réseau ?)'); return; }
    etat.teleport = dest;
    etat.teleportAlpha = 0;
    teleport.afficher(dest);
}
function finTeleport() {
    etat.teleport = null;
    teleport.cacher();
}

// sortir de l'image et appuyer sur B : le fond est memorise en entier (invisibilite parfaite)
let captureFond = 0;
function capturerFond() {
    statut('📸 Sortez de l\'image... capture du fond dans 3 s');
    captureFond = performance.now() + 3000;
}

function toutAnnuler() {
    arreterFoudre();
    arreterSphere();
    finirClones();
    finTeleport();
    etat.invisibleCible = 0;
    effets3d.toutArreter();
    particules.sombre = 0;
}

// ------------------------------------------------------------------
// lecteur de sceaux -> techniques
// ------------------------------------------------------------------
const lecteur = new Lecteur();
const ACTIONS = { corbeaux: corbeaux, feu: feu, foudre: foudre, clones: lancerClones, sphere: sphere, teleport: teleportation };

lecteur.onSceau = function (s) {
    Sons.tic();
    const c = centreAction();
    particules.lueurs(c.x, c.y, 12, 'braise', 30);
    majSequence();
};
lecteur.onTechnique = lancerTechnique;

function lancerTechnique(tech) {
    annoncer(tech);
    Sons.gong();
    ACTIONS[tech.id]();
    majSequence();
}

// ------------------------------------------------------------------
// interface (panneau, annonce, sceaux en cours)
// ------------------------------------------------------------------
function statut(t) { $('statut').textContent = t; }

function construirePanneau() {
    $('listeSceaux').innerHTML = SCEAUX.map(function (s) {
        return '<div class="sceau" id="sc-' + s.id + '"><span class="kanji">' + s.kanji + '</span><span class="icone">' + s.icone + '</span>' + s.nom + '</div>';
    }).join('');
    $('listeTechniques').innerHTML = TECHNIQUES.map(function (t, i) {
        return '<div class="tech" id="te-' + t.id + '" style="--c:' + t.couleur + '" title="' + t.aide + '">' +
            '<span class="kanji">' + t.kanji + '</span><div><b>' + (i + 1) + '. ' + t.nom + '</b>' +
            '<div class="suite" id="su-' + t.id + '"></div><small>' + t.aide + '</small></div></div>';
    }).join('');
    TECHNIQUES.forEach(function (t) {
        $('te-' + t.id).onclick = function () { Sons.init(); lancerTechnique(t); };
    });
    majSequence();
}

function majSequence() {
    TECHNIQUES.forEach(function (t) {
        const faits = lecteur.progression(t);
        const suite = lecteur.facile ? [t.facile] : t.sequence;
        $('su-' + t.id).innerHTML = suite.map(function (id, i) {
            return '<span class="' + (i < faits ? 'fait' : '') + '">' + SCEAU[id].icone + '</span>';
        }).join('<i>›</i>');
        $('te-' + t.id).classList.toggle('encours', faits > 0);
    });
    $('chaine').innerHTML = lecteur.sequence.map(function (id) {
        return '<span>' + SCEAU[id].kanji + '<small>' + SCEAU[id].nom + '</small></span>';
    }).join('');
}

function annoncer(tech) {
    const a = $('annonce');
    a.innerHTML = '<div class="grand" style="color:' + tech.couleur + '">' + tech.kanji + '</div><div class="nom">' + tech.nom + '</div>';
    a.classList.remove('joue');
    void a.offsetWidth; // relance l'animation CSS
    a.classList.add('joue');
}

let derniereInfoMains = '';
function majInfoMains() {
    const poses = mainsEcran.map(function (m) { return ICONES_POSE[m.pose]; });
    while (poses.length < 2) poses.push('·');
    const cand = lecteur.candidat ? SCEAU[lecteur.candidat] : null;
    const texte = poses.join(' ') + '|' + (cand ? cand.id : '') + '|' + Math.round(lecteur.stabilite * 10);
    if (texte === derniereInfoMains) return;
    derniereInfoMains = texte;
    $('posesMains').textContent = poses.join('  ');
    $('sceauActuel').textContent = cand ? cand.kanji + ' ' + cand.nom : (mainsEcran.length < 2 ? 'Montrez vos 2 mains' : '…');
    $('jauge').style.width = Math.round(lecteur.stabilite * 100) + '%';
    SCEAUX.forEach(function (s) { $('sc-' + s.id).classList.toggle('actif', cand === s); });
}

// ------------------------------------------------------------------
// boucle de rendu
// ------------------------------------------------------------------
let dernierT = 0;
let afficherSquelette = false;
let compteurImages = 0, chronoFps = 0, fps = 0;

function rendu(tms) {
    requestAnimationFrame(rendu);
    // dt limite a 0,1 s : sur un PC lent les animations ne passent pas au ralenti
    const dt = Math.min(0.1, (tms - dernierT) / 1000 || 0.016);
    dernierT = tms;
    compteurImages++;
    if (tms - chronoFps > 1000) {
        fps = compteurImages; compteurImages = 0; chronoFps = tms;
        $('fps').textContent = fps + ' img/s · IA ' + imagesIA + '/s';
        imagesIA = 0;
    }

    // 1) image courante
    const gI = cImage.getContext('2d');
    gI.drawImage(source, 0, 0, srcW, srcH);

    // 2) nouveau masque de silhouette ?
    if (masqueNeuf && masque) {
        masqueNeuf = false;
        cMasquePetit.getContext('2d').putImageData(masque, 0, 0);
        const gM = cMasque.getContext('2d');
        gM.clearRect(0, 0, srcW, srcH);
        gM.filter = 'blur(3px)';
        gM.drawImage(cMasquePetit, 0, 0, srcW, srcH);
        gM.filter = 'none';
        if (!aMasque) {
            // premier masque : le fond commence comme l'image floutee
            const gF = cFond.getContext('2d');
            gF.filter = 'blur(25px)';
            gF.drawImage(cImage, 0, 0);
            gF.filter = 'none';
        }
        aMasque = true;
        analyserSilhouette();
    }

    if (aMasque) {
        // 3) la personne seule : image moins le fond
        const gP = cPersonne.getContext('2d');
        gP.globalCompositeOperation = 'copy';
        gP.drawImage(cImage, 0, 0);
        gP.globalCompositeOperation = 'destination-out';
        gP.drawImage(cMasque, 0, 0);
        gP.globalCompositeOperation = 'source-over';
        // 4) on apprend le fond (seulement la ou il n'y a personne)
        const gT = cTmp.getContext('2d');
        gT.globalCompositeOperation = 'copy';
        gT.drawImage(cImage, 0, 0);
        gT.globalCompositeOperation = 'destination-in';
        gT.drawImage(cMasque, 0, 0);
        gT.globalCompositeOperation = 'source-over';
        cFond.getContext('2d').drawImage(cTmp, 0, 0);
        // 5) memoire pour les clones (une image sur deux)
        if (compteurImages % 2 === 0) {
            indexClone = (indexClone + 1) % NB_MEMOIRE;
            const gC = clones[indexClone].getContext('2d');
            gC.clearRect(0, 0, srcW / 2, srcH / 2);
            gC.drawImage(cPersonne, 0, 0, srcW / 2, srcH / 2);
        }
    }

    if (captureFond && tms > 0 && performance.now() > captureFond) {
        captureFond = 0;
        cFond.getContext('2d').drawImage(cImage, 0, 0);
        statut('✅ Fond capturé : l\'invisibilité sera parfaite');
        particules.flasher('255,255,255', 0.6);
    }

    // 6) composition a l'ecran
    etat.invisible += (etat.invisibleCible - etat.invisible) * Math.min(1, dt * 3);
    etat.teleportAlpha += ((etat.teleport ? 1 : 0) - etat.teleportAlpha) * Math.min(1, dt * 3);
    const c = cadrage();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    // fond de teleportation (pas en miroir, sinon le texte des photos serait a l'envers)
    const teleportVisible = etat.teleportAlpha > 0.01 && aMasque && (etat.teleport || teleport.actuelle);
    if (teleportVisible) {
        const img = (etat.teleport || teleport.actuelle).image;
        const s2 = Math.max(W / img.width, H / img.height);
        ctx.drawImage(img, (W - img.width * s2) / 2, (H - img.height * s2) / 2, img.width * s2, img.height * s2);
    }
    ctx.setTransform(-1, 0, 0, 1, W, 0);
    ctx.globalAlpha = teleportVisible ? 1 - etat.teleportAlpha : 1;
    ctx.drawImage(cImage, c.ox, c.oy, c.dw, c.dh);
    ctx.globalAlpha = 1;

    if (aMasque) {
        // invisibilite : on recouvre la personne avec le fond appris (+ effet de chaleur)
        if (etat.invisible > 0.01 && !teleportVisible) {
            const gT = cTmp.getContext('2d');
            gT.globalCompositeOperation = 'copy';
            gT.drawImage(cFond, 0, 0);
            gT.globalCompositeOperation = 'destination-in';
            gT.drawImage(cPersonne, 0, 0);
            gT.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = etat.invisible;
            ctx.drawImage(cTmp, c.ox, c.oy, c.dw, c.dh);
            ctx.globalAlpha = etat.invisible * 0.35;
            ctx.drawImage(cTmp, c.ox + Math.sin(tms / 40) * 4, c.oy + Math.cos(tms / 55) * 3, c.dw, c.dh);
            ctx.globalAlpha = 1;
        }
        // clones : derriere la vraie personne, avec un retard different chacun
        if (etat.clones) {
            const age = performance.now() - etat.clones.debut;
            if (age > etat.clones.duree) finirClones();
            else {
                for (let k = 4; k >= 1; k--) {
                    const p = positionClone(k, c);
                    const apparition = Math.max(0, Math.min(1, (age - k * 120) / 300));
                    if (apparition <= 0) continue;
                    const img = clones[(indexClone - p.retard + NB_MEMOIRE * 2) % NB_MEMOIRE];
                    ctx.globalAlpha = apparition * (1 - etat.invisible * 0.8);
                    ctx.filter = 'saturate(0.6) brightness(0.85)';
                    const dw = c.dw * p.echelle, dh = c.dh * p.echelle;
                    ctx.drawImage(img, c.ox + p.dx + (c.dw - dw) / 2, c.oy + (c.dh - dh), dw, dh);
                }
                ctx.filter = 'none';
                ctx.globalAlpha = 1 - etat.invisible;
                ctx.drawImage(cPersonne, c.ox, c.oy, c.dw, c.dh);
            }
        }
        // teleportation : la personne decoupee devant le lieu celebre
        if (teleportVisible && !etat.clones) {
            ctx.globalAlpha = etat.teleportAlpha * (1 - etat.invisible);
            ctx.drawImage(cPersonne, c.ox, c.oy, c.dw, c.dh);
        }
        ctx.globalAlpha = 1;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // 7) mains a l'ecran + lecture des sceaux
    mainsEcran = mainsBrutes.map(function (m) {
        const k = m.keypoints.map(function (p) { return versEcran(p.x, p.y); });
        const paume = [0, 5, 9, 13, 17].reduce(function (acc, i) { return { x: acc.x + k[i].x / 5, y: acc.y + k[i].y / 5 }; }, { x: 0, y: 0 });
        return { pose: poseMain(m.keypoints), k: k, paume: paume, taille: Math.hypot(k[0].x - k[9].x, k[0].y - k[9].y) };
    });
    lecteur.maj(mainsEcran.map(function (m) { return m.pose; }), tms);
    majInfoMains();

    // 8) techniques qui suivent la main
    if (etat.foudre) {
        const m = mainOuverte(), p = m ? m.paume : centreAction();
        particules.foudre.x += (p.x - particules.foudre.x) * 0.5;
        particules.foudre.y += (p.y - particules.foudre.y) * 0.5;
        particules.foudre.force = Math.min(1.3, particules.foudre.force + dt * 0.8);
        const age = performance.now() - etat.foudre.debut;
        // un poing ferme (apres 1 s) = frappe ; sinon elle s'arrete seule apres 9 s
        if (age > 1000 && tousLesPoings()) frapperFoudre();
        else if (age > 9000) frapperFoudre();
    }
    if (etat.sphere && !etat.sphere.lancee) {
        const m = mainOuverte();
        if (m) effets3d.placerSphere(m.paume.x, m.paume.y - m.taille * 1.1, m.taille);
        const age = performance.now() - etat.sphere.debut;
        etat.sphere.son.niveau(Math.min(1, age / 1000));
        if (age > 1200 && tousLesPoings()) lancerSphere();
        else if (age > 10000) lancerSphere();
        if (Math.random() < 0.3 && m) particules.lueurs(m.paume.x, m.paume.y - m.taille * 1.1, 1, 'cyan', m.taille);
    }

    // 9) secousse de l'ecran
    etat.secousse *= Math.pow(0.02, dt);
    if (etat.secousse > 0.5) scene.style.transform = 'translate(' + hasard(-1, 1) * etat.secousse + 'px,' + hasard(-1, 1) * etat.secousse + 'px)';
    else scene.style.transform = '';
    particules.sombre *= etat.invisibleCible ? Math.pow(0.5, dt) : Math.pow(0.15, dt);
    if (etat.invisibleCible) particules.sombre = Math.max(particules.sombre, 0.25);

    // 10) effets 3D puis particules 2D
    effets3d.maj(dt);
    particules.maj(dt);
    particules.dessiner();
    if (afficherSquelette) dessinerSquelette();
}

const LIAISONS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20]];
function dessinerSquelette() {
    const g = particules.g;
    mainsEcran.forEach(function (m) {
        g.strokeStyle = '#4fd1ff';
        g.lineWidth = 3;
        LIAISONS.forEach(function (l) {
            g.beginPath(); g.moveTo(m.k[l[0]].x, m.k[l[0]].y); g.lineTo(m.k[l[1]].x, m.k[l[1]].y); g.stroke();
        });
        g.fillStyle = '#fff';
        g.font = '28px system-ui';
        g.fillText(ICONES_POSE[m.pose], m.paume.x - 14, m.paume.y - m.taille * 1.3);
    });
}

// ------------------------------------------------------------------
// demarrage
// ------------------------------------------------------------------
async function demarrer(src, w, h) {
    source = src;
    srcW = w;
    srcH = h;
    preparerCanvas();
    $('accueil').style.display = 'none';
    $('interface').style.display = 'block';
    construirePanneau();
    if (innerWidth < 800) $('panneau').classList.add('replie'); // telephone : on garde l'ecran libre
    requestAnimationFrame(rendu);
    try {
        await chargerIA();
        iaActive = true;
        boucleIA();
    } catch (e) {
        console.error(e);
        statut('❌ Erreur de chargement de l\'IA : ' + e.message);
    }
}

$('btnCamera').onclick = async function () {
    Sons.init();
    try {
        const flux = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false });
        video.srcObject = flux;
        await video.play();
        // IMPORTANT : ml5 lit video.width / video.height (0 par defaut = image vide)
        video.width = video.videoWidth;
        video.height = video.videoHeight;
        demarrer(video, video.videoWidth, video.videoHeight);
    } catch (e) {
        console.error(e);
        $('erreurCamera').textContent = 'Caméra inaccessible (' + e.name + '). Essayez le mode démo, ou ouvrez la page en HTTPS.';
    }
};

$('btnDemo').onclick = async function () {
    Sons.init();
    $('btnDemo').textContent = 'Chargement...';
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = PHOTO_DEMO;
    await img.decode();
    lecteur.facile = true;
    $('optFacile').checked = true;
    demarrer(img, img.naturalWidth, img.naturalHeight);
    statut('📷 Mode démo : touches 1 à 6 ou clic sur une technique');
};

// options
$('optFacile').onchange = function (e) { lecteur.facile = e.target.checked; lecteur.sequence = []; majSequence(); };
$('optSon').onchange = function (e) { Sons.actif = e.target.checked; };
$('optSquelette').onchange = function (e) { afficherSquelette = e.target.checked; };
$('btnPanneau').onclick = function () { $('panneau').classList.toggle('replie'); };

// clavier : 1-6 = techniques, 0 / Echap = tout annuler, S = squelette, F = mode facile
addEventListener('keydown', function (e) {
    if (!source) return;
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= TECHNIQUES.length) lancerTechnique(TECHNIQUES[n - 1]);
    else if (e.key === '0' || e.key === 'Escape') toutAnnuler();
    else if (e.key === 's' || e.key === 'S') { afficherSquelette = !afficherSquelette; $('optSquelette').checked = afficherSquelette; }
    else if (e.key === 'f' || e.key === 'F') { $('optFacile').click(); }
    else if (e.key === 'h' || e.key === 'H') { $('panneau').classList.toggle('replie'); }
    else if (e.key === 'b' || e.key === 'B') capturerFond();
    // pour la foudre et la sphere sans les mains : espace = frapper / lancer
    else if (e.key === ' ') { if (etat.foudre) frapperFoudre(); else if (etat.sphere) lancerSphere(); e.preventDefault(); }
});

// pour deboguer dans la console
window.shinobi = { etat: etat, lecteur: lecteur, effets3d: effets3d, particules: particules, lancerTechnique: lancerTechnique };
