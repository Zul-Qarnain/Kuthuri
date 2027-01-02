<script lang="ts">
  import { onMount } from 'svelte';
  import type { Map as MapLibreMap, Marker } from 'maplibre-gl';
  import { formatPriceShort } from '$lib/format';
  import { mapPoints } from '$lib/map';
  import type { Listing } from '$lib/types';
  import Icon from './Icon.svelte';

  type MapLibreModule = typeof import('maplibre-gl');
  type MapStatus = 'loading' | 'ready' | 'fallback';

  const MAP_LOAD_TIMEOUT_MS = 12_000;
  const OPENFREEMAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

  let {
    listings,
    selectedId,
    compact = false
  }: { listings: Listing[]; selectedId?: string; compact?: boolean } = $props();

  let container: HTMLDivElement;
  let status = $state<MapStatus>('loading');
  let message = $state('');
  let map: MapLibreMap | undefined;
  let maplibreModule: MapLibreModule | undefined;
  let markers: Marker[] = [];
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  let resizeObserver: ResizeObserver | undefined;
  let disposed = false;

  const points = $derived(mapPoints(listings));

  function webglAvailable(): boolean {
    try {
      const canvas = document.createElement('canvas');
      return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
    } catch {
      return false;
    }
  }

  function clearWatchdog() {
    if (watchdog !== undefined) clearTimeout(watchdog);
    watchdog = undefined;
  }

  function destroyMap() {
    clearWatchdog();
    resizeObserver?.disconnect();
    resizeObserver = undefined;
    for (const marker of markers) marker.remove();
    markers = [];
    const current = map;
    map = undefined;
    maplibreModule = undefined;
    current?.remove();
  }

  function fail(text: string) {
    if (disposed) return;
    message = text;
    status = 'fallback';
    destroyMap();
  }

  function listingHref(id: string): string {
    return `/listings/${encodeURIComponent(id)}`;
  }

  function syncMarkers() {
    if (!map || !maplibreModule) return;
    for (const marker of markers) marker.remove();
    markers = [];
    for (const point of points) {
      const element = document.createElement('a');
      element.href = listingHref(point.listing.id);
      element.className = `map-marker${selectedId === point.listing.id ? ' selected' : ''}`;
      element.textContent = formatPriceShort(point.listing.price_bdt, point.listing.kind);
      element.setAttribute('aria-label', `View ${point.listing.title}`);
      element.title = 'Approximate location';
      const marker = new maplibreModule.Marker({ element, anchor: 'center' })
        .setLngLat([point.lng, point.lat])
        .addTo(map);
      markers.push(marker);
    }
  }

  function fitMap() {
    if (!map || points.length === 0) return;
    if (points.length === 1) {
      const point = points[0]!;
      const center: [number, number] = [point.lng, point.lat];
      map.jumpTo({ center, zoom: 14 });
      return;
    }
    const lats = points.map((point) => point.lat);
    const lngs = points.map((point) => point.lng);
    const bounds: [[number, number], [number, number]] = [
      [Math.min(...lngs), Math.min(...lats)],
      [Math.max(...lngs), Math.max(...lats)]
    ];
    map.fitBounds(bounds, { padding: 56, maxZoom: 14, duration: 0 });
  }

  async function startMap() {
    if (points.length === 0) {
      fail('No listing coordinates are available.');
      return;
    }
    if (!webglAvailable()) {
      fail('WebGL is unavailable. Listing links are still available below.');
      return;
    }

    watchdog = setTimeout(() => {
      fail('The map took too long to load. Listing links are still available below.');
    }, MAP_LOAD_TIMEOUT_MS);

    try {
      // Load both the runtime and its CSS only when a map is actually needed.
      const [maplibre] = await Promise.all([
        import('maplibre-gl'),
        import('maplibre-gl/dist/maplibre-gl.css')
      ]);
      if (disposed || !container || status === 'fallback') return;
      maplibreModule = maplibre;
      const first = points[0]!;
      map = new maplibre.Map({
        container,
        style: OPENFREEMAP_STYLE,
        center: [first.lng, first.lat],
        zoom: 12,
        attributionControl: { compact: true }
      });
      map.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-right');
      map.on('load', () => {
        if (disposed || !map) return;
        clearWatchdog();
        syncMarkers();
        fitMap();
        status = 'ready';
        requestAnimationFrame(() => map?.resize());
      });
      map.on('error', () => {
        // Tile and style errors are non-fatal after initialization. If the
        // style never finishes loading, the watchdog provides the fallback.
      });
      requestAnimationFrame(() => map?.resize());
    } catch {
      fail('The map could not be started. Listing links are still available below.');
    }
  }

  $effect(() => {
    if (map && maplibreModule && status === 'ready') {
      // Re-read reactive inputs through these functions so filter and selection
      // changes update pins without rebuilding the WebGL map.
      syncMarkers();
      fitMap();
    }
  });

  onMount(() => {
    disposed = false;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => map?.resize());
      resizeObserver.observe(container);
    }
    void startMap();
    return () => {
      disposed = true;
      destroyMap();
    };
  });
</script>

<div class="map-shell">
  <div
    class="map-canvas"
    bind:this={container}
    role="region"
    aria-label="Approximate listing map"
  ></div>

  {#if status === 'loading'}
    <div class="map-overlay" aria-live="polite">
      <span class="spinner" aria-hidden="true"></span>
      <span>Loading map…</span>
    </div>
  {:else if status === 'fallback'}
    <div class="map-overlay fallback" role="status">
      <Icon name="pin" size={22} />
      <div>
        <h3>Map unavailable</h3>
        <p>{message || 'Listing links are still available below.'}</p>
      </div>
      <div class="fallback-links">
        {#each points.slice(0, compact ? 1 : 6) as point (point.listing.id)}
          <a href={listingHref(point.listing.id)}>{point.listing.title}</a>
        {/each}
        {#if points.length === 0}
          <a href="/search">Browse homes</a>
        {/if}
      </div>
    </div>
  {/if}

  <div class="map-footer">
    <span>Approximate locations</span>
    <span class="map-attribution">
      <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a>
      <span aria-hidden="true">|</span>
      <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">© OpenMapTiles</a>
      <span aria-hidden="true">|</span>
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
        OpenStreetMap
      </a>
    </span>
  </div>
</div>

<style>
  .map-shell {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 300px;
    overflow: hidden;
    border-radius: var(--radius-card);
    background: var(--sand);
  }

  .map-canvas {
    position: absolute;
    inset: 0 0 34px;
    width: 100%;
    height: calc(100% - 34px);
  }

  .map-overlay {
    position: absolute;
    inset: 0 0 34px;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 24px;
    background: rgba(247, 241, 229, 0.94);
    color: var(--primary);
    text-align: center;
  }

  .map-overlay.fallback {
    flex-direction: column;
    justify-content: center;
    gap: 10px;
    overflow-y: auto;
  }

  .map-overlay.fallback h3 {
    font-size: 18px;
  }

  .map-overlay.fallback p {
    max-width: 340px;
    color: var(--secondary);
    font-size: 13px;
    line-height: 1.5;
  }

  .fallback-links {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-width: 100%;
  }

  .fallback-links a {
    display: block;
    overflow: hidden;
    color: var(--primary);
    font-size: 13px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .map-footer {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 3;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 34px;
    padding: 6px 10px;
    background: rgba(255, 255, 255, 0.94);
    color: var(--secondary);
    font-size: 10px;
    line-height: 1.3;
  }

  .map-attribution {
    display: inline-flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 4px;
  }

  .map-footer a {
    color: var(--primary);
    text-align: right;
  }

  :global(.map-marker) {
    display: block;
    padding: 6px 10px;
    border: 2px solid var(--on-primary);
    border-radius: 9999px;
    background: var(--accent);
    box-shadow: var(--shadow-sm);
    color: var(--on-accent);
    font-family: var(--font-head);
    font-size: 12px;
    font-weight: 800;
    line-height: 1.2;
    white-space: nowrap;
  }

  :global(.map-marker:hover),
  :global(.map-marker.selected) {
    background: var(--primary);
    color: var(--on-primary);
  }
</style>
