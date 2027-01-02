<script lang="ts">
  import { goto } from '$app/navigation';
  import Icon from '$lib/components/Icon.svelte';
  import ListingCard from '$lib/components/ListingCard.svelte';
  import { imgFallback } from '$lib/image';
  import { AREAS, type ListingKind } from '$lib/types';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();

  let kind = $state<ListingKind>('rent');
  let area = $state('');
  let budget = $state('');
  let beds = $state('');

  const rentBudgets = [
    { label: 'Any budget', value: '' },
    { label: 'Up to ৳35,000', value: '35000' },
    { label: 'Up to ৳60,000', value: '60000' },
    { label: 'Up to ৳85,000', value: '85000' }
  ];
  const saleBudgets = [
    { label: 'Any budget', value: '' },
    { label: '৳85 lakh – ৳1.5 crore', value: '8500000-15000000' },
    { label: '৳1.5 – 2.5 crore', value: '15000000-25000000' },
    { label: 'Above ৳2.5 crore', value: '25000000-' }
  ];
  const budgets = $derived(kind === 'rent' ? rentBudgets : saleBudgets);

  function search() {
    const params = new URLSearchParams();
    params.set('kind', kind);
    if (area) params.set('area', area);
    if (budget) {
      if (budget.includes('-')) {
        const [min, max] = budget.split('-');
        if (min) params.set('min_price', min);
        if (max) params.set('max_price', max);
      } else {
        params.set('max_price', budget);
      }
    }
    if (beds) params.set('beds', beds);
    goto(`/search?${params.toString()}`);
  }

  const steps = [
    {
      title: 'Search verified homes',
      text: 'Browse rent and sale listings published directly by NID-verified owners.'
    },
    {
      title: 'Request a viewing',
      text: 'Pick a date, message the owner, and visit the home in person.'
    },
    {
      title: 'Move in with confidence',
      text: 'Negotiate terms directly with the owner — no hidden broker fee.'
    }
  ];

  const trust = [
    {
      icon: 'shield' as const,
      title: 'Verified owners',
      text: 'Every listing is published directly by the homeowner or an authorised family member.'
    },
    {
      icon: 'check' as const,
      title: 'NID checked',
      text: 'We verify National ID and utility bills before a home goes live on Kuthuri.'
    },
    {
      icon: 'key' as const,
      title: 'No hidden broker fee',
      text: 'Schedule viewings and negotiate rent or purchase terms directly with owners.'
    }
  ];
</script>

<svelte:head>
  <title>Kuthuri কুঠুরি — Find a home that feels like yours</title>
</svelte:head>

<!-- Hero -->
<section class="container hero-section">
  <div class="panel-green hero">
    <span class="arch-deco hero-deco-1"></span>
    <span class="arch-deco hero-deco-2"></span>

    <div class="hero-grid">
      <div class="hero-copy">
        <span class="hero-badge">
          <Icon name="shield" size={16} />
          Verified homeowners across Dhaka
        </span>
        <h1>Find a home that feels like yours</h1>
        <p class="hero-sub">
          Browse sunlit apartments directly from NID-verified owners in Dhanmondi, Banani, Uttara,
          and beyond with zero hidden broker fees.
        </p>

        <div class="segmented" role="group" aria-label="Listing type">
          <button
            type="button"
            class={kind === 'rent' ? 'active' : ''}
            onclick={() => ((kind = 'rent'), (budget = ''))}
          >
            Rent
          </button>
          <button
            type="button"
            class={kind === 'sale' ? 'active' : ''}
            onclick={() => ((kind = 'sale'), (budget = ''))}
          >
            Buy
          </button>
        </div>
      </div>

      <div class="hero-media">
        <div class="arch-photo">
          <img
            src="https://images.unsplash.com/photo-1522708323590-d8dbf17098e2?auto=format&fit=crop&w=1200&q=80"
            alt="A warm, sunlit Dhaka apartment living room with plants, teak furniture and a woven rug"
            loading="eager"
            {@attach imgFallback}
          />
        </div>
        <div class="trust-pill">
          <span class="trust-pill-icon"><Icon name="home" size={20} /></span>
          <div>
            <p class="trust-pill-label">Direct owner listings</p>
            <p class="trust-pill-value">{data.total} homes listed</p>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Overlapping search bar -->
  <form class="search-bar card" onsubmit={(e) => (e.preventDefault(), search())}>
    <div class="search-field">
      <Icon name="pin" size={22} />
      <div class="search-field-text">
        <label class="label" for="hero-area">Area</label>
        <select id="hero-area" class="select bare" bind:value={area}>
          <option value="">Any area</option>
          {#each AREAS as a (a)}
            <option value={a}>{a}</option>
          {/each}
        </select>
      </div>
    </div>
    <div class="search-field">
      <Icon name="star" size={22} />
      <div class="search-field-text">
        <label class="label" for="hero-budget">Budget</label>
        <select id="hero-budget" class="select bare" bind:value={budget}>
          {#each budgets as b (b.label)}
            <option value={b.value}>{b.label}</option>
          {/each}
        </select>
      </div>
    </div>
    <div class="search-field">
      <Icon name="bed" size={22} />
      <div class="search-field-text">
        <label class="label" for="hero-beds">Bedrooms</label>
        <select id="hero-beds" class="select bare" bind:value={beds}>
          <option value="">Any</option>
          <option value="1">1+ bed</option>
          <option value="2">2+ beds</option>
          <option value="3">3+ beds</option>
          <option value="4">4+ beds</option>
        </select>
      </div>
    </div>
    <button type="submit" class="btn btn-accent search-btn">
      <Icon name="search" size={18} />
      Search
    </button>
  </form>

  <!-- Mobile area chips -->
  <div class="area-chips">
    {#each AREAS as a (a)}
      <a class="chip" href="/search?area={encodeURIComponent(a)}">{a}</a>
    {/each}
  </div>
</section>

<!-- Popular neighbourhoods -->
<section class="container section" id="areas">
  <div class="section-head">
    <div>
      <h2>Popular Dhaka neighbourhoods</h2>
      <p>Explore verified apartments across the city's most sought-after blocks and avenues.</p>
    </div>
    <a class="link-arrow" href="/search">
      View all areas
      <Icon name="arrow" size={16} />
    </a>
  </div>
  <div class="area-grid">
    {#each data.areaCounts as { area: a, count } (a)}
      <a class="area-card card card-hover" href="/search?area={encodeURIComponent(a)}">
        <span class="area-icon"><Icon name="building" size={20} /></span>
        <span>
          <span class="area-name">{a}</span>
          <span class="area-count">{count} homes</span>
        </span>
      </a>
    {/each}
  </div>
</section>

<!-- Featured listings -->
<section class="container section">
  <div class="section-head">
    <div>
      <h2>Featured homes in Dhaka</h2>
      <p>Handpicked sunlit residences with verified ownership and transparent terms.</p>
    </div>
    <a class="link-arrow" href="/search">
      Browse all listings
      <Icon name="arrow" size={16} />
    </a>
  </div>

  {#if data.error}
    <div class="state-box">
      <h3>Could not load listings</h3>
      <p>{data.error}</p>
      <a href="/" class="btn btn-primary">Try again</a>
    </div>
  {:else if data.featured.length === 0}
    <div class="state-box">
      <h3>No listings yet</h3>
      <p>Check back soon — new verified homes are added every day.</p>
    </div>
  {:else}
    <div class="grid-listings">
      {#each data.featured as listing (listing.id)}
        <ListingCard {listing} />
      {/each}
    </div>
  {/if}
</section>

<!-- How it works -->
<section class="container section" id="how-it-works">
  <div class="section-head">
    <div>
      <h2>How Kuthuri works</h2>
      <p>From search to move-in, directly with verified owners.</p>
    </div>
  </div>
  <div class="steps-grid">
    {#each steps as step, i (step.title)}
      <div class="step-card card">
        <span class="step-number">{i + 1}</span>
        <h3>{step.title}</h3>
        <p>{step.text}</p>
      </div>
    {/each}
  </div>
</section>

<!-- Trust strip -->
<section class="container section">
  <div class="trust-strip">
    {#each trust as item (item.title)}
      <div class="trust-item">
        <span class="trust-icon"><Icon name={item.icon} size={24} /></span>
        <div>
          <h3>{item.title}</h3>
          <p>{item.text}</p>
        </div>
      </div>
    {/each}
  </div>
</section>

<style>
  .hero-section {
    padding-top: 20px;
  }

  .hero {
    padding: 48px 48px 96px;
  }

  .hero-deco-1 {
    width: 280px;
    height: 380px;
    top: -90px;
    left: -60px;
    background: rgba(255, 255, 255, 0.04);
  }

  .hero-deco-2 {
    width: 220px;
    height: 300px;
    bottom: -80px;
    right: 32%;
    background: rgba(8, 56, 42, 0.35);
    border-color: rgba(255, 255, 255, 0.08);
  }

  .hero-grid {
    position: relative;
    display: grid;
    grid-template-columns: 7fr 5fr;
    gap: 40px;
    align-items: center;
  }

  .hero-copy {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 22px;
  }

  .hero-badge {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.18);
    border-radius: 9999px;
    padding: 7px 16px;
    font-size: 13px;
    font-weight: 500;
    color: var(--tint);
  }

  .hero-badge :global(svg) {
    color: var(--accent);
  }

  .hero h1 {
    font-size: 52px;
    font-weight: 800;
    line-height: 1.12;
    color: #ffffff;
    max-width: 560px;
  }

  .hero-sub {
    font-size: 17px;
    line-height: 1.65;
    color: rgba(255, 255, 255, 0.82);
    max-width: 520px;
  }

  .segmented {
    display: inline-flex;
    gap: 4px;
    background: rgba(8, 56, 42, 0.55);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: var(--radius-control);
    padding: 5px;
  }

  .segmented button {
    border: none;
    background: transparent;
    color: rgba(255, 255, 255, 0.75);
    font-size: 14px;
    font-weight: 600;
    padding: 10px 26px;
    border-radius: 10px;
    transition: all 0.15s ease;
  }

  .segmented button.active {
    background: var(--accent);
    color: var(--on-accent);
    box-shadow: var(--shadow-sm);
  }

  .hero-media {
    position: relative;
    display: flex;
    justify-content: flex-end;
  }

  .arch-photo {
    width: 100%;
    max-width: 340px;
    aspect-ratio: 4 / 5;
    border-radius: 9999px 9999px 20px 20px;
    overflow: hidden;
    border: 4px solid rgba(255, 255, 255, 0.15);
    box-shadow: var(--shadow);
  }

  .arch-photo img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .trust-pill {
    position: absolute;
    bottom: -20px;
    left: -24px;
    display: flex;
    align-items: center;
    gap: 12px;
    background: var(--card);
    border-radius: 16px;
    padding: 14px 18px;
    box-shadow: var(--shadow);
  }

  .trust-pill-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--tint);
    color: var(--primary);
  }

  .trust-pill-label {
    font-size: 12px;
    color: var(--secondary);
    font-weight: 500;
  }

  .trust-pill-value {
    font-size: 14px;
    font-weight: 700;
    color: var(--primary);
  }

  .search-bar {
    position: relative;
    z-index: 20;
    display: grid;
    grid-template-columns: 4fr 3fr 3fr 2fr;
    gap: 14px;
    align-items: center;
    margin: -56px 48px 0;
    padding: 18px;
  }

  .search-field {
    display: flex;
    align-items: center;
    gap: 12px;
    background: var(--canvas);
    border-radius: var(--radius-control);
    padding: 10px 14px;
  }

  .search-field :global(svg) {
    color: var(--primary);
    flex-shrink: 0;
  }

  .search-field-text {
    flex: 1;
    min-width: 0;
  }

  .search-field .label {
    margin-bottom: 2px;
  }

  .select.bare {
    border: none;
    background: transparent;
    padding: 0;
    font-weight: 600;
    box-shadow: none;
    appearance: auto;
  }

  .select.bare:focus {
    box-shadow: none;
  }

  .search-btn {
    height: 100%;
    min-height: 52px;
    font-size: 16px;
  }

  .area-chips {
    display: none;
  }

  .section {
    padding-top: 56px;
  }

  .area-grid {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 16px;
  }

  .area-card {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 20px;
    color: var(--ink);
  }

  .area-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--canvas);
    color: var(--primary);
  }

  .area-card:hover .area-icon {
    background: var(--tint);
  }

  .area-name {
    display: block;
    font-weight: 700;
    font-size: 15px;
  }

  .area-count {
    display: block;
    font-size: 13px;
    font-weight: 600;
    color: var(--terracotta);
    margin-top: 2px;
  }

  .steps-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 24px;
  }

  .step-card {
    padding: 28px;
  }

  .step-number {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 800;
    font-size: 17px;
    margin-bottom: 16px;
  }

  .step-card h3 {
    font-size: 17px;
    margin-bottom: 8px;
  }

  .step-card p {
    font-size: 14px;
    color: var(--secondary);
    line-height: 1.6;
  }

  .trust-strip {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 32px;
    background: var(--sand);
    border: 1px solid var(--border);
    border-radius: 24px;
    padding: 36px;
  }

  .trust-item {
    display: flex;
    gap: 16px;
    align-items: flex-start;
  }

  .trust-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 48px;
    height: 48px;
    border-radius: var(--radius-control);
    background: var(--tint);
    color: var(--primary);
    flex-shrink: 0;
  }

  .trust-item:nth-child(2) .trust-icon {
    background: #fdeecb;
    color: #6f4600;
  }

  .trust-item:nth-child(3) .trust-icon {
    background: #fbe3d7;
    color: #783111;
  }

  .trust-item h3 {
    font-size: 16px;
    margin-bottom: 6px;
  }

  .trust-item p {
    font-size: 13px;
    color: var(--secondary);
    line-height: 1.6;
  }

  @media (max-width: 1024px) {
    .hero h1 {
      font-size: 40px;
    }

    .hero-grid {
      grid-template-columns: 1fr;
    }

    .hero-media {
      justify-content: center;
    }

    .search-bar {
      grid-template-columns: 1fr 1fr;
      margin: -40px 24px 0;
    }

    .area-grid {
      grid-template-columns: repeat(3, 1fr);
    }

    .steps-grid,
    .trust-strip {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 640px) {
    .hero {
      padding: 32px 24px 80px;
    }

    .hero h1 {
      font-size: 32px;
    }

    .hero-sub {
      font-size: 15px;
    }

    .trust-pill {
      left: 0;
    }

    .search-bar {
      grid-template-columns: 1fr;
      margin: -32px 16px 0;
      padding: 14px;
    }

    .area-chips {
      display: flex;
      gap: 8px;
      overflow-x: auto;
      padding: 16px 4px 4px;
      scrollbar-width: none;
    }

    .area-chips .chip {
      background: var(--card);
      border: 1px solid var(--border);
      color: var(--primary);
      font-weight: 600;
      padding: 8px 16px;
    }

    .area-grid {
      grid-template-columns: repeat(2, 1fr);
    }

    .section {
      padding-top: 40px;
    }

    .section-head {
      flex-direction: column;
      align-items: flex-start;
    }
  }
</style>
