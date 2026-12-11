// ------------------------------------------------------------------
// teleport.js : la partie geolocalisation du projet
// photo d'un lieu celebre (API Wikipedia) en fond + mini carte Leaflet
// avec le trajet depuis ma position GPS et la distance
// ------------------------------------------------------------------
const DESTINATIONS = ['Mont Fuji', 'Carrefour de Shibuya', 'Machu Picchu', 'Pyramides de Gizeh', 'Grand Canyon',
    'Taj Mahal', 'Santorin', 'Times Square', 'Colisée', 'Tour Eiffel', 'Christ Rédempteur (Rio de Janeiro)', 'Angkor Vat'];

function distanceKm(a, b) {
    const R = 6371, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
}

// points d'un grand cercle (le vrai plus court chemin sur la Terre) pour tracer le trajet
function grandCercle(a, b, n) {
    const rad = Math.PI / 180;
    const p1 = [a.lat * rad, a.lon * rad], p2 = [b.lat * rad, b.lon * rad];
    const d = 2 * Math.asin(Math.sqrt(Math.sin((p2[0] - p1[0]) / 2) ** 2 + Math.cos(p1[0]) * Math.cos(p2[0]) * Math.sin((p2[1] - p1[1]) / 2) ** 2));
    if (d === 0) return [[a.lat, a.lon]];
    const pts = [];
    for (let i = 0; i <= n; i++) {
        const f = i / n, A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
        const x = A * Math.cos(p1[0]) * Math.cos(p1[1]) + B * Math.cos(p2[0]) * Math.cos(p2[1]);
        const y = A * Math.cos(p1[0]) * Math.sin(p1[1]) + B * Math.cos(p2[0]) * Math.sin(p2[1]);
        const z = A * Math.sin(p1[0]) + B * Math.sin(p2[0]);
        pts.push([Math.atan2(z, Math.sqrt(x * x + y * y)) / rad, Math.atan2(y, x) / rad]);
    }
    return pts;
}

export class Teleport {
    constructor(panneau, divCarte, divTexte) {
        this.panneau = panneau;
        this.divCarte = divCarte;
        this.divTexte = divTexte;
        this.maison = { lat: 43.7, lon: 7.27, nom: 'Nice (par défaut)' };
        this.index = Math.floor(Math.random() * DESTINATIONS.length);
        this.cache = {};
        this.carte = null;
        this.actuelle = null;
        const self = this;
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(function (p) {
                self.maison = { lat: p.coords.latitude, lon: p.coords.longitude, nom: 'votre position' };
            }, function () {});
        }
        this.prechargement = this.charger(DESTINATIONS[this.index]);
    }

    // titre wikipedia -> { titre, image, lat, lon }
    charger(titre) {
        if (this.cache[titre]) return this.cache[titre];
        const url = 'https://fr.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1' +
            '&titles=' + encodeURIComponent(titre) + '&prop=pageimages|coordinates|description&piprop=thumbnail&pithumbsize=1600';
        this.cache[titre] = fetch(url).then(function (r) { return r.json(); }).then(function (data) {
            const p = Object.values(data.query.pages)[0];
            if (!p.thumbnail || !p.coordinates) throw new Error('pas de photo ou de coordonnees');
            return new Promise(function (ok, ko) {
                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.onload = function () {
                    ok({ titre: p.title, description: p.description || '', image: img, lat: p.coordinates[0].lat, lon: p.coordinates[0].lon });
                };
                img.onerror = ko;
                img.src = p.thumbnail.source;
            });
        });
        return this.cache[titre];
    }

    // destination suivante (deja prechargee si possible)
    async suivante() {
        let dest = null;
        for (let essai = 0; essai < DESTINATIONS.length && !dest; essai++) {
            try {
                dest = await this.charger(DESTINATIONS[this.index]);
            } catch (e) {
                console.warn('destination ignoree', DESTINATIONS[this.index], e);
            }
            this.index = (this.index + 1) % DESTINATIONS.length;
        }
        // on precharge la prochaine pendant qu'on admire celle-ci
        this.charger(DESTINATIONS[this.index]).catch(function () {});
        this.actuelle = dest;
        return dest;
    }

    afficher(dest) {
        this.panneau.style.display = 'block';
        if (!this.carte) {
            this.carte = L.map(this.divCarte, { zoomControl: false, attributionControl: false });
            L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18 }).addTo(this.carte);
            this.calque = L.layerGroup().addTo(this.carte);
        }
        this.carte.invalidateSize();
        this.calque.clearLayers();
        const trajet = grandCercle(this.maison, dest, 64);
        L.polyline(trajet, { color: '#7ee787', weight: 3, dashArray: '8 8' }).addTo(this.calque);
        L.circleMarker([this.maison.lat, this.maison.lon], { radius: 6, color: '#fff', fillColor: '#2d6cdf', fillOpacity: 1 }).addTo(this.calque);
        L.circleMarker([dest.lat, dest.lon], { radius: 7, color: '#fff', fillColor: '#ff3355', fillOpacity: 1 }).addTo(this.calque);
        this.carte.fitBounds(L.latLngBounds(trajet), { padding: [18, 18] });
        const km = Math.round(distanceKm(this.maison, dest));
        this.divTexte.innerHTML = '🌍 <b>' + dest.titre + '</b><br>' + km.toLocaleString('fr-FR') + ' km depuis ' + this.maison.nom +
            '<br><small>' + dest.description + '</small>';
    }

    cacher() {
        this.panneau.style.display = 'none';
        this.actuelle = null;
    }
}
