'use strict';

const years = [2010, 2015, 2020];
const annualColors = ['#f7fbff', '#c8dcf0', '#73b2d8', '#2979b9', '#08306b'];
const changeColors = ['#b2cdc9', '#78c5b9', '#3c8d81', '#015548'];
const noDataColor = '#e6eae7';
const maps = {
    '2010': { field: 'GRP_per_capita_2010', breaks: [55995.7, 166028.8, 272576.5, 403658.5] },
    '2015': { field: 'GRP_per_capita_2015', breaks: [261560.4, 477951.3, 1248443.5, 3450828.8] },
    '2020': { field: 'GRP_per_capita_2020', breaks: [349774.4, 658311.7, 1164918.2, 2495513.7] },
    '2015_2010': { field: '2015_2010', breaks: [63.784851548, 85.511943115, 111.076839973], period: '2010–2015' },
    '2015_2020': { field: '2015_2020', breaks: [20, 40, 80], period: '2015–2020' },
};

const periodSelect = document.querySelector('#period');
const card = document.querySelector('#region-card');
const regionName = document.querySelector('#region-name');
const symbols = document.querySelector('#symbols');
const closeButton = document.querySelector('#close-card');
const area = document.querySelector('#area');
const change = document.querySelector('#change');
const legendTitle = document.querySelector('#legend-title');
const legendItems = document.querySelector('#legend-items');
const grpCells = document.querySelectorAll('.grp td');
const populationCells = document.querySelectorAll('.population td');
const integer = new Intl.NumberFormat('ru', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('ru', { maximumFractionDigits: 2 });
let selected = maps[periodSelect.value];
let hoveredLayer;
let pinnedLayer;
let displayedRegion;

const map = L.map('map', {
    crs: L.CRS.Simple,
    minZoom: -8,
    maxZoom: 2,
    zoomSnap: 0.25,
    zoomDelta: 0.5,
    attributionControl: false,
    zoomControl: false,
});
L.control.attribution({ prefix: '<a href="https://leafletjs.com/">Leaflet</a>' }).addTo(map);
L.control.zoom({ zoomInTitle: 'Приблизить', zoomOutTitle: 'Отдалить' }).addTo(map);

function regionStyle(feature) {
    const value = feature.properties[selected.field];
    const colors = selected.period ? changeColors : annualColors;
    const index = selected.breaks.findIndex(limit => value <= limit);
    return {
        color: '#253a4a',
        weight: 0.8,
        fillOpacity: 1,
        fillColor: Number.isFinite(value) ? colors[index < 0 ? colors.length - 1 : index] : noDataColor,
    };
}

function focusRegion() {
    const layer = pinnedLayer || hoveredLayer;
    card.hidden = !layer;
    closeButton.hidden = !pinnedLayer;
    if (!layer) return;

    layer.setStyle({ color: '#10293e', weight: 2.2 });
    const properties = layer.feature.properties;
    if (displayedRegion !== properties) {
        displayedRegion = properties;
        regionName.textContent = properties.name_local;
        symbols.replaceChildren();
        for (const [field, label] of [['flag_url', 'Флаг'], ['coat_url', 'Герб']]) {
            const url = properties[field];
            const original = url.replace('://thumb.wikimedia.org/', '://upload.wikimedia.org/')
                .replace(/\/thumb\/(.+)\/\d+px-[^/]+$/, '/$1');
            const image = new Image();
            image.alt = label;
            image.referrerPolicy = 'no-referrer';
            image.addEventListener('error', () => {
                if (url !== original && image.src === url) {
                    image.src = original;
                } else {
                    image.replaceWith(document.createTextNode(`${label} недоступен`));
                }
            });
            image.src = url;
            symbols.append(image);
        }

        years.forEach((year, index) => {
            const grp = properties[`GRP_per_capita_${year}`];
            const population = properties[`population_total_${year}`];
            grpCells[index].textContent = grp == null ? '—' : integer.format(grp);
            populationCells[index].textContent = population == null ? '—' : decimal.format(population);
        });
        const land = properties.total_land_area;
        area.textContent = land == null ? 'Площадь: нет данных' : `Площадь: ${integer.format(land)} км²`;
    }

    change.hidden = !selected.period;
    if (selected.period) {
        const value = properties[selected.field];
        change.textContent = `Изменение за ${selected.period}: ${value == null ? 'нет данных' : `${decimal.format(value)} %`}`;
    }
}

const regions = L.geoJSON(regionData, {
    // ESRI:102025 from QGIS is planar. Leaflet uses kilometers here for its zoom scale.
    coordsToLatLng: ([x, y]) => L.latLng(y / 1000, x / 1000),
    style: regionStyle,
    onEachFeature(feature, layer) {
        layer.options.bubblingMouseEvents = false;
        layer.on({
            mouseover() {
                hoveredLayer = layer;
                focusRegion();
            },
            mouseout() {
                if (hoveredLayer === layer) hoveredLayer = null;
                if (pinnedLayer !== layer) regions.resetStyle(layer);
                focusRegion();
            },
            click() {
                if (pinnedLayer) regions.resetStyle(pinnedLayer);
                pinnedLayer = layer;
                focusRegion();
            },
        });
    },
}).addTo(map);

function clearCard() {
    if (pinnedLayer) regions.resetStyle(pinnedLayer);
    if (hoveredLayer) regions.resetStyle(hoveredLayer);
    pinnedLayer = null;
    hoveredLayer = null;
    focusRegion();
}

function updateMap() {
    selected = maps[periodSelect.value];
    regions.setStyle(regionStyle);
    focusRegion();
    const colors = selected.period ? changeColors : annualColors;
    legendTitle.textContent = selected.period
        ? `Изменение ВРП на душу, ${selected.period} (%)`
        : `ВРП на душу населения, ${periodSelect.value} (₽)`;

    const limits = selected.breaks.map(limit => decimal.format(limit));
    const labels = limits.map((limit, index) => index === 0 ? `до ${limit}` : `${limits[index - 1]} – ${limit}`);
    labels.push(`свыше ${limits.at(-1)}`, 'Нет данных');
    legendItems.replaceChildren(...labels.map((label, index) => {
        const item = document.createElement('li');
        const swatch = document.createElement('span');
        swatch.className = 'swatch';
        swatch.style.backgroundColor = colors[index] || noDataColor;
        item.append(swatch, label);
        return item;
    }));
}

const bounds = regions.getBounds();
let overview;

function fitOverview() {
    map.invalidateSize();
    map.fitBounds(bounds, { padding: [14, 14], animate: false });
    overview = { zoom: map.getZoom(), center: map.getCenter() };
}

periodSelect.addEventListener('change', updateMap);
document.querySelector('#reset-view').addEventListener('click', () => {
    clearCard();
    fitOverview();
});
closeButton.addEventListener('click', clearCard);
map.on('click', clearCard);
document.addEventListener('keydown', event => {
    if (event.key === 'Escape') clearCard();
});
updateMap();
fitOverview();
new ResizeObserver(() => {
    const zoom = map.getZoom();
    const distance = map.project(map.getCenter()).distanceTo(map.project(overview.center));
    if (zoom === overview.zoom && distance <= 1) {
        fitOverview();
    } else {
        map.invalidateSize();
    }
}).observe(map.getContainer());
