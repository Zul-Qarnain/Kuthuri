<script lang="ts">
  import { onMount } from 'svelte';
  import {
    ensureFavoritesLoaded,
    favoriteIds,
    requestViewing,
    startConversation,
    toggleFavorite
  } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { formatPrice, initials } from '$lib/format';
  import { imgFallback } from '$lib/image';
  import Icon from '$lib/components/Icon.svelte';
  import ListingCard from '$lib/components/ListingCard.svelte';
  import MapView from '$lib/components/MapView.svelte';
  import OffersPanel from '$lib/components/OffersPanel.svelte';
  import ReviewsPanel from '$lib/components/ReviewsPanel.svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
  const listing = $derived(data.listing);

  let selectedImage = $state<string | null>(null);
  const mainImage = $derived(selectedImage ?? listing.images[0]);
  let saved = $derived($favoriteIds.has(listing.id));

  // viewing request form
  let viewDate = $state('');
  let viewMessage = $state('');
  let viewingState = $state<'idle' | 'submitting' | 'sent' | 'error'>('idle');
  let viewingError = $state('');

  // message owner form
  let message = $state('');
  let messageState = $state<'idle' | 'submitting' | 'sent' | 'error'>('idle');
  let messageError = $state('');
  let conversationId = $state('');

  // reset per-listing UI state when navigating between listings
  $effect(() => {
    const id = listing.id;
    if (!id) return;
    selectedImage = null;
    viewingState = 'idle';
    viewingError = '';
    messageState = 'idle';
    messageError = '';
    conversationId = '';
  });

  onMount(() => {
    ensureFavoritesLoaded();
  });

  async function submitViewing() {
    if (!viewDate) {
      viewingState = 'error';
      viewingError = 'Choose a preferred date.';
      return;
    }
    viewingState = 'submitting';
    viewingError = '';
    try {
      await requestViewing(listing.id, {
        scheduled_at: new Date(viewDate).toISOString(),
        message: viewMessage.trim() || undefined
      });
      viewingState = 'sent';
    } catch (err) {
      viewingState = 'error';
      viewingError = err instanceof Error ? err.message : 'Could not send the request.';
    }
  }

  async function sendMessage() {
    if (!message.trim()) return;
    messageState = 'submitting';
    messageError = '';
    try {
      const conversation = await startConversation(listing.id, message.trim());
      conversationId = conversation.id;
      messageState = 'sent';
      message = '';
    } catch (err) {
      messageState = 'error';
      messageError = err instanceof Error ? err.message : 'Could not send the message.';
    }
  }

  async function toggleSave() {
    await toggleFavorite(listing.id);
  }
</script>

<svelte:head>
  <title>{listing.title} — Kuthuri</title>
  <meta name="description" content={listing.description.slice(0, 150)} />
</svelte:head>

<div class="container page">
  <!-- Breadcrumb -->
  <nav class="breadcrumb" aria-label="Breadcrumb">
    <a href="/search">Homes</a>
    <Icon name="arrow" size={14} />
    <a href="/search?area={encodeURIComponent(listing.area)}">{listing.area}</a>
    <Icon name="arrow" size={14} />
    <span class="current">{listing.title}</span>
  </nav>

  <div class="layout">
    <!-- Left column -->
    <div class="main-col">
      <!-- Gallery -->
      <section class="gallery" aria-label="Property photos">
        <div class="main-photo">
          <img src={mainImage} alt={listing.title} loading="eager" {@attach imgFallback} />
          <span class="photo-count">{listing.images.length} photos</span>
        </div>
        {#if listing.images.length > 1}
          <div class="thumbs">
            {#each listing.images as image, i (image)}
              <button
                type="button"
                class="thumb {mainImage === image ? 'active' : ''}"
                aria-label="View photo {i + 1}"
                onclick={() => (selectedImage = image)}
              >
                <img src={image} alt="" {@attach imgFallback} />
              </button>
            {/each}
          </div>
        {/if}
      </section>

      <!-- Title & badges -->
      <div class="title-block">
        <div class="badges">
          {#if listing.owner.verified}
            <span class="badge badge-tint">
              <Icon name="shield" size={13} />
              Verified owner
            </span>
          {/if}
          <span class="badge badge-accent">{listing.kind === 'rent' ? 'For rent' : 'For sale'}</span>
          <span class="badge badge-terracotta">{listing.property_type}</span>
        </div>
        <h1>{listing.title}</h1>
        <p class="address">
          <Icon name="pin" size={18} />
          {listing.address}
        </p>
      </div>

      <!-- Price card -->
      <div class="card price-card">
        <div>
          <p class="price-label">{listing.kind === 'rent' ? 'Monthly rent' : 'Sale price'}</p>
          <p class="price-value">{formatPrice(listing)}</p>
        </div>
        <button
          type="button"
          class="btn {saved ? 'btn-primary' : 'btn-outline'}"
          onclick={toggleSave}
          aria-pressed={saved}
        >
          <Icon name="heart" size={18} filled={saved} />
          {saved ? 'Saved' : 'Save home'}
        </button>
      </div>

      <!-- Facts -->
      <div class="facts-grid">
        <div class="card fact">
          <Icon name="bed" size={20} />
          <span>{listing.beds} beds</span>
        </div>
        <div class="card fact">
          <Icon name="bath" size={20} />
          <span>{listing.baths} baths</span>
        </div>
        <div class="card fact">
          <Icon name="area" size={20} />
          <span>{listing.size_sqft.toLocaleString('en-IN')} sqft</span>
        </div>
        <div class="card fact">
          <Icon name="building" size={20} />
          <span>{listing.property_type}</span>
        </div>
      </div>

      <!-- Amenities -->
      {#if listing.amenities.length > 0}
        <section class="card panel">
          <h2>Building &amp; home amenities</h2>
          <div class="amenities-grid">
            {#each listing.amenities as amenity (amenity)}
              <div class="amenity">
                <span class="amenity-icon"><Icon name="check" size={16} /></span>
                <span>{amenity}</span>
              </div>
            {/each}
          </div>
        </section>
      {/if}

      <!-- Description -->
      <section class="card panel about">
        <span class="arch-deco about-deco"></span>
        <h2>About this home</h2>
        <p>{listing.description}</p>
      </section>

      <!-- Approximate location -->
      <section class="card panel location-panel">
        <div class="location-head">
          <h2>Location</h2>
          <span class="chip">Approximate</span>
        </div>
        <div class="listing-map">
          <MapView listings={[listing]} selectedId={listing.id} compact />
        </div>
        <p class="location-note">
          The pin is offset by a few hundred metres for homeowner privacy. The exact address is
          shared when you contact the owner.
        </p>
      </section>

      <OffersPanel {listing} />
      <ReviewsPanel {listing} />
    </div>

    <!-- Right column -->
    <aside class="side-col">
      <!-- Owner card -->
      <div class="card owner-card">
        <span class="owner-card-bar"></span>
        <div class="owner-head">
          <span class="owner-avatar">{initials(listing.owner.name)}</span>
          <div>
            <h3>{listing.owner.name}</h3>
            {#if listing.owner.verified}
              <span class="badge badge-tint owner-badge">
                <Icon name="shield" size={12} />
                Verified homeowner · NID checked
              </span>
            {/if}
          </div>
        </div>
        <p class="response-note">
          <Icon name="calendar" size={16} />
          Usually responds within a day
        </p>
        <div class="owner-actions">
          <a href="#viewing-form" class="btn btn-accent btn-block">
            <Icon name="calendar" size={18} />
            Request a viewing
          </a>
          <a href="#message-owner" class="btn btn-primary btn-block">
            <Icon name="chat" size={18} />
            Message owner
          </a>
        </div>
        <p class="safety-note">
          <Icon name="shield" size={16} />
          Never pay a deposit before viewing the home in person.
        </p>
      </div>

      <!-- Viewing request -->
      <div class="card panel form-card" id="viewing-form">
        <h2>Request a viewing</h2>
        {#if !auth.isAuthenticated}
          <p class="muted form-prompt">Sign in to request a viewing or message the owner.</p>
          <a href="/login" class="btn btn-primary btn-block">Sign in</a>
        {:else if viewingState === 'sent'}
          <div class="success-state">
            <span class="success-icon"><Icon name="check" size={22} /></span>
            <p><strong>Viewing request sent.</strong></p>
            <p class="muted">The owner will confirm your visit shortly.</p>
          </div>
        {:else}
          <form
            onsubmit={(e) => {
              e.preventDefault();
              submitViewing();
            }}
          >
            <div class="field">
              <label class="label" for="view-date">Preferred date</label>
              <input id="view-date" class="input" type="date" bind:value={viewDate} />
            </div>
            <div class="field">
              <label class="label" for="view-message">Message (optional)</label>
              <textarea
                id="view-message"
                class="textarea"
                placeholder="Hi, I'd like to visit this home this weekend."
                bind:value={viewMessage}
              ></textarea>
            </div>
            {#if viewingState === 'error'}
              <p class="form-error">{viewingError}</p>
            {/if}
            <button type="submit" class="btn btn-accent btn-block" disabled={viewingState === 'submitting'}>
              {viewingState === 'submitting' ? 'Sending…' : 'Send viewing request'}
            </button>
          </form>
        {/if}
      </div>

      <!-- Message owner -->
      <div class="card panel form-card" id="message-owner">
        <h2>Message owner</h2>
        {#if !auth.isAuthenticated}
          <p class="muted form-prompt">Sign in to chat with {listing.owner.name}.</p>
          <a href="/login" class="btn btn-primary btn-block">Sign in</a>
        {:else if messageState === 'sent'}
          <div class="success-state">
            <span class="success-icon"><Icon name="check" size={22} /></span>
            <p><strong>Message sent.</strong></p>
            <a href="/messages?c={conversationId}" class="link-arrow">
              Open conversation
              <Icon name="arrow" size={16} />
            </a>
          </div>
        {:else}
          <form
            onsubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
          >
            <div class="field">
              <label class="label" for="owner-message">Your message</label>
              <textarea
                id="owner-message"
                class="textarea"
                placeholder="Ask about availability, deposit or viewing times."
                bind:value={message}
              ></textarea>
            </div>
            {#if messageState === 'error'}
              <p class="form-error">{messageError}</p>
            {/if}
            <button type="submit" class="btn btn-primary btn-block" disabled={messageState === 'submitting' || !message.trim()}>
              {messageState === 'submitting' ? 'Sending…' : 'Send message'}
            </button>
          </form>
        {/if}
      </div>
    </aside>
  </div>

  <!-- Similar homes -->
  {#if data.similar.length > 0}
    <section class="similar">
      <div class="section-head">
        <h2>Similar homes in {listing.area}</h2>
        <a class="link-arrow" href="/search?area={encodeURIComponent(listing.area)}">
          View all in {listing.area}
          <Icon name="arrow" size={16} />
        </a>
      </div>
      <div class="grid-listings">
        {#each data.similar as item (item.id)}
          <ListingCard listing={item} />
        {/each}
      </div>
    </section>
  {/if}
</div>

<style>
  .page {
    padding-top: 24px;
    padding-bottom: 24px;
  }

  .breadcrumb {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    font-weight: 500;
    color: var(--secondary);
    margin-bottom: 20px;
    flex-wrap: wrap;
  }

  .breadcrumb a:hover {
    color: var(--primary);
  }

  .breadcrumb :global(svg) {
    color: var(--border);
    transform: rotate(0deg);
  }

  .breadcrumb .current {
    color: var(--ink);
    font-weight: 600;
  }

  .layout {
    display: grid;
    grid-template-columns: minmax(0, 8fr) minmax(0, 4fr);
    gap: 32px;
    align-items: start;
  }

  .main-col {
    display: flex;
    flex-direction: column;
    gap: 24px;
    min-width: 0;
  }

  .side-col {
    display: flex;
    flex-direction: column;
    gap: 20px;
    min-width: 0;
  }

  /* gallery */
  .gallery {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .main-photo {
    position: relative;
    border-radius: var(--radius-card);
    overflow: hidden;
    aspect-ratio: 16 / 10;
    background: var(--sand);
    box-shadow: var(--shadow-sm);
  }

  .main-photo img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .photo-count {
    position: absolute;
    bottom: 14px;
    right: 14px;
    background: rgba(255, 255, 255, 0.92);
    border-radius: 9999px;
    padding: 6px 14px;
    font-size: 12px;
    font-weight: 600;
    color: var(--ink);
  }

  .thumbs {
    display: flex;
    gap: 10px;
    overflow-x: auto;
    padding-bottom: 4px;
  }

  .thumb {
    border: 2px solid transparent;
    border-radius: 12px;
    overflow: hidden;
    padding: 0;
    width: 96px;
    height: 68px;
    flex-shrink: 0;
    background: var(--sand);
    opacity: 0.75;
    transition:
      opacity 0.15s ease,
      border-color 0.15s ease;
  }

  .thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .thumb.active {
    border-color: var(--primary);
    opacity: 1;
  }

  /* title */
  .title-block {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .title-block h1 {
    font-size: 30px;
    font-weight: 700;
    line-height: 1.25;
  }

  .address {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--secondary);
    font-size: 15px;
    font-weight: 500;
  }

  .address :global(svg) {
    color: var(--terracotta);
  }

  /* price */
  .price-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    padding: 24px;
    flex-wrap: wrap;
  }

  .price-label {
    font-size: 13px;
    color: var(--secondary);
    font-weight: 500;
    margin-bottom: 4px;
  }

  .price-value {
    font-size: 32px;
    font-weight: 800;
    color: var(--primary);
    letter-spacing: -0.01em;
  }

  /* facts */
  .facts-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 12px;
  }

  .fact {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 16px;
    font-size: 14px;
    font-weight: 700;
  }

  .fact :global(svg) {
    color: var(--primary);
  }

  /* panels */
  .panel {
    padding: 28px;
  }

  .panel h2 {
    font-size: 20px;
    margin-bottom: 18px;
  }

  .amenities-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 16px 24px;
  }

  .amenity {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 14px;
    font-weight: 600;
  }

  .amenity-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: var(--tint);
    color: var(--primary);
    flex-shrink: 0;
  }

  .about {
    position: relative;
    overflow: hidden;
  }

  .about-deco {
    width: 130px;
    height: 170px;
    top: -40px;
    right: -30px;
    background: var(--canvas);
    border: none;
    opacity: 0.8;
  }

  .about h2,
  .about p {
    position: relative;
  }

  .about p {
    color: var(--secondary);
    font-size: 15px;
    line-height: 1.75;
  }

  .location-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;
  }

  .location-head h2 {
    margin-bottom: 0;
  }

  .listing-map {
    height: 340px;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: var(--radius-control);
  }

  .location-note {
    margin-top: 12px;
    color: var(--secondary);
    font-size: 12px;
    line-height: 1.6;
  }

  /* owner card */
  .owner-card {
    position: relative;
    overflow: hidden;
    padding: 28px;
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .owner-card-bar {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 6px;
    background: var(--gradient-green);
  }

  .owner-head {
    display: flex;
    align-items: center;
    gap: 14px;
    padding-top: 6px;
  }

  .owner-avatar {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 56px;
    height: 56px;
    border-radius: 50%;
    background: var(--tint);
    color: var(--primary);
    font-size: 20px;
    font-weight: 800;
    flex-shrink: 0;
  }

  .owner-head h3 {
    font-size: 18px;
    margin-bottom: 6px;
  }

  .owner-badge {
    font-size: 11px;
  }

  .response-note {
    display: flex;
    align-items: center;
    gap: 8px;
    background: var(--canvas);
    border-radius: var(--radius-control);
    padding: 12px 16px;
    font-size: 13px;
    color: var(--secondary);
  }

  .response-note :global(svg) {
    color: var(--accent-dark);
  }

  .owner-actions {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .safety-note {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    border-top: 1px solid var(--border);
    padding-top: 16px;
    font-size: 12px;
    color: var(--secondary);
    line-height: 1.6;
  }

  .safety-note :global(svg) {
    color: var(--terracotta);
    flex-shrink: 0;
    margin-top: 1px;
  }

  /* forms */
  .form-card h2 {
    margin-bottom: 14px;
  }

  .form-card form {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .form-prompt {
    font-size: 14px;
    margin-bottom: 14px;
  }

  .form-error {
    font-size: 13px;
    color: #ba1a1a;
  }

  .success-state {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    font-size: 14px;
  }

  .success-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: var(--tint);
    color: var(--primary);
    margin-bottom: 4px;
  }

  /* similar */
  .similar {
    margin-top: 56px;
  }

  .similar .section-head h2 {
    font-size: 24px;
  }

  @media (max-width: 1024px) {
    .layout {
      grid-template-columns: 1fr;
    }

    .facts-grid {
      grid-template-columns: repeat(2, 1fr);
    }

    .amenities-grid {
      grid-template-columns: repeat(2, 1fr);
    }

    .title-block h1 {
      font-size: 24px;
    }

    .price-value {
      font-size: 26px;
    }
  }
</style>
