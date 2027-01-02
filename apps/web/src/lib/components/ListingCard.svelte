<script lang="ts">
  import { onMount } from 'svelte';
  import { ensureFavoritesLoaded, favoriteIds, toggleFavorite } from '$lib/api';
  import { formatPrice } from '$lib/format';
  import { t } from '$lib/i18n';
  import { imgFallback } from '$lib/image';
  import type { Listing } from '$lib/types';
  import Icon from './Icon.svelte';

  let { listing }: { listing: Listing } = $props();

  let saved = $derived($favoriteIds.has(listing.id));

  onMount(() => {
    ensureFavoritesLoaded();
  });

  async function toggle(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    await toggleFavorite(listing.id);
  }
</script>

<a href="/listings/{listing.id}" class="listing-card card card-hover">
  <div class="photo">
    <img src={listing.images[0]} alt={listing.title} loading="lazy" {@attach imgFallback} />
    {#if listing.owner.verified}
      <span class="badge badge-verified verified">
        <Icon name="shield" size={13} />
        {$t('listing.verified')}
      </span>
    {/if}
    <button
      type="button"
      class="heart {saved ? 'saved' : ''}"
      aria-label={saved ? 'Remove from saved homes' : $t('listing.save')}
      aria-pressed={saved}
      onclick={toggle}
    >
      <Icon name="heart" size={18} filled={saved} />
    </button>
  </div>

  <div class="body">
    <div class="price-row">
      <span class="price">{formatPrice(listing)}</span>
      <span class="chip kind-chip">{listing.kind === 'rent' ? $t('listing.forRent') : $t('listing.forSale')}</span>
    </div>
    <h3 class="title">{listing.title}</h3>
    <p class="address">
      <Icon name="pin" size={14} />
      <span>{listing.address}</span>
    </p>
    {#if listing.amenities.length > 0}
      <div class="chips">
        {#each listing.amenities.slice(0, 2) as amenity (amenity)}
          <span class="chip">{amenity}</span>
        {/each}
      </div>
    {/if}
    <div class="facts">
      <span><Icon name="bed" size={16} /> {$t('listing.beds', { count: listing.beds })}</span>
      <span><Icon name="bath" size={16} /> {$t('listing.baths', { count: listing.baths })}</span>
      <span><Icon name="area" size={16} /> {$t('listing.sqft', { count: listing.size_sqft.toLocaleString('en-IN') })}</span>
    </div>
  </div>
</a>

<style>
  .listing-card {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    color: var(--ink);
  }

  .photo {
    position: relative;
    aspect-ratio: 16 / 11;
    overflow: hidden;
    background: var(--sand);
  }

  .photo img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 0.3s ease;
  }

  .listing-card:hover .photo img {
    transform: scale(1.03);
  }

  .verified {
    position: absolute;
    top: 14px;
    left: 14px;
  }

  .heart {
    position: absolute;
    top: 14px;
    right: 14px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border: none;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.92);
    color: var(--secondary);
    box-shadow: var(--shadow-sm);
    transition:
      color 0.15s ease,
      transform 0.15s ease;
  }

  .heart:hover {
    color: var(--terracotta);
    transform: scale(1.08);
  }

  .heart.saved {
    color: var(--terracotta);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 20px;
    flex: 1;
  }

  .price-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }

  .price {
    font-size: 20px;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .kind-chip {
    background: var(--tint);
    color: var(--tint-ink);
    font-weight: 600;
    flex-shrink: 0;
  }

  .title {
    font-size: 16px;
    font-weight: 700;
    line-height: 1.35;
  }

  .address {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 13px;
    color: var(--secondary);
  }

  .address :global(svg) {
    color: var(--terracotta);
    flex-shrink: 0;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .facts {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 6px 8px;
    margin-top: auto;
    padding-top: 14px;
    border-top: 1px solid var(--border);
    font-size: 13px;
    font-weight: 500;
    color: var(--secondary);
  }

  .facts span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
  }

  .facts :global(svg) {
    color: var(--primary);
  }
</style>
