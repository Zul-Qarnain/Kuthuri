<script lang="ts">
  import { goto } from '$app/navigation';
  import { navigating } from '$app/state';
  import Icon from '$lib/components/Icon.svelte';
  import ListingCard from '$lib/components/ListingCard.svelte';
  import { formatPriceShort } from '$lib/format';
  import {
    AREAS,
    PROPERTY_TYPES,
    type Listing,
    type ListingFilters,
    type ListingKind,
    type PropertyType
  } from '$lib/types';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();

  // The URL is the source of truth for filters; every control pushes a patch
  // back into the URL (replaceState) and the load function refetches.
  let showFilters = $state(false);

  function push(patch: Partial<ListingFilters>) {
    const next: ListingFilters = { ...data.filters, ...patch };
    const params = new URLSearchParams();
    if (next.kind) params.set('kind', next.kind);
    if (next.area) params.set('area', next.area);
    if (next.q) params.set('q', next.q);
    if (next.min_price != null) params.set('min_price', String(next.min_price));
    if (next.max_price != null) params.set('max_price', String(next.max_price));
    if (next.beds != null) params.set('beds', String(next.beds));
    if (next.property_type) params.set('property_type', next.property_type);
    goto(`/search?${params.toString()}`, {
      replaceState: true,
      keepFocus: true,
      noScroll: true
    });
  }

  function setKind(kind: ListingKind | undefined) {
    push({ kind });
  }
  function setArea(area: string) {
    push({ area: area || undefined });
  }
  function setBeds(beds: number | undefined) {
    push({ beds });
  }
  function setType(property_type: PropertyType | undefined) {
    push({ property_type });
  }
  function reset() {
    goto('/search', { replaceState: true, keepFocus: true, noScroll: true });
  }

  function onMinPrice(e: Event) {
    const v = (e.currentTarget as HTMLInputElement).value;
    push({ min_price: v ? Number(v) : undefined });
  }
  function onMaxPrice(e: Event) {
    const v = (e.currentTarget as HTMLInputElement).value;
    push({ max_price: v ? Number(v) : undefined });
  }

  let qTimer: ReturnType<typeof setTimeout> | undefined;
  function onQueryInput(e: Event) {
    const value = (e.currentTarget as HTMLInputElement).value;
    clearTimeout(qTimer);
    qTimer = setTimeout(() => push({ q: value || undefined }), 350);
  }

  const bedOptions: { label: string; value: number | undefined }[] = [
    { label: 'Any', value: undefined },
    { label: '1', value: 1 },
    { label: '2', value: 2 },
    { label: '3', value: 3 },
    { label: '4+', value: 4 }
  ];

  // Price pins positioned from real listing coordinates, clamped so pins stay
  // fully inside the map panel (the pin is centered on its point).
  const pins = $derived.by(() => {
    const items = data.items.filter(
      (l): l is Listing & { lat: number; lng: number } =>
        typeof l.lat === 'number' && typeof l.lng === 'number'
    );
    if (items.length === 0) return [];
    const lats = items.map((l) => l.lat);
    const lngs = items.map((l) => l.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const latSpan = maxLat - minLat || 1;
    const lngSpan = maxLng - minLng || 1;
    const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
    return items.slice(0, 8).map((l) => ({
      id: l.id,
      price: formatPriceShort(l.price_bdt, l.kind),
      left: clamp(12 + ((l.lng - minLng) / lngSpan) * 76, 12, 88),
      top: clamp(10 + ((maxLat - l.lat) / latSpan) * 80, 10, 90)
    }));
  });

  const heading = $derived(
    `${data.total} ${data.total === 1 ? 'home' : 'homes'}${
      data.filters.area ? ` in ${data.filters.area}` : ' in Dhaka'
    }`
  );
</script>

<svelte:head>
  <title>{heading} — Kuthuri</title>
</svelte:head>

<div class="container page">
  <button
    type="button"
    class="btn btn-outline filters-toggle"
    onclick={() => (showFilters = !showFilters)}
  >
    <Icon name="filter" size={16} />
    {showFilters ? 'Hide filters' : 'Show filters'}
  </button>

  <div class="search-layout">
    <aside
      class="filters card {showFilters ? 'open' : ''}"
      aria-label="Filters"
    >
      <div class="filters-head">
        <h2>Filters</h2>
        <button type="button" class="reset" onclick={reset}>Reset all</button>
      </div>

      <div class="filter-group">
        <h3>Listing type</h3>
        <div class="segmented-small">
          <button
            type="button"
            class={data.filters.kind === undefined ? 'active' : ''}
            onclick={() => setKind(undefined)}>Any</button
          >
          <button
            type="button"
            class={data.filters.kind === 'rent' ? 'active' : ''}
            onclick={() => setKind('rent')}>Rent</button
          >
          <button
            type="button"
            class={data.filters.kind === 'sale' ? 'active' : ''}
            onclick={() => setKind('sale')}>Buy</button
          >
        </div>
      </div>

      <div class="filter-group">
        <h3>Area</h3>
        <select
          class="select"
          aria-label="Area"
          value={data.filters.area ?? ''}
          onchange={(e) => setArea((e.currentTarget as HTMLSelectElement).value)}
        >
          <option value="">Any area</option>
          {#each AREAS as a (a)}
            <option value={a}>{a}</option>
          {/each}
        </select>
      </div>

      <div class="filter-group">
        <h3>Price (BDT)</h3>
        <div class="price-inputs">
          <input
            class="input"
            type="number"
            min="0"
            placeholder="Min"
            aria-label="Minimum price"
            value={data.filters.min_price ?? ''}
            onchange={onMinPrice}
          />
          <input
            class="input"
            type="number"
            min="0"
            placeholder="Max"
            aria-label="Maximum price"
            value={data.filters.max_price ?? ''}
            onchange={onMaxPrice}
          />
        </div>
      </div>

      <div class="filter-group">
        <h3>Bedrooms</h3>
        <div class="pills">
          {#each bedOptions as option (option.label)}
            <button
              type="button"
              class="pill {data.filters.beds === option.value ? 'active' : ''}"
              onclick={() => setBeds(option.value)}
            >
              {option.label}
            </button>
          {/each}
        </div>
      </div>

      <div class="filter-group">
        <h3>Property type</h3>
        <select
          class="select"
          aria-label="Property type"
          value={data.filters.property_type ?? ''}
          onchange={(e) => {
            const v = (e.currentTarget as HTMLSelectElement).value;
            setType(v === '' ? undefined : (v as PropertyType));
          }}
        >
          <option value="">Any type</option>
          {#each PROPERTY_TYPES as t (t)}
            <option value={t}>{t}</option>
          {/each}
        </select>
      </div>

      <div class="filter-group">
        <h3>Keyword</h3>
        <input
          class="input"
          type="search"
          placeholder="Title, road or area"
          aria-label="Keyword"
          value={data.filters.q ?? ''}
          oninput={onQueryInput}
        />
      </div>
    </aside>

    <section class="results" aria-label="Search results">
      <div class="results-head">
        <div>
          <h1>{heading}</h1>
          <p class="muted">Direct from verified homeowners, no broker fee</p>
        </div>
        {#if navigating.to}
          <span class="spinner" aria-label="Loading"></span>
        {/if}
      </div>

      {#if data.error}
        <div class="state-box">
          <h3>Could not load listings</h3>
          <p>{data.error}</p>
          <button type="button" class="btn btn-primary" onclick={reset}>Reset filters</button>
        </div>
      {:else if data.items.length === 0}
        <div class="state-box">
          <h3>No homes match these filters</h3>
          <p>Try widening your budget, area or bedroom count.</p>
          <button type="button" class="btn btn-primary" onclick={reset}>Reset filters</button>
        </div>
      {:else}
        <div class="grid-listings-2">
          {#each data.items as listing (listing.id)}
            <ListingCard {listing} />
          {/each}
        </div>
      {/if}
    </section>

    <aside class="map-wrap" aria-label="Map preview">
      <div class="map-panel">
        <svg class="map-lines" viewBox="0 0 400 560" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 110 H400" />
          <path d="M0 290 H400" />
          <path d="M0 450 H400" />
          <path d="M90 0 V560" />
          <path d="M260 0 V560" />
          <path d="M0 560 L400 190" />
          <path d="M330 0 L400 90" />
        </svg>

        <span class="map-label">
          <Icon name="pin" size={14} />
          {data.filters.area ?? 'Dhaka'}
        </span>

        {#each pins as pin (pin.id)}
          <a href="/listings/{pin.id}" class="map-pin" style="left: {pin.left}%; top: {pin.top}%;">
            {pin.price}
          </a>
        {/each}

        {#if pins.length === 0}
          <p class="map-empty">No pins for these filters</p>
        {/if}
      </div>
      <p class="map-caption">Map preview — MapLibre map coming with the live API</p>
    </aside>
  </div>
</div>

<style>
  .page {
    padding-top: 28px;
    padding-bottom: 24px;
  }

  .filters-toggle {
    display: none;
    margin-bottom: 16px;
  }

  .search-layout {
    display: grid;
    grid-template-columns: 300px minmax(0, 1fr) 380px;
    gap: 24px;
    align-items: start;
  }

  .filters {
    padding: 22px;
  }

  .filters-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 20px;
  }

  .filters-head h2 {
    font-size: 18px;
    color: var(--primary);
  }

  .reset {
    border: none;
    background: none;
    font-size: 12px;
    font-weight: 600;
    color: var(--terracotta);
    padding: 4px;
  }

  .reset:hover {
    color: var(--primary);
  }

  .filter-group {
    margin-bottom: 20px;
    padding-bottom: 20px;
    border-bottom: 1px solid var(--border);
  }

  .filter-group:last-child {
    border-bottom: none;
    margin-bottom: 0;
    padding-bottom: 0;
  }

  .filter-group h3 {
    font-size: 13px;
    font-weight: 700;
    margin-bottom: 10px;
  }

  .segmented-small {
    display: flex;
    gap: 4px;
    background: var(--canvas);
    border-radius: 9999px;
    padding: 4px;
  }

  .segmented-small button {
    flex: 1;
    border: none;
    background: transparent;
    border-radius: 9999px;
    padding: 7px 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--secondary);
  }

  .segmented-small button.active {
    background: var(--primary);
    color: var(--on-primary);
  }

  .price-inputs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  .pills {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .pill {
    border: none;
    border-radius: 9999px;
    background: var(--canvas);
    color: var(--secondary);
    font-size: 13px;
    font-weight: 600;
    padding: 7px 16px;
  }

  .pill.active {
    background: var(--primary);
    color: var(--on-primary);
  }

  .results-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 20px;
  }

  .results-head h1 {
    font-size: 24px;
    color: var(--primary);
  }

  .results-head p {
    font-size: 13px;
    margin-top: 2px;
  }

  .map-wrap {
    position: sticky;
    top: 90px;
  }

  .map-panel {
    position: relative;
    height: 520px;
    border-radius: var(--radius-card);
    overflow: hidden;
    background: linear-gradient(160deg, var(--sand) 0%, var(--tint) 100%);
    border: 1px solid var(--border);
    box-shadow: var(--shadow-sm);
  }

  .map-lines {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .map-lines path {
    stroke: rgba(255, 255, 255, 0.75);
    stroke-width: 10;
    fill: none;
  }

  .map-label {
    position: absolute;
    top: 12px;
    left: 12px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: rgba(14, 77, 58, 0.92);
    color: var(--on-primary);
    font-size: 12px;
    font-weight: 600;
    border-radius: 9999px;
    padding: 6px 12px;
  }

  .map-pin {
    position: absolute;
    transform: translate(-50%, -50%);
    background: var(--accent);
    color: var(--on-accent);
    font-size: 12px;
    font-weight: 700;
    border-radius: 9999px;
    padding: 6px 12px;
    box-shadow: var(--shadow-sm);
    white-space: nowrap;
    transition: transform 0.15s ease;
  }

  .map-pin:hover {
    transform: translate(-50%, -50%) scale(1.08);
  }

  .map-empty {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--secondary);
    font-size: 14px;
  }

  .map-caption {
    margin-top: 10px;
    font-size: 12px;
    color: var(--secondary);
    text-align: center;
  }

  @media (max-width: 1199px) {
    .search-layout {
      grid-template-columns: 1fr;
    }

    .filters-toggle {
      display: inline-flex;
    }

    .filters {
      display: none;
    }

    .filters.open {
      display: block;
    }

    .map-wrap {
      position: static;
    }

    .map-panel {
      height: 360px;
    }
  }

  @media (max-width: 640px) {
    .results-head h1 {
      font-size: 20px;
    }
  }
</style>
