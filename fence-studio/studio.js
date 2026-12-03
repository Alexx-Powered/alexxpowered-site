// studio.js
import config from "./config.js";

// geo.js
var GENERAL_MAX_VERTICES = 1e3;
var DEVICE_MAX_VERTICES = 16;
var DEVICE_MAX_JSON_BYTES = 3072;
var DEVICE_MAX_SPAN = 2;
var EARTH_RADIUS_METERS = 63710088e-1;
var DEG_TO_RAD = Math.PI / 180;
var utf8 = new TextEncoder();
function readPoint(point) {
  if (!Array.isArray(point) || point.length !== 2 || !Number.isFinite(point[0]) || !Number.isFinite(point[1]) || point[0] < -180 || point[0] > 180 || point[1] < -90 || point[1] > 90) {
    throw new Error("\u5750\u6807\u5FC5\u987B\u662F\u6709\u6548\u7684 WGS84 [\u7ECF\u5EA6, \u7EAC\u5EA6]\uFF0C\u7ECF\u5EA6 \u2212180\uFF5E180\uFF0C\u7EAC\u5EA6 \u221290\uFF5E90\u3002");
  }
  return [point[0], point[1]];
}
function roundCoordinate(value, decimals) {
  const rounded = Number(value.toFixed(decimals));
  return Object.is(rounded, -0) ? 0 : rounded;
}
function readName(name, fallback, maxBytes = Infinity) {
  if (name !== void 0 && name !== null && typeof name !== "string") {
    throw new Error("\u540D\u79F0\u5FC5\u987B\u662F\u6587\u672C\u3002");
  }
  const trimmed = name?.trim() || fallback;
  if (!trimmed) throw new Error("\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A\u3002");
  if (utf8.encode(trimmed).byteLength > maxBytes) {
    throw new Error(`\u540D\u79F0\u6700\u591A ${maxBytes} \u4E2A UTF-8 \u5B57\u8282\u3002`);
  }
  return trimmed;
}
var samePoint = (a, b) => a[0] === b[0] && a[1] === b[1];
function signedArea(points) {
  const [originLng, originLat] = points[0];
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += (a[0] - originLng) * (b[1] - originLat) - (b[0] - originLng) * (a[1] - originLat);
  }
  return area / 2;
}
function orient(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}
function onSegment(p, q, r, epsilon = 1e-14) {
  return r[0] >= Math.min(p[0], q[0]) - epsilon && r[0] <= Math.max(p[0], q[0]) + epsilon && r[1] >= Math.min(p[1], q[1]) - epsilon && r[1] <= Math.max(p[1], q[1]) + epsilon;
}
function intersects(a, b, c, d) {
  const epsilon = 1e-14;
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (Math.abs(o1) < epsilon && onSegment(a, b, c)) return true;
  if (Math.abs(o2) < epsilon && onSegment(a, b, d)) return true;
  if (Math.abs(o3) < epsilon && onSegment(c, d, a)) return true;
  if (Math.abs(o4) < epsilon && onSegment(c, d, b)) return true;
  const opposite = (left, right) => left < -epsilon && right > epsilon || left > epsilon && right < -epsilon;
  return opposite(o1, o2) && opposite(o3, o4);
}
function validateSimpleRing(ring) {
  if (ring.length < 3) throw new Error("\u56F4\u680F\u81F3\u5C11\u9700\u8981 3 \u4E2A\u4E0D\u540C\u7684\u9876\u70B9\u3002");
  if (ring.length > GENERAL_MAX_VERTICES) {
    throw new Error(`\u901A\u7528\u56F4\u680F\u6700\u591A\u652F\u6301 ${GENERAL_MAX_VERTICES} \u4E2A\u9876\u70B9\u3002`);
  }
  for (let i = 0; i < ring.length; i += 1) {
    const nextI = (i + 1) % ring.length;
    if (Math.abs(ring[i][0] - ring[nextI][0]) > 180) {
      throw new Error("\u6682\u4E0D\u652F\u6301\u8DE8\u8D8A\u56FD\u9645\u65E5\u671F\u53D8\u66F4\u7EBF\u7684\u56F4\u680F\u3002");
    }
    for (let j = i + 1; j < ring.length; j += 1) {
      const nextJ = (j + 1) % ring.length;
      if (j === i + 1 || i === 0 && j === ring.length - 1) continue;
      if (intersects(ring[i], ring[nextI], ring[j], ring[nextJ])) {
        throw new Error("\u56F4\u680F\u8FB9\u754C\u76F8\u4EA4\u6216\u91CD\u53E0\uFF0C\u8BF7\u8C03\u6574\u9876\u70B9\u3002");
      }
    }
  }
  if (Math.abs(signedArea(ring)) < 1e-12) {
    throw new Error("\u56F4\u680F\u9762\u79EF\u4E3A\u96F6\u6216\u8FC7\u5C0F\uFF0C\u8BF7\u8C03\u6574\u9876\u70B9\u3002");
  }
}
function generalRing(points) {
  if (!Array.isArray(points)) throw new Error("\u56F4\u680F\u9876\u70B9\u5FC5\u987B\u662F\u6570\u7EC4\u3002");
  const rounded = points.map((point) => readPoint(point).map((value) => roundCoordinate(value, 7)));
  const ring = rounded.filter((point, index) => index === 0 || !samePoint(point, rounded[index - 1]));
  if (ring.length > 1 && samePoint(ring[0], ring[ring.length - 1])) ring.pop();
  validateSimpleRing(ring);
  return ring;
}
function toMicrodegrees(value) {
  const scaled = Math.abs(value) * 1e6;
  return Math.sign(value) * Math.floor(scaled + 0.5);
}
function exactOrient(a, b, c) {
  const abLng = BigInt(b[0] - a[0]);
  const abLat = BigInt(b[1] - a[1]);
  const acLng = BigInt(c[0] - a[0]);
  const acLat = BigInt(c[1] - a[1]);
  return abLng * acLat - abLat * acLng;
}
function exactOnSegment(p, q, r) {
  return r[0] >= Math.min(p[0], q[0]) && r[0] <= Math.max(p[0], q[0]) && r[1] >= Math.min(p[1], q[1]) && r[1] <= Math.max(p[1], q[1]);
}
function exactSegmentsIntersect(a, b, c, d) {
  const o1 = exactOrient(a, b, c);
  const o2 = exactOrient(a, b, d);
  const o3 = exactOrient(c, d, a);
  const o4 = exactOrient(c, d, b);
  if (o1 === 0n && exactOnSegment(a, b, c)) return true;
  if (o2 === 0n && exactOnSegment(a, b, d)) return true;
  if (o3 === 0n && exactOnSegment(c, d, a)) return true;
  if (o4 === 0n && exactOnSegment(c, d, b)) return true;
  const opposite = (left, right) => left < 0n && right > 0n || left > 0n && right < 0n;
  return opposite(o1, o2) && opposite(o3, o4);
}
function exactDoubleArea(ring) {
  let area = 0n;
  for (let i = 0; i < ring.length; i += 1) {
    const next = (i + 1) % ring.length;
    area += BigInt(ring[i][0]) * BigInt(ring[next][1]) - BigInt(ring[next][0]) * BigInt(ring[i][1]);
  }
  return area;
}
function deviceRing(points) {
  if (!Array.isArray(points)) throw new Error("\u56F4\u680F\u9876\u70B9\u5FC5\u987B\u662F\u6570\u7EC4\u3002");
  const source = points.map(readPoint);
  if (source.length > 1 && samePoint(source[0], source[source.length - 1])) source.pop();
  if (source.length < 3 || source.length > DEVICE_MAX_VERTICES) {
    throw new Error(`\u8BBE\u5907\u56F4\u680F\u9700\u8981 3\uFF5E${DEVICE_MAX_VERTICES} \u4E2A\u4E0D\u540C\u9876\u70B9\uFF1B\u5F53\u524D\u4E3A ${source.length} \u4E2A\u3002`);
  }
  const exported = source.map((point) => point.map((value) => roundCoordinate(value, 7)));
  const microdegrees = exported.map((point) => point.map(toMicrodegrees));
  const unique = new Set(microdegrees.map((point) => `${point[0]},${point[1]}`));
  if (unique.size !== microdegrees.length) {
    throw new Error("\u56F4\u680F\u9876\u70B9\u91CD\u590D\u6216\u7CBE\u5EA6\u53D6\u6574\u540E\u91CD\u5408\uFF0C\u8BF7\u8C03\u6574\u9876\u70B9\u3002");
  }
  const longitudes = microdegrees.map((point) => point[0]);
  const latitudes = microdegrees.map((point) => point[1]);
  const exportedLongitudes = exported.map((point) => point[0]);
  const exportedLatitudes = exported.map((point) => point[1]);
  const longitudeSpan = Math.max(...longitudes) - Math.min(...longitudes);
  const latitudeSpan = Math.max(...latitudes) - Math.min(...latitudes);
  const exportedLongitudeSpan = Math.max(...exportedLongitudes) - Math.min(...exportedLongitudes);
  const exportedLatitudeSpan = Math.max(...exportedLatitudes) - Math.min(...exportedLatitudes);
  if (longitudeSpan === 0 || latitudeSpan === 0) throw new Error("\u56F4\u680F\u5FC5\u987B\u6709\u9762\u79EF\u3002");
  if (exportedLongitudeSpan > DEVICE_MAX_SPAN || exportedLatitudeSpan > DEVICE_MAX_SPAN) {
    throw new Error("\u8BBE\u5907\u524D\u7AEF\u8981\u6C42\u56F4\u680F\u7684\u7ECF\u5EA6\u548C\u7EAC\u5EA6\u8DE8\u5EA6\u90FD\u4E0D\u80FD\u8D85\u8FC7 2\xB0\u3002");
  }
  if (longitudeSpan > DEVICE_MAX_SPAN * 1e6 || latitudeSpan > DEVICE_MAX_SPAN * 1e6) {
    throw new Error("\u8BBE\u5907\u56F4\u680F\u7684\u7ECF\u5EA6\u548C\u7EAC\u5EA6\u8DE8\u5EA6\u90FD\u4E0D\u80FD\u8D85\u8FC7 2\xB0\u3002");
  }
  const area = exactDoubleArea(microdegrees);
  if (area === 0n) throw new Error("\u56F4\u680F\u9762\u79EF\u4E3A\u96F6\uFF0C\u8BF7\u8C03\u6574\u9876\u70B9\u3002");
  for (let i = 0; i < microdegrees.length; i += 1) {
    const nextI = (i + 1) % microdegrees.length;
    for (let j = i + 1; j < microdegrees.length; j += 1) {
      const nextJ = (j + 1) % microdegrees.length;
      if (j === i + 1 || i === 0 && j === microdegrees.length - 1) continue;
      if (exactSegmentsIntersect(microdegrees[i], microdegrees[nextI], microdegrees[j], microdegrees[nextJ])) {
        throw new Error("\u56F4\u680F\u8FB9\u754C\u76F8\u4EA4\u6216\u91CD\u53E0\uFF0C\u8BBE\u5907\u65E0\u6CD5\u63A5\u53D7\u8BE5\u591A\u8FB9\u5F62\u3002");
      }
    }
  }
  if (area < 0n) exported.reverse();
  return exported;
}
function makeFeature(name, geometry, source) {
  return {
    type: "Feature",
    properties: {
      name,
      enabled: true,
      coordinateSystem: "WGS84",
      source,
      mapProvider: "OpenStreetMap"
    },
    geometry
  };
}
function assertDevicePayloadSize(feature) {
  if (utf8.encode(JSON.stringify(feature)).byteLength > DEVICE_MAX_JSON_BYTES) {
    throw new Error(`\u8BBE\u5907 GeoJSON \u5FC5\u987B\u4E0D\u8D85\u8FC7 ${DEVICE_MAX_JSON_BYTES} \u5B57\u8282\uFF1B\u8BF7\u7F29\u77ED\u540D\u79F0\u6216\u7CBE\u7B80\u56F4\u680F\u3002`);
  }
}
function makeGeneralFence(points, name = "\u672A\u547D\u540D\u56F4\u680F") {
  const ring = generalRing(points);
  const label = readName(name, "\u672A\u547D\u540D\u56F4\u680F");
  if (signedArea(ring) < 0) ring.reverse();
  const area = Math.round(areaSquareMeters(ring) * 100) / 100;
  ring.push([...ring[0]]);
  const feature = makeFeature(label, { type: "Polygon", coordinates: [ring] }, "manual-drawing");
  feature.properties.areaSquareMeters = area;
  return feature;
}
function makeFence(points, name = "\u56F4\u680F") {
  const ring = deviceRing(points);
  const label = readName(name, "\u56F4\u680F", 128);
  const area = Math.round(areaSquareMeters(ring) * 100) / 100;
  ring.push([...ring[0]]);
  const feature = makeFeature(label, { type: "Polygon", coordinates: [ring] }, "manual-drawing");
  feature.properties.areaSquareMeters = area;
  assertDevicePayloadSize(feature);
  return feature;
}
function makeTarget(point, name = "Target") {
  const position = readPoint(point).map((value) => roundCoordinate(value, 7));
  const label = readName(name, "Target", 128);
  const feature = makeFeature(label, { type: "Point", coordinates: position }, "manual-placement");
  feature.properties.role = "Target";
  assertDevicePayloadSize(feature);
  return feature;
}
function areaSquareMeters(points) {
  if (!Array.isArray(points)) throw new Error("\u56F4\u680F\u9876\u70B9\u5FC5\u987B\u662F\u6570\u7EC4\u3002");
  const ring = points.map(readPoint);
  if (ring.length > 1 && samePoint(ring[0], ring[ring.length - 1])) ring.pop();
  if (ring.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    sum += (b[0] - a[0]) * DEG_TO_RAD * (2 + Math.sin(a[1] * DEG_TO_RAD) + Math.sin(b[1] * DEG_TO_RAD));
  }
  return Math.abs(sum) * EARTH_RADIUS_METERS * EARTH_RADIUS_METERS / 2;
}

// styles.js
var STYLE_NAMES = Object.freeze({
  positron: "\u7D20\u63CF\u7070",
  liberty: "\u516C\u56ED\u7EFF",
  bright: "\u660E\u4EAE\u8857\u9053",
  fiord: "\u5CE1\u6E7E\u84DD",
  dark: "\u5348\u591C\u9ED1"
});
var STYLE_IDS = Object.keys(STYLE_NAMES);
var DEFAULT_STYLE = "liberty";

// basemap.js
var STYLE_ID_SET = new Set(STYLE_IDS);
var openFreeMapStyleUrl = (styleId) => `https://tiles.openfreemap.org/styles/${styleId}`;
var OPENFREEMAP_STYLE = openFreeMapStyleUrl(DEFAULT_STYLE);
var OPENFREEMAP_ATTRIBUTION = '&copy; <a href="https://openfreemap.org/">OpenFreeMap</a> &copy; <a href="https://openmaptiles.org/">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';
var OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
var OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';
function detectWebGL2() {
  try {
    const canvas = globalThis.document?.createElement?.("canvas");
    const context = canvas?.getContext?.("webgl2");
    if (!context) return false;
    context.getExtension?.("WEBGL_lose_context")?.loseContext?.();
    return true;
  } catch {
    return false;
  }
}
function globalModules() {
  const root = globalThis.window;
  const maplibre = root?.maplibregl;
  const adapter = root?.MaplibreGLLeaflet;
  if (!maplibre || !adapter?.maplibreGL) {
    throw new Error("MapLibre browser scripts are unavailable.");
  }
  return {
    maplibre,
    maplibreGL: adapter.maplibreGL
  };
}
var BasemapController = class {
  constructor(map, {
    L = globalThis.window?.L,
    onMessage = () => {
    },
    onStyleState = () => {
    },
    styleId = DEFAULT_STYLE,
    loadModules = globalModules,
    canUseWebGL2 = detectWebGL2,
    workerUrl = new URL("./vendor/maplibre-gl-worker.mjs", import.meta.url).href,
    startupTimeoutMs = 12e3,
    errorWindowMs = 5e3,
    errorThreshold = 3
  } = {}) {
    if (!map || !L) throw new Error("BasemapController requires a Leaflet map and window.L.");
    this.map = map;
    this.L = L;
    this.onMessage = typeof onMessage === "function" ? onMessage : () => {
    };
    this.onStyleState = typeof onStyleState === "function" ? onStyleState : () => {
    };
    this.styleId = STYLE_ID_SET.has(styleId) ? styleId : DEFAULT_STYLE;
    this.loadModules = loadModules;
    this.canUseWebGL2 = canUseWebGL2;
    this.workerUrl = workerUrl;
    this.startupTimeoutMs = startupTimeoutMs;
    this.errorWindowMs = errorWindowMs;
    this.errorThreshold = errorThreshold;
    this.state = null;
    this.glLayer = null;
    this.glMap = null;
    this.osmLayer = null;
    this.modules = null;
    this._destroyed = false;
    this._starting = false;
    this._webglUnavailable = false;
    this._hasVectorCredit = false;
    this._styleRequestId = 0;
    this._reportedStyleId = null;
    this._notified = /* @__PURE__ */ new Set();
    this._glErrors = [];
    this._startupTimer = null;
    this._readyResolve = null;
    this.ready = new Promise((resolve) => {
      this._readyResolve = resolve;
    });
    this._setState("loading");
    void this._start();
  }
  async _start() {
    if (this._starting || this._destroyed) return;
    this._starting = true;
    try {
      if (!this.canUseWebGL2()) {
        this._webglUnavailable = true;
        this._useOsm("WebGL2 is unavailable in this browser.");
        return;
      }
      this._armStyleTimeout();
      const modules = this.modules || await this.loadModules();
      this.modules = modules;
      if (this._destroyed || this.state !== "loading") return;
      const { maplibre, maplibreGL } = modules || {};
      if (!maplibre || typeof maplibreGL !== "function") {
        throw new Error("MapLibre browser scripts are unavailable.");
      }
      if (typeof maplibre.setWorkerUrl === "function") {
        maplibre.setWorkerUrl(this.workerUrl);
      }
      this.glLayer = maplibreGL({
        style: openFreeMapStyleUrl(this.styleId),
        maxZoom: 19,
        attributionControl: false
      });
      this.glLayer.addTo(this.map);
      this.glMap = this.glLayer.getMaplibreMap?.();
      if (!this.glMap?.on) throw new Error("MapLibre did not create a WebGL map.");
      this._onStyleLoad = (event) => {
        if (this._isStaleStyleEvent(event)) return;
        this._preferChineseLabels();
        this._markLoaded();
      };
      this._onError = (event) => this._recordGlError(event);
      this.glMap.on("style.load", this._onStyleLoad);
      this.glMap.on("error", this._onError);
      if (this.glMap.isStyleLoaded?.()) {
        this._onStyleLoad({ style: this.glMap.style });
      }
    } catch (error) {
      this._useOsm(error?.message || "OpenFreeMap could not be initialized.");
    } finally {
      this._starting = false;
      this._resolveReady();
    }
  }
  _armStyleTimeout() {
    clearTimeout(this._startupTimer);
    const requestId = this._styleRequestId;
    this._startupTimer = setTimeout(() => {
      if (!this._destroyed && this.state === "loading" && requestId === this._styleRequestId) {
        this._useOsm("OpenFreeMap did not finish loading.");
      }
    }, this.startupTimeoutMs);
  }
  _isStaleStyleEvent(event) {
    return Boolean(event?.style && this.glMap?.style && event.style !== this.glMap.style);
  }
  _markLoaded() {
    if (this._destroyed || this.state === "osm" || this.state === "error") return;
    clearTimeout(this._startupTimer);
    this._startupTimer = null;
    if (!this._hasVectorCredit) {
      this.map.attributionControl?.addAttribution?.(OPENFREEMAP_ATTRIBUTION);
      this._hasVectorCredit = true;
    }
    this._removeOsmLayer();
    this._setState("openfreemap");
  }
  _preferChineseLabels() {
    const styleLayers = this.glMap?.getStyle?.()?.layers || [];
    for (const layer of styleLayers) {
      if (layer.type !== "symbol") continue;
      const field = layer.layout?.["text-field"];
      if (field === void 0) continue;
      const encoded = JSON.stringify(field);
      if (!/name(?::[a-z0-9-]+)?/i.test(encoded || "")) continue;
      try {
        this.glMap.setLayoutProperty(layer.id, "text-field", [
          "coalesce",
          ["get", "name:zh"],
          ["get", "name:zh-Hans"],
          field
        ]);
      } catch {
      }
    }
  }
  _recordGlError(event) {
    if (this._destroyed || this.state === "osm") return;
    if (this._isStaleStyleEvent(event)) return;
    const error = event?.error || event;
    if (/webgl.*context|context.*lost/i.test(String(error?.message || error))) {
      this._useOsm("WebGL context was lost.");
      return;
    }
    const now = Date.now();
    this._glErrors = this._glErrors.filter((time) => now - time <= this.errorWindowMs);
    this._glErrors.push(now);
    if (this._glErrors.length >= this.errorThreshold) {
      this._useOsm("OpenFreeMap returned repeated tile or style errors.");
    }
  }
  _removeGlLayer() {
    clearTimeout(this._startupTimer);
    this._startupTimer = null;
    if (this.glMap && this._onStyleLoad) this.glMap.off?.("style.load", this._onStyleLoad);
    if (this.glMap && this._onError) this.glMap.off?.("error", this._onError);
    if (this._hasVectorCredit) {
      this.map.attributionControl?.removeAttribution?.(OPENFREEMAP_ATTRIBUTION);
      this._hasVectorCredit = false;
    }
    if (this.glLayer) {
      let glMap;
      try {
        glMap = this.glMap || this.glLayer.getMaplibreMap?.();
      } catch {
      }
      let removed = false;
      if (glMap) {
        try {
          this.glLayer.remove?.();
          removed = !this.map.hasLayer?.(this.glLayer);
        } catch {
        }
      }
      if (!removed) this._detachFailedGlLayer(this.glLayer);
    }
    this.glLayer = null;
    this.glMap = null;
  }
  _removeOsmLayer() {
    if (!this.osmLayer) return;
    this.osmLayer.off?.("tileerror", this._onOsmTileError);
    try {
      this.osmLayer.remove?.();
    } catch {
    }
    try {
      this.map.removeLayer?.(this.osmLayer);
    } catch {
    }
    this.osmLayer = null;
  }
  _detachFailedGlLayer(layer) {
    const originalOnRemove = layer.onRemove;
    const container = layer._container;
    layer.onRemove = function() {
    };
    try {
      this.map.removeLayer?.(layer);
    } catch {
      const events = layer.getEvents?.();
      if (events) this.map.off?.(events, layer);
      const id = layer._leaflet_id ?? this.L.Util?.stamp?.(layer);
      if (id !== void 0) delete this.map._layers?.[id];
      if (layer._map === this.map) layer._map = null;
    } finally {
      layer.onRemove = originalOnRemove;
      if (container?.parentNode) {
        try {
          container.parentNode.removeChild(container);
        } catch {
        }
      }
    }
  }
  _useOsm(reason) {
    if (this._destroyed || this.state === "osm" || this.state === "error") return;
    this._removeGlLayer();
    try {
      if (!this.osmLayer) {
        const layer = this.L.tileLayer(OSM_TILES, {
          attribution: OSM_ATTRIBUTION,
          maxZoom: 19,
          updateWhenIdle: true,
          keepBuffer: 2
        });
        this._onOsmTileError = () => this._notifyOnce("osm-tile", "\u6807\u51C6\u5730\u56FE\u74E6\u7247\u6682\u65F6\u65E0\u6CD5\u52A0\u8F7D\uFF1B\u4ECD\u53EF\u7EE7\u7EED\u7ED8\u5236\u3001\u7F16\u8F91\u548C\u653E\u7F6E\u5750\u6807\u3002");
        layer.on("tileerror", this._onOsmTileError);
        layer.addTo(this.map);
        this.osmLayer = layer;
      }
      this._setState("osm");
      this._notifyOnce("openfreemap", "\u77E2\u91CF\u5E95\u56FE\u6682\u4E0D\u53EF\u7528\uFF0C\u5DF2\u5207\u6362\u5230\u6807\u51C6\u5730\u56FE\uFF1B\u5730\u56FE\u7F16\u8F91\u4ECD\u53EF\u7EE7\u7EED\u3002");
    } catch (error) {
      this._setState("error");
      this._notifyOnce("basemap", "\u5730\u56FE\u5E95\u56FE\u521D\u59CB\u5316\u5931\u8D25\uFF1B\u4ECD\u53EF\u7EE7\u7EED\u7F16\u8F91\u548C\u5BFC\u51FA\u5750\u6807\u3002");
    } finally {
      this._resolveReady();
    }
  }
  _setState(state2) {
    const changed = this.state !== state2 || this._reportedStyleId !== this.styleId;
    this.state = state2;
    if (!changed) return;
    this._reportedStyleId = this.styleId;
    try {
      this.onStyleState({ styleId: this.styleId, state: state2 });
    } catch {
    }
  }
  setStyle(id) {
    if (this._destroyed || !STYLE_ID_SET.has(id)) return false;
    if (id === this.styleId && this.state !== "osm" && this.state !== "error") return true;
    this.styleId = id;
    this._styleRequestId++;
    this._glErrors = [];
    if (!this.glMap) {
      if (this._webglUnavailable) {
        this._setState(this.state || "osm");
        return true;
      }
      this._setState("loading");
      this._armStyleTimeout();
      void this._start();
      return true;
    }
    this._setState("loading");
    this._armStyleTimeout();
    try {
      if (typeof this.glMap.setStyle !== "function") throw new Error("MapLibre cannot change styles.");
      this.glMap.setStyle(openFreeMapStyleUrl(id), { diff: false });
    } catch (error) {
      this._useOsm(error?.message || "OpenFreeMap style could not be changed.");
    }
    return true;
  }
  _notifyOnce(key, message) {
    if (this._notified.has(key)) return;
    this._notified.add(key);
    this.onMessage(message);
  }
  _resolveReady() {
    this._readyResolve?.(this.state);
    this._readyResolve = null;
  }
  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    clearTimeout(this._startupTimer);
    this._startupTimer = null;
    this._removeGlLayer();
    this._removeOsmLayer();
    this._resolveReady();
  }
};
var basemapUrls = Object.freeze({
  openFreeMapStyle: OPENFREEMAP_STYLE,
  openFreeMapStyles: Object.freeze(Object.fromEntries(STYLE_IDS.map((id) => [id, openFreeMapStyleUrl(id)]))),
  openFreeMapAttribution: OPENFREEMAP_ATTRIBUTION,
  osmTiles: OSM_TILES,
  osmAttribution: OSM_ATTRIBUTION
});

// map.js
var MAX_VERTICES = 1e3;
var clonePoint = (point) => point == null ? null : [point[0], point[1]];
var clonePoints = (points) => points.map((point) => [point[0], point[1]]);
var toLatLng = (point) => [point[1], point[0]];
function readMapPoint(point) {
  if (!Array.isArray(point) || point.length !== 2 || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) {
    throw new Error("\u5750\u6807\u5FC5\u987B\u662F\u6709\u9650\u7684 WGS84 [\u7ECF\u5EA6, \u7EAC\u5EA6]\u3002");
  }
  return makeTarget(point).geometry.coordinates;
}
var StudioMap = class {
  constructor(el, onChange = () => {
  }, onMessage = () => {
  }, { basemapOptions: basemapOptions2 = {}, onTargetSelect } = {}) {
    const L = globalThis.window?.L;
    if (!L) throw new Error("Leaflet 1.9 must be loaded as window.L before creating StudioMap.");
    if (typeof el === "string") el = globalThis.document?.querySelector(el);
    if (!el) throw new Error("StudioMap needs a map container element.");
    this.L = L;
    this.el = el;
    this.onChange = typeof onChange === "function" ? onChange : () => {
    };
    this.onMessage = typeof onMessage === "function" ? onMessage : () => {
    };
    this.onTargetSelect = onTargetSelect;
    this.mode = "idle";
    this.points = [];
    this.target = null;
    this.draftPoints = [];
    this.transaction = null;
    this.undoStack = [];
    this._doubleClickWasEnabled = false;
    this.map = L.map(el, { zoomControl: true, attributionControl: true, preferCanvas: false });
    this.map.setView([39.9802, 116.3414], 16);
    this.basemap = new BasemapController(this.map, {
      L,
      onMessage: (message) => this._message(message),
      ...basemapOptions2
    });
    if (L.control?.scale) L.control.scale({ imperial: false }).addTo(this.map);
    this.committedLayer = L.layerGroup().addTo(this.map);
    this.draftLayer = L.layerGroup().addTo(this.map);
    this.editLayer = L.layerGroup().addTo(this.map);
    this.targetLayer = L.layerGroup().addTo(this.map);
    this._mapClick = (event) => this._handleMapClick(event);
    this._mapDoubleClick = (event) => this._handleMapDoubleClick(event);
    this._keyDown = (event) => this._handleKeyDown(event);
    this.map.on("click", this._mapClick);
    this.map.on("dblclick", this._mapDoubleClick);
    this.el.addEventListener?.("keydown", this._keyDown);
    this._renderAll();
    this._emit();
  }
  draw() {
    this._leaveCurrentMode();
    this.transaction = this._capture();
    this.draftPoints = [];
    this.undoStack = [];
    this.mode = "drawing";
    this._setDoubleClickZoom(false);
    this._renderDraft();
    this._renderTarget();
    this._emit();
    this._message("\u7ED8\u5236\u4E2D\uFF1A\u4F9D\u6B21\u70B9\u51FB\u8FB9\u754C\u9876\u70B9\uFF0C\u6309 Enter \u6216\u70B9\u51FB\u201C\u5B8C\u6210\u201D\u95ED\u5408\u3002");
    return true;
  }
  edit() {
    this._leaveCurrentMode();
    if (this.points.length < 3) {
      this._message("\u5F53\u524D\u6CA1\u6709\u53EF\u7F16\u8F91\u7684\u56F4\u680F\uFF0C\u8BF7\u5148\u7ED8\u5236\u56F4\u680F\u3002");
      return false;
    }
    this.transaction = this._capture();
    this.undoStack = [];
    this.mode = "editing";
    this._renderAll();
    this._emit();
    this._message("\u7F16\u8F91\u4E2D\uFF1A\u62D6\u52A8\u5B9E\u5FC3\u9876\u70B9\u8C03\u6574\u8FB9\u754C\uFF0C\u62D6\u52A8\u8FB9\u4E2D\u95F4\u7684\u201C+\u201D\u53EF\u63D2\u5165\u9876\u70B9\u3002");
    return true;
  }
  place() {
    this._leaveCurrentMode();
    this.transaction = this._capture();
    this.mode = "placing-target";
    this._renderTarget();
    this._emit();
    return true;
  }
  finish() {
    if (this.mode !== "drawing" && this.mode !== "editing") return false;
    const candidate = this.mode === "drawing" ? this.draftPoints : this.points;
    let feature;
    try {
      feature = makeGeneralFence(candidate, "\u56F4\u680F");
    } catch (error) {
      this._message(error.message);
      return false;
    }
    this.points = feature.geometry.coordinates[0].slice(0, -1).map((point) => [...point]);
    this.draftPoints = [];
    this.mode = "idle";
    this.transaction = null;
    this.undoStack = [];
    this._setDoubleClickZoom(true);
    this._renderAll();
    this._emit();
    this._message("\u56F4\u680F\u5DF2\u5B8C\u6210\u3002");
    return true;
  }
  undo() {
    if (this.mode === "drawing") {
      if (!this.draftPoints.length) return false;
      this.draftPoints.pop();
      this._renderDraft();
      this._emit();
      return true;
    }
    if (this.mode === "editing" && this.undoStack.length) {
      this.points = this.undoStack.pop();
      this._renderAll();
      this._emit();
      return true;
    }
    this._message("\u6CA1\u6709\u53EF\u64A4\u9500\u7684\u5730\u56FE\u66F4\u6539\u3002");
    return false;
  }
  cancel() {
    if (this.mode === "idle") return false;
    this._leaveCurrentMode();
    this._renderAll();
    this._emit();
    this._message("\u5DF2\u53D6\u6D88\uFF0C\u539F\u6709\u56F4\u680F\u548C\u76EE\u6807\u70B9\u5DF2\u6062\u590D\u3002");
    return true;
  }
  clear(kind2 = "all") {
    const selected = String(kind2).toLowerCase();
    const clearsFence = ["all", "fence", "polygon", "points"].includes(selected);
    const clearsTarget = ["all", "target", "point"].includes(selected);
    if (!clearsFence && !clearsTarget) {
      this._message("clear(kind) \u652F\u6301 fence\u3001target \u6216 all\u3002");
      return false;
    }
    this._leaveCurrentMode();
    if (clearsFence) this.points = [];
    if (clearsTarget) this.target = null;
    this._renderAll();
    this._emit();
    return true;
  }
  fit(kind2 = "all", { top = 0, right = 0, bottom = 0, keepZoom = false } = {}) {
    const selected = String(kind2).toLowerCase();
    const includeFence = ["all", "fence", "polygon", "points"].includes(selected);
    const includeTarget = ["all", "target", "point"].includes(selected);
    if (!includeFence && !includeTarget) {
      this._message("fit(kind) \u652F\u6301 fence\u3001target \u6216 all\u3002");
      return false;
    }
    const fitPoints = [];
    if (includeFence) {
      const active = this.mode === "drawing" && this.draftPoints.length ? this.draftPoints : this.points;
      fitPoints.push(...active.map(toLatLng));
    }
    if (includeTarget && this.target) fitPoints.push(toLatLng(this.target));
    if (!fitPoints.length) {
      this._message("\u6CA1\u6709\u53EF\u7F29\u653E\u5230\u7684\u56F4\u680F\u6216\u76EE\u6807\u70B9\u3002");
      return false;
    }
    if (selected === "target" && keepZoom) {
      const pixel = this.map.latLngToContainerPoint(fitPoints[0]);
      const size = this.map.getSize();
      const x = Math.max(20, Math.min(pixel.x, size.x - right - 20));
      const y = Math.max(top + 44, Math.min(pixel.y, size.y - bottom - 18));
      if (pixel.x !== x || pixel.y !== y) this.map.panBy([pixel.x - x, pixel.y - y], { animate: false });
    } else if (fitPoints.length === 1 && !top && !right && !bottom) this.map.setView(fitPoints[0], 16);
    else this.map.fitBounds(this.L.latLngBounds(fitPoints), {
      paddingTopLeft: [28, 28 + top],
      paddingBottomRight: [28 + right, 28 + bottom],
      maxZoom: fitPoints.length === 1 ? 16 : 17,
      animate: false
    });
    return true;
  }
  locate(lng, lat, zoom = 16) {
    try {
      readMapPoint([lng, lat]);
    } catch (error) {
      this._message(error.message);
      return false;
    }
    if (!Number.isFinite(zoom) || zoom < 0 || zoom > 22) {
      this._message("\u5730\u56FE\u7F29\u653E\u7EA7\u522B\u5FC5\u987B\u5728 0\uFF5E22 \u4E4B\u95F4\u3002");
      return false;
    }
    this.map.setView([lat, lng], zoom);
    return true;
  }
  centerPoint() {
    const center = this.map.getCenter();
    return [center.lng, center.lat];
  }
  addPointAtCenter() {
    const point = this.centerPoint();
    if (this.mode === "placing-target") return this._placeTarget(point);
    if (this.mode === "editing") {
      this._message("\u7F16\u8F91\u6A21\u5F0F\u8BF7\u8C03\u7528 moveVertex(index, point) \u6216\u62D6\u52A8\u4E2D\u70B9\u63D2\u5165\u3002");
      return false;
    }
    if (this.mode !== "drawing") this.draw();
    return this._appendDrawPoint(point);
  }
  /** Load or replace source geometry while keeping an unspecified geometry intact. */
  setGeometry(value) {
    try {
      const base = this.mode !== "idle" && this.transaction ? this.transaction : this._capture();
      let nextPoints = base.points;
      let nextTarget = base.target;
      if (value?.type === "Feature") {
        if (Object.hasOwn(value, "crs")) throw new Error("GeoJSON \u5FC5\u987B\u4F7F\u7528 WGS84\uFF0C\u4E0D\u80FD\u5305\u542B\u65E7 crs \u5B57\u6BB5\u3002");
        if (value.properties?.coordinateSystem !== void 0 && value.properties.coordinateSystem !== "WGS84") {
          throw new Error("\u53EA\u63A5\u53D7\u5DF2\u7ECF\u8F6C\u6362\u4E3A WGS84 \u7684\u5750\u6807\u3002");
        }
        if (value.geometry?.type === "Polygon") {
          if (!Array.isArray(value.geometry.coordinates) || value.geometry.coordinates.length !== 1) {
            throw new Error("\u53EA\u652F\u6301\u4E00\u4E2A\u5916\u73AF\uFF0C\u4E0D\u652F\u6301\u5E26\u5185\u6D1E\u7684\u591A\u8FB9\u5F62\u3002");
          }
          const ring = value.geometry.coordinates[0];
          if (!Array.isArray(ring) || ring.length < 4 || ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) {
            throw new Error("GeoJSON Polygon \u5FC5\u987B\u4F7F\u7528\u95ED\u5408\u7684\u5916\u73AF\u3002");
          }
          nextPoints = ring.slice(0, -1);
        } else if (value.geometry?.type === "Point") {
          nextTarget = value.geometry.coordinates;
        } else {
          throw new Error("\u53EA\u652F\u6301 Polygon \u56F4\u680F\u6216 Point \u76EE\u6807 Feature\u3002");
        }
      } else if (value && typeof value === "object") {
        if (Object.hasOwn(value, "points")) nextPoints = value.points;
        if (Object.hasOwn(value, "target")) nextTarget = value.target;
      } else {
        throw new Error("\u51E0\u4F55\u6570\u636E\u987B\u4E3A { points, target } \u6216 GeoJSON Feature\u3002");
      }
      let normalizedPoints = [];
      if (nextPoints != null) {
        if (!Array.isArray(nextPoints)) throw new Error("\u56F4\u680F\u9876\u70B9\u5FC5\u987B\u662F\u6570\u7EC4\u3002");
        if (nextPoints.length) normalizedPoints = makeGeneralFence(nextPoints, "\u56F4\u680F").geometry.coordinates[0].slice(0, -1);
      }
      const normalizedTarget = nextTarget == null ? null : readMapPoint(nextTarget);
      this._leaveCurrentMode();
      this.points = clonePoints(normalizedPoints);
      this.target = clonePoint(normalizedTarget);
      this._renderAll();
      this._emit();
      return true;
    } catch (error) {
      this._message(error.message);
      return false;
    }
  }
  setPolygon(points) {
    return this.setGeometry({ points });
  }
  setTarget(point) {
    return this.setGeometry({ target: point });
  }
  deleteVertex(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.points.length) {
      this._message("\u9876\u70B9\u7F16\u53F7\u65E0\u6548\u3002");
      return false;
    }
    if (this.mode !== "editing") {
      this._message("\u8BF7\u5148\u8FDB\u5165\u56F4\u680F\u7F16\u8F91\u6A21\u5F0F\u3002");
      return false;
    }
    if (this.points.length <= 3) {
      this._message("\u56F4\u680F\u81F3\u5C11\u4FDD\u7559 3 \u4E2A\u9876\u70B9\u3002");
      return false;
    }
    const next = clonePoints(this.points);
    next.splice(index, 1);
    return this._commitEdit(next);
  }
  moveVertex(index, point) {
    if (!Number.isInteger(index) || index < 0 || index >= this.points.length) {
      this._message("\u9876\u70B9\u7F16\u53F7\u65E0\u6548\u3002");
      return false;
    }
    if (this.mode !== "editing") {
      this._message("\u8BF7\u5148\u8FDB\u5165\u56F4\u680F\u7F16\u8F91\u6A21\u5F0F\u3002");
      return false;
    }
    try {
      const next = clonePoints(this.points);
      next[index] = readMapPoint(point);
      return this._commitEdit(next);
    } catch (error) {
      this._message(error.message);
      return false;
    }
  }
  destroy() {
    this.el.removeEventListener?.("keydown", this._keyDown);
    this.map.off("click", this._mapClick);
    this.map.off("dblclick", this._mapDoubleClick);
    this.basemap.destroy();
    this.map.remove();
  }
  _capture() {
    return { points: clonePoints(this.points), target: clonePoint(this.target) };
  }
  _leaveCurrentMode() {
    if (this.mode !== "idle" && this.transaction) {
      this.points = clonePoints(this.transaction.points);
      this.target = clonePoint(this.transaction.target);
    }
    this.mode = "idle";
    this.draftPoints = [];
    this.transaction = null;
    this.undoStack = [];
    this._setDoubleClickZoom(true);
  }
  _setDoubleClickZoom(enabled) {
    const control = this.map.doubleClickZoom;
    if (!control) return;
    if (!enabled && control.enabled()) {
      this._doubleClickWasEnabled = true;
      control.disable();
    } else if (enabled && this._doubleClickWasEnabled) {
      control.enable();
      this._doubleClickWasEnabled = false;
    }
  }
  _handleMapClick(event) {
    if (!event?.latlng || !Number.isFinite(event.latlng.lng) || !Number.isFinite(event.latlng.lat)) return;
    const point = [event.latlng.lng, event.latlng.lat];
    if (this.mode === "drawing") {
      if (this.draftPoints.length >= 3 && this._nearFirstVertex(event)) {
        this.finish();
        return;
      }
      this._appendDrawPoint(point);
    } else if (this.mode === "placing-target") {
      this.map.stop?.();
      const location2 = event.containerPoint ? this.map.containerPointToLatLng(event.containerPoint) : event.latlng;
      const tap = location2.wrap ? location2.wrap() : location2;
      this._placeTarget([tap.lng, tap.lat]);
    }
  }
  _nearFirstVertex(event) {
    if (!this.draftPoints.length || !event.containerPoint || !this.map.latLngToContainerPoint) return false;
    const first = this.map.latLngToContainerPoint(toLatLng(this.draftPoints[0]));
    const dx = first.x - event.containerPoint.x;
    const dy = first.y - event.containerPoint.y;
    return dx * dx + dy * dy <= 12 * 12;
  }
  _handleMapDoubleClick(event) {
    if (this.mode !== "drawing") return;
    event?.originalEvent?.preventDefault?.();
    this.finish();
  }
  _handleKeyDown(event) {
    const tag = event.target?.tagName?.toLowerCase();
    if (["input", "textarea", "select"].includes(tag)) return;
    if (event.key === "Escape" && this.mode !== "idle") {
      event.preventDefault();
      this.cancel();
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      if (this.mode === "drawing" || this.mode === "editing") {
        event.preventDefault();
        this.undo();
      }
    } else if (event.key === "Enter" && (this.mode === "drawing" || this.mode === "editing") && event.target === this.el) {
      event.preventDefault();
      this.finish();
    }
  }
  _appendDrawPoint(point) {
    let snapped;
    try {
      snapped = readMapPoint(point);
    } catch (error) {
      this._message(error.message);
      return false;
    }
    if (this.draftPoints.length >= MAX_VERTICES) {
      this._message(`\u901A\u7528\u56F4\u680F\u6700\u591A\u652F\u6301 ${MAX_VERTICES} \u4E2A\u9876\u70B9\u3002`);
      return false;
    }
    const previous = this.draftPoints.at(-1);
    if (previous && previous[0] === snapped[0] && previous[1] === snapped[1]) return false;
    this.draftPoints.push(snapped);
    this._renderDraft();
    this._emit();
    return true;
  }
  _placeTarget(point) {
    try {
      const replacing = this.target !== null;
      this.target = readMapPoint(point);
      this.mode = "idle";
      this.transaction = null;
      this._renderTarget();
      this._emit();
      this._message(replacing ? "\u76EE\u6807\u70B9\u4F4D\u7F6E\u5DF2\u66F4\u65B0\u3002" : "\u76EE\u6807\u70B9\u5DF2\u653E\u7F6E\u3002");
      return true;
    } catch (error) {
      this._message(error.message);
      return false;
    }
  }
  _commitEdit(nextPoints) {
    if (nextPoints.length > MAX_VERTICES) {
      this._message(`\u901A\u7528\u56F4\u680F\u6700\u591A\u652F\u6301 ${MAX_VERTICES} \u4E2A\u9876\u70B9\u3002`);
      return false;
    }
    this.undoStack.push(clonePoints(this.points));
    this.points = clonePoints(nextPoints);
    this._renderAll();
    this._emit();
    return true;
  }
  _insertVertex(index, point) {
    if (this.mode !== "editing" || this.points.length >= MAX_VERTICES) {
      this._message(`\u7F16\u8F91\u56F4\u680F\u6700\u591A\u652F\u6301 ${MAX_VERTICES} \u4E2A\u9876\u70B9\u3002`);
      return false;
    }
    const next = clonePoints(this.points);
    next.splice(index, 0, [...point]);
    return this._commitEdit(next);
  }
  _renderAll() {
    if (this.mode === "drawing") {
      this._renderDraft();
      this.editLayer.clearLayers();
      this._renderTarget();
      return;
    }
    this._renderCommitted();
    this.draftLayer.clearLayers();
    if (this.mode === "editing") this._renderEditHandles();
    else this.editLayer.clearLayers();
    this._renderTarget();
  }
  _drawLineOrPolygon(layer, points, style) {
    if (points.length >= 3) this.L.polygon(points.map(toLatLng), style).addTo(layer);
    else if (points.length >= 2) this.L.polyline(points.map(toLatLng), style).addTo(layer);
    points.forEach((point) => {
      this.L.circleMarker(toLatLng(point), {
        className: "fence-outline",
        radius: 4,
        color: style.color,
        weight: 2,
        fillColor: "#ffffff",
        fillOpacity: 1,
        interactive: false
      }).addTo(layer);
    });
  }
  _renderCommitted() {
    this.committedLayer.clearLayers();
    this._drawLineOrPolygon(this.committedLayer, this.points, {
      className: "fence-outline",
      color: "#ac492d",
      weight: 3,
      fillColor: "#f38b52",
      fillOpacity: 0.23
    });
  }
  _renderDraft() {
    this.draftLayer.clearLayers();
    this._drawLineOrPolygon(this.draftLayer, this.draftPoints, {
      className: "fence-outline",
      color: "#ad4d2b",
      weight: 3,
      dashArray: "7 5",
      fillColor: "#f38b52",
      fillOpacity: 0.16
    });
  }
  _renderEditHandles() {
    this.editLayer.clearLayers();
    const count = this.points.length;
    this.points.forEach((point, index) => {
      const vertex = this.L.marker(toLatLng(point), {
        draggable: true,
        keyboard: true,
        title: `\u9876\u70B9 ${index + 1}\uFF1A\u62D6\u52A8\u8C03\u6574\u4F4D\u7F6E`,
        icon: this.L.divIcon({
          className: "studio-map-vertex",
          html: `<span aria-hidden="true">${index + 1}</span>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13]
        })
      }).addTo(this.editLayer);
      vertex.on("dragstart", () => this.undoStack.push(clonePoints(this.points)));
      vertex.on("dragend", (event) => {
        const location2 = event.target.getLatLng();
        try {
          const next2 = clonePoints(this.points);
          next2[index] = readMapPoint([location2.lng, location2.lat]);
          this.points = next2;
          this._renderAll();
          this._emit();
        } catch (error) {
          this.undoStack.pop();
          this._message(error.message);
          this._renderAll();
        }
      });
      const next = this.points[(index + 1) % count];
      const midpoint = [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2];
      const add = this.L.marker(toLatLng(midpoint), {
        draggable: true,
        keyboard: true,
        title: `\u5728\u9876\u70B9 ${index + 1} \u548C ${(index + 1) % count + 1} \u4E4B\u95F4\u6DFB\u52A0\u9876\u70B9`,
        icon: this.L.divIcon({
          className: "studio-map-midpoint",
          html: '<span aria-hidden="true">+</span>',
          iconSize: [22, 22],
          iconAnchor: [11, 11]
        })
      }).addTo(this.editLayer);
      let suppressClickUntil = 0;
      add.on("click", () => {
        if (Date.now() < suppressClickUntil) return;
        this._insertVertex(index + 1, readMapPoint(midpoint));
      });
      add.on("dragend", (event) => {
        const location2 = event.target.getLatLng();
        suppressClickUntil = Date.now() + 500;
        try {
          this._insertVertex(index + 1, readMapPoint([location2.lng, location2.lat]));
        } catch (error) {
          this._message(error.message);
        }
      });
    });
  }
  _renderTarget() {
    this.targetLayer.clearLayers();
    if (!this.target) return;
    const marker = this.L.marker(toLatLng(this.target), {
      keyboard: this.mode === "idle",
      interactive: this.mode === "idle",
      opacity: this.mode === "placing-target" ? 0.5 : 1,
      title: "\u66F4\u6539\u76EE\u6807\u70B9\u4F4D\u7F6E",
      alt: "\u66F4\u6539\u76EE\u6807\u70B9\u4F4D\u7F6E"
    }).addTo(this.targetLayer);
    marker.on("click", () => {
      if (this.mode === "idle") this.onTargetSelect?.();
    });
  }
  _emit() {
    const visiblePoints = this.mode === "drawing" ? this.draftPoints : this.points;
    this.onChange({
      mode: this.mode,
      points: clonePoints(visiblePoints),
      target: clonePoint(this.target)
    });
  }
  _message(message) {
    this.onMessage(message);
  }
};

// legacy.js
function toGcj([lng, lat]) {
  if (lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271) return [lng, lat];
  const rad = Math.PI / 180, x = lng - 105, y = lat - 35;
  const wave = (a2, b) => 2 * (a2 + b) / 3;
  const common = wave(20 * Math.sin(6 * x * Math.PI), 20 * Math.sin(2 * x * Math.PI));
  let dy = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x)) + common;
  dy += wave(20 * Math.sin(y * Math.PI), 40 * Math.sin(y * Math.PI / 3)) + wave(160 * Math.sin(y * Math.PI / 12), 320 * Math.sin(y * Math.PI / 30));
  let dx = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x)) + common;
  dx += wave(20 * Math.sin(x * Math.PI), 40 * Math.sin(x * Math.PI / 3)) + wave(150 * Math.sin(x * Math.PI / 12), 300 * Math.sin(x * Math.PI / 30));
  const m = 1 - 0.006693421622965943 * Math.sin(lat * rad) ** 2;
  const a = 6378245, e = 0.006693421622965943;
  return [lng + dx * Math.sqrt(m) / (a * Math.cos(lat * rad) * rad), lat + dy * m * Math.sqrt(m) / (a * (1 - e) * rad)].map((n) => Number(n.toFixed(7)));
}
function legacyFence(feature) {
  return {
    ...feature,
    properties: {
      ...feature.properties,
      coordinateSystem: "GCJ-02",
      sourceCoordinateSystem: "WGS84",
      coordinateConversion: "approximate WGS84 to GCJ-02"
    },
    geometry: { type: "Polygon", coordinates: [feature.geometry.coordinates[0].map(toGcj)] }
  };
}

// search.js
var campus = { name: "\u5317\u4EAC\u822A\u7A7A\u822A\u5929\u5927\u5B66\uFF08\u5B66\u9662\u8DEF\u6821\u533A\uFF09", detail: "\u5317\u4EAC \xB7 \u6D77\u6DC0\u533A", point: [116.3414, 39.9802] };
var campusTerms = ["\u5317\u822A", "\u5317\u4EAC\u822A\u7A7A\u822A\u5929\u5927\u5B66", "beihang", "\u5B66\u9662\u8DEF\u6821\u533A"];
var cache = /* @__PURE__ */ new Map();
function localPlaces(input) {
  const q = input.trim().toLowerCase();
  if (!q) return [];
  const pair = q.match(/^\[?\s*([+-]?\d+(?:\.\d+)?)\s*[,，\s]\s*([+-]?\d+(?:\.\d+)?)\s*\]?$/);
  if (pair) {
    const point = pair.slice(1).map(Number);
    if (Math.abs(point[0]) > 180 || Math.abs(point[1]) > 90)
      throw new Error("\u8BF7\u6309\u7ECF\u5EA6\u3001\u7EAC\u5EA6\u8F93\u5165\uFF0C\u8303\u56F4\u5206\u522B\u4E3A \xB1180\xB0\u3001\xB190\xB0\u3002");
    return [{ name: "\u8F93\u5165\u7684\u5750\u6807", detail: point.join(", "), point }];
  }
  return campus.name.includes(q) || campusTerms.some((t) => t === q) ? [campus] : [];
}
async function findPlaces(input, endpoint, signal) {
  const q = input.trim();
  const local = localPlaces(q);
  if (!q || local.length || !endpoint) return local;
  if (cache.has(q)) return cache.get(q);
  const url = new URL(endpoint);
  url.searchParams.set("q", q);
  url.searchParams.set("limit", "6");
  const res = await fetch(url, { signal, credentials: "omit", referrerPolicy: "strict-origin" });
  if (!res.ok) throw new Error("\u5730\u70B9\u670D\u52A1\u6682\u4E0D\u53EF\u7528\u3002\u53EF\u4EE5\u8F93\u5165\u7ECF\u7EAC\u5EA6\uFF0C\u6216\u79FB\u52A8\u5730\u56FE\u7EE7\u7EED\u7ED8\u5236\u3002");
  const data = await res.json();
  if (!Array.isArray(data.features)) throw new Error("\u5730\u70B9\u670D\u52A1\u8FD4\u56DE\u4E86\u65E0\u6CD5\u8BC6\u522B\u7684\u6570\u636E\u3002");
  const places = data.features.filter((f) => f?.geometry?.type === "Point" && f.geometry.coordinates?.length === 2 && f.geometry.coordinates.every(Number.isFinite) && Math.abs(f.geometry.coordinates[0]) <= 180 && Math.abs(f.geometry.coordinates[1]) <= 90).map((f) => {
    const p = f.properties || {};
    return {
      name: p.name || p.street || q,
      detail: [...new Set([p.city, p.district, p.state, p.country].filter(Boolean))].join(" \xB7 "),
      point: f.geometry.coordinates
    };
  });
  if (cache.size >= 40) cache.delete(cache.keys().next().value);
  cache.set(q, places);
  return places;
}

// style-picker.js
var storageKey = "minecraft-compass:fence-studio:basemap";
function createStylePicker(configuredStyle, applyStyle) {
  const siteDefault = STYLE_IDS.includes(configuredStyle) ? configuredStyle : DEFAULT_STYLE;
  let preference;
  try {
    preference = localStorage.getItem(storageKey);
  } catch {
  }
  if (!STYLE_IDS.includes(preference)) preference = null;
  let selected = preference ?? siteDefault;
  let renderState = "loading";
  const list = document.getElementById("style-list");
  const status = document.getElementById("style-status");
  const reset = document.getElementById("style-reset");
  const inputs = /* @__PURE__ */ new Map();
  function update() {
    for (const [id, input] of inputs) input.checked = id === selected;
    const raster = renderState === "osm" || renderState === "error";
    document.getElementById("workspace").dataset.basemap = raster ? "osm" : selected;
    reset.disabled = preference === null;
    if (renderState === "error") status.textContent = "\u5E95\u56FE\u6682\u4E0D\u53EF\u7528";
    else if (raster) status.textContent = "\u5F53\u524D\u663E\u793A\u6807\u51C6\u5730\u56FE";
    else if (renderState === "loading") status.textContent = "\u6B63\u5728\u8F7D\u5165" + STYLE_NAMES[selected] + "\u2026";
    else status.textContent = preference ? "\u6211\u7684\u9009\u62E9 \xB7 " + STYLE_NAMES[selected] : "\u7AD9\u70B9\u9ED8\u8BA4 \xB7 " + STYLE_NAMES[siteDefault];
  }
  function choose(value) {
    preference = value;
    try {
      if (value === null) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, value);
    } catch {
    }
    selected = value ?? siteDefault;
    update();
    applyStyle(selected);
  }
  for (const id of STYLE_IDS) {
    const label = document.createElement("label");
    label.className = "style-card";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "basemap-style";
    input.value = id;
    input.addEventListener("change", () => choose(id));
    const thumb = document.createElement("img");
    thumb.src = "./style-previews/" + id + ".jpg";
    thumb.alt = "";
    thumb.loading = "lazy";
    const name = document.createElement("strong");
    name.textContent = STYLE_NAMES[id];
    const english = document.createElement("small");
    english.textContent = id[0].toUpperCase() + id.slice(1);
    label.append(input, thumb, name, english);
    list.append(label);
    inputs.set(id, input);
  }
  reset.addEventListener("click", () => choose(null));
  update();
  return {
    styleId: selected,
    onStyleState({ state: state2, styleId }) {
      if (styleId !== selected) return;
      renderState = state2;
      update();
    }
  };
}

// studio.js
var $ = (id) => document.getElementById(id);
var names = { fence: "", target: "" };
var kind = "fence";
var state = { mode: "idle", points: [], target: null };
var studio;
var exportText = "";
var pendingSearch = null;
var sheetOpen = false;
var sampleLayer;
var sampleVisible = false;
var userStarted = false;
function say(message, error = false) {
  $("message").textContent = message;
  $("message").classList.toggle("error", error);
}
function exportFeature(subject) {
  if (subject === "target") return makeTarget(state.target, names.target);
  if ($("format").value === "device") return makeFence(state.points, names.fence);
  const feature = makeGeneralFence(state.points, names.fence);
  return $("format").value === "legacy" ? legacyFence(feature) : feature;
}
function render() {
  const fence = kind === "fence", busy = state.mode !== "idle";
  const pickingTarget = state.mode === "placing-target";
  const has = fence ? state.points.length > 0 : !!state.target;
  const visibleSheet = sheetOpen && !busy && has;
  $("inspector").hidden = !visibleSheet;
  $("workspace").classList.toggle("sheet-open", visibleSheet);
  $("workspace").classList.toggle("picking-target", pickingTarget);
  $("dock").hidden = busy;
  $("fence-tab").querySelector("span").textContent = state.points.length ? "\u6211\u7684\u56F4\u680F" : "\u7ED8\u5236\u56F4\u680F";
  $("target-tab").querySelector("span").textContent = state.target ? "\u6211\u7684\u76EE\u6807\u70B9" : "\u653E\u7F6E\u76EE\u6807\u70B9";
  $("fence-tab").disabled = busy && !fence;
  $("target-tab").disabled = busy && fence;
  $("tool-title").textContent = fence ? "\u56F4\u680F\u5C5E\u6027" : "\u76EE\u6807\u70B9\u5C5E\u6027";
  $("name-label").textContent = fence ? "\u56F4\u680F\u540D\u79F0" : "\u76EE\u6807\u540D\u79F0";
  $("feature-name").placeholder = fence ? "\u4F8B\u5982\uFF1A\u5B66\u9662\u8DEF\u6821\u533A" : "\u4F8B\u5982\uFF1A\u6821\u56ED\u5357\u95E8";
  $("format-row").hidden = !fence;
  $("rest").hidden = busy;
  $("active").hidden = !busy;
  $("finish").hidden = pickingTarget;
  $("undo").hidden = !["drawing", "editing"].includes(state.mode);
  $("undo").disabled = !state.points.length;
  $("use-center").hidden = state.mode === "editing" || pickingTarget;
  document.querySelector(".crosshair").hidden = !busy || pickingTarget;
  $("vertex-tools").hidden = state.mode !== "editing";
  if (state.mode === "editing") {
    const selector = $("vertex");
    const index = Math.min(Math.max(selector.selectedIndex, 0), state.points.length - 1);
    if (selector.options.length !== state.points.length) {
      selector.replaceChildren(...state.points.map((_, i) => new Option("\u9876\u70B9 " + (i + 1), String(i))));
    }
    selector.selectedIndex = index;
    $("delete-vertex").disabled = state.points.length <= 3;
  }
  $("edit").hidden = !has;
  $("edit").querySelector("span").textContent = fence ? "\u7F16\u8F91\u9876\u70B9" : "\u66F4\u6539\u4F4D\u7F6E";
  $("fit").hidden = $("clear").hidden = !has;
  $("fit").textContent = fence ? "\u5B9A\u4F4D\u81F3\u56F4\u680F" : "\u5B9A\u4F4D\u81F3\u76EE\u6807";
  $("clear").textContent = fence ? "\u6E05\u9664\u56F4\u680F" : "\u6E05\u9664\u76EE\u6807";
  $("start").hidden = !fence;
  $("start").textContent = "\u91CD\u65B0\u7ED8\u5236";
  $("mode-label").textContent = state.mode === "editing" ? "\u8C03\u6574\u8FB9\u754C" : pickingTarget ? state.target ? "\u70B9\u5730\u56FE\u9009\u62E9\u65B0\u4F4D\u7F6E" : "\u70B9\u5730\u56FE\u653E\u7F6E\u76EE\u6807\u70B9" : "\u70B9\u5730\u56FE\u6DFB\u52A0\u9876\u70B9";
  $("hint").hidden = pickingTarget;
  $("hint").textContent = state.points.length + " \u4E2A\u9876\u70B9";
  if (pickingTarget) $("map").setAttribute("aria-describedby", "mode-label");
  else $("map").removeAttribute("aria-describedby");
  $("geometry-summary").textContent = fence ? "\u5DF2\u9009 " + state.points.length + " \u4E2A\u9876\u70B9" : state.target ? state.target.map((v) => v.toFixed(7)).join(", ") : "\u5C1A\u65E0\u76EE\u6807\u70B9";
  $("export-hint").textContent = !fence || $("format").value === "device" ? "\u590D\u5236\u540E\u8FDE\u63A5\u6307\u5357\u9488\u70ED\u70B9\uFF0C\u5728\u8BBE\u5907\u914D\u7F6E\u9875\u7C98\u8D34\u3002" : $("format").value === "general" ? "\u4FDD\u7559\u5B8C\u6574\u8FB9\u754C\uFF0C\u9002\u7528\u4E8E\u652F\u6301\u6807\u51C6 GeoJSON \u7684\u5DE5\u5177\u3002" : "\u4F9B\u9AD8\u5FB7\u5730\u56FE\u56DE\u653E\u3002\u6307\u5357\u9488\u4EC5\u63A5\u53D7 WGS84\u3002";
  exportText = "";
  $("size").textContent = "";
  if (has && !busy) {
    try {
      const feature = exportFeature(kind);
      exportText = JSON.stringify(feature);
      const area = feature.properties.areaSquareMeters;
      if (fence && Number.isFinite(area)) $("geometry-summary").textContent += " \xB7 " + Math.round(area).toLocaleString() + " m\xB2";
      $("size").textContent = new TextEncoder().encode(exportText).length + " \u5B57\u8282";
    } catch (e) {
      $("size").textContent = e.message;
    }
  }
  $("copy").disabled = $("preview").disabled = !exportText;
}
function switchTo(next) {
  if (state.mode !== "idle") return;
  kind = next;
  $("feature-name").value = names[kind];
  say("");
  render();
}
function action(method, ...args) {
  if (!studio) return;
  say("");
  if (["draw", "place", "edit"].includes(method)) {
    userStarted = true;
    dismissSearch();
    showSample(false);
    $("rest").querySelector("details").open = false;
  }
  try {
    studio[method](...args);
    if (["draw", "place", "edit"].includes(method) && state.mode !== "idle") {
      $("map").focus({ preventScroll: true });
    }
  } catch (e) {
    say(e.message, true);
  }
}
var basemapOptions = createStylePicker(config.defaultStyle, (id) => studio?.basemap.setStyle(id));
try {
  studio = new StudioMap($("map"), (next) => {
    const finished = state.mode !== "idle" && next.mode === "idle";
    const finishedTarget = finished && state.mode === "placing-target";
    if (finished) sheetOpen = true;
    state = next;
    render();
    if (finished && !$("inspector").hidden) fitObject(finishedTarget);
    if (finishedTarget) $(next.target ? "edit" : "target-tab").focus({ preventScroll: true });
  }, say, { basemapOptions, onTargetSelect() {
    switchTo("target");
    action("place");
  } });
} catch {
  say("\u5730\u56FE\u521D\u59CB\u5316\u5931\u8D25\uFF0C\u8BF7\u5237\u65B0\u9875\u9762\u91CD\u8BD5\u3002", true);
}
render();
if (location.hash === "#styles") $("style-panel").showPopover?.();
function openTool(subject) {
  switchTo(subject);
  if (subject === "fence" ? state.points.length : state.target) {
    sheetOpen = true;
    render();
    fitObject();
  } else action(subject === "fence" ? "draw" : "place");
}
$("fence-tab").onclick = () => openTool("fence");
$("target-tab").onclick = () => openTool("target");
$("close-sheet").onclick = () => {
  sheetOpen = false;
  say("");
  render();
  $(kind + "-tab").focus();
};
$("help").onclick = () => $("help-dialog").showModal();
function showSample(show) {
  if (!sampleLayer || !studio) return;
  sampleVisible = show;
  if (show) sampleLayer.addTo(studio.map);
  else sampleLayer.remove();
  $("sample-toggle").setAttribute("aria-pressed", String(show));
}
async function loadSample() {
  if (!studio) return;
  const res = await fetch("./beihang-fence.geojson");
  if (!res.ok) return;
  const feature = await res.json();
  sampleLayer = window.L.geoJSON(feature, { interactive: false, style: {
    className: "sample-outline",
    color: "#406d58",
    weight: 2.4,
    dashArray: "6 4",
    fillColor: "#7daa87",
    fillOpacity: 0.18
  } });
  const center = sampleLayer.getBounds().getCenter();
  window.L.tooltip({ direction: "center", permanent: true, className: "sample-label" }).setLatLng(center).setContent("\u5317\u822A\u5B66\u9662\u8DEF\u6821\u533A \xB7 \u793A\u4F8B\u56F4\u680F").addTo(sampleLayer);
  $("sample-toggle").hidden = false;
  if (!userStarted) {
    showSample(true);
    frameSample();
  }
}
function frameSample() {
  studio.map.fitBounds(sampleLayer.getBounds(), { paddingTopLeft: [32, 74], paddingBottomRight: [32, 112], maxZoom: 16, animate: false });
}
$("sample-toggle").onclick = () => {
  showSample(!sampleVisible);
  if (sampleVisible) frameSample();
};
loadSample().catch(() => {
});
$("feature-name").oninput = (e) => {
  names[kind] = e.target.value;
  render();
};
$("format").onchange = () => {
  say("");
  render();
};
$("start").onclick = () => action("draw");
$("edit").onclick = () => action(kind === "target" ? "place" : "edit");
for (const method of ["cancel", "finish", "undo"]) $(method).onclick = () => action(method);
function fitObject(keepZoom = false) {
  dismissSearch();
  const mapBox = $("map").getBoundingClientRect();
  const sheet = $("inspector").getBoundingClientRect();
  const search = $("search-form").getBoundingClientRect();
  const toggle = $("sample-toggle").getBoundingClientRect();
  const atBottom = sheet.width > mapBox.width * 0.7;
  studio.fit(kind, {
    keepZoom,
    top: Math.max(0, search.bottom - mapBox.top, toggle.bottom - mapBox.top),
    right: atBottom ? 0 : mapBox.right - sheet.left,
    bottom: atBottom ? mapBox.bottom - sheet.top : 0
  });
}
$("fit").onclick = () => fitObject();
$("use-center").onclick = () => action("addPointAtCenter");
$("delete-vertex").onclick = () => action("deleteVertex", $("vertex").selectedIndex);
$("replace-vertex").onclick = () => action("moveVertex", $("vertex").selectedIndex, studio.centerPoint());
$("clear").onclick = () => {
  $("clear-title").textContent = "\u6E05\u9664\u5F53\u524D" + (kind === "fence" ? "\u56F4\u680F" : "\u76EE\u6807\u70B9") + "\uFF1F";
  $("clear-dialog").returnValue = "";
  $("clear-dialog").showModal();
};
$("clear-dialog").onclose = () => {
  if ($("clear-dialog").returnValue === "clear") action("clear", kind);
};
function preview() {
  $("json-text").value = exportText;
  $("json-dialog").showModal();
  $("json-text").select();
}
$("preview").onclick = preview;
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(exportText);
    say("GeoJSON \u5DF2\u590D\u5236\u3002");
  } catch {
    preview();
  }
};
document.addEventListener("keydown", (e) => {
  if (e.target.closest("#style-panel") || $("style-panel").matches(":popover-open")) return;
  if (e.key === "/" && !e.target.closest("input,textarea,select,dialog") && !document.querySelector("dialog[open]")) {
    e.preventDefault();
    $("query").focus();
    return;
  }
  if (state.mode === "idle" || e.target.closest("input,textarea,select,dialog") || e.defaultPrevented) return;
  if (e.key === "Escape") {
    e.preventDefault();
    action("cancel");
  }
  if (e.key === "Enter" && state.mode !== "placing-target" && !e.target.closest("button,a,[role=button],summary")) {
    e.preventDefault();
    action("finish");
  }
  if (e.key.toLowerCase() === "z" && (e.ctrlKey || e.metaKey) && state.mode === "drawing") {
    e.preventDefault();
    action("undo");
  }
});
function dismissSearch() {
  pendingSearch?.abort();
  pendingSearch = null;
  $("search-button").disabled = false;
  $("results").hidden = true;
  $("places").replaceChildren();
}
$("dismiss").onclick = dismissSearch;
$("query").oninput = dismissSearch;
$("search-form").onsubmit = async (e) => {
  e.preventDefault();
  dismissSearch();
  const q = $("query").value.trim();
  if (!q) return;
  const job = new AbortController();
  pendingSearch = job;
  const timer = setTimeout(() => job.abort(), 9e3);
  $("search-button").disabled = true;
  $("results").hidden = false;
  $("search-state").textContent = "\u6B63\u5728\u67E5\u627E\u2026";
  try {
    const places = await findPlaces(q, config.search, job.signal);
    if (pendingSearch !== job) return;
    $("search-state").textContent = places.length ? "\u9009\u62E9\u5730\u70B9" : "\u672A\u627E\u5230\u5730\u70B9\uFF0C\u53EF\u8F93\u5165\u7ECF\u5EA6\u3001\u7EAC\u5EA6\u3002";
    for (const place of places) {
      const button = document.createElement("button"), detail = document.createElement("small");
      button.type = "button";
      button.textContent = place.name;
      detail.textContent = place.detail;
      button.append(detail);
      button.onclick = () => {
        userStarted = true;
        showSample(false);
        action("locate", ...place.point);
        dismissSearch();
        say("\u5DF2\u5B9A\u4F4D\u5230" + place.name + "\u3002");
      };
      $("places").append(button);
    }
  } catch (e2) {
    if (pendingSearch === job) $("search-state").textContent = e2 instanceof TypeError || job.signal.aborted ? "\u641C\u7D22\u670D\u52A1\u8FDE\u63A5\u5931\u8D25\uFF0C\u53EF\u8F93\u5165\u7ECF\u7EAC\u5EA6\u7EE7\u7EED\u3002" : e2.message;
  } finally {
    clearTimeout(timer);
    if (pendingSearch === job) {
      pendingSearch = null;
      $("search-button").disabled = false;
    }
  }
};
if (config.counter) {
  fetch(config.counter, {
    method: "POST",
    credentials: "omit",
    referrerPolicy: "strict-origin",
    signal: AbortSignal.timeout(5e3)
  }).then(async (response) => {
    if (!response.ok) return;
    const { total } = await response.json();
    if (Number.isSafeInteger(total) && total >= 0) {
      $("views").textContent = "\u7D2F\u8BA1\u6D4F\u89C8 " + total.toLocaleString() + " \u6B21";
      $("views").hidden = false;
    }
  }).catch(() => {
  });
}
if (document.modelContext?.registerTool) {
  for (const subject of ["fence", "target"]) {
    const key = subject === "fence" ? "hasFence" : "hasTarget";
    const tool = {
      name: "get_" + subject + "_geojson",
      description: "Read the completed " + subject + " feature.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute(input) {
        if (!input || Array.isArray(input) || typeof input !== "object" || Object.keys(input).length)
          throw new Error("Expected an empty object.");
        if (state.mode !== "idle" || !(subject === "target" ? state.target : state.points.length)) return { [key]: false, mode: state.mode };
        return { [key]: true, geojson: exportFeature(subject) };
      }
    };
    try {
      Promise.resolve(document.modelContext.registerTool(tool)).catch(() => {
      });
    } catch {
    }
  }
}
