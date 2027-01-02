<script lang="ts">
  import { getConversations, getMyListings, getPayments, getViewings } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { formatDateTime, formatPrice } from '$lib/format';
  import { t } from '$lib/i18n';
  import { imgFallback } from '$lib/image';
  import Icon, { type IconName } from '$lib/components/Icon.svelte';
  import PaymentList from '$lib/components/PaymentList.svelte';
  import PromotionPanel from '$lib/components/PromotionPanel.svelte';
  import Sidebar from '$lib/components/Sidebar.svelte';
  import StatCard from '$lib/components/StatCard.svelte';
  import type { Conversation, Listing, Payment, Viewing } from '$lib/types';

  let myListings = $state<Listing[]>([]);
  let viewings = $state<Viewing[]>([]);
  let conversations = $state<Conversation[]>([]);
  let payments = $state<Payment[]>([]);
  let loading = $state(true);
  let error = $state('');

  const firstName = $derived(auth.user?.name.split(' ')[0] ?? 'there');

  const navItems: { label: string; href: string; icon: IconName }[] = [
    { label: 'Overview', href: '/owner', icon: 'home' },
    { label: 'My listings', href: '/owner#listings', icon: 'building' },
    { label: 'Add listing', href: '/owner/new', icon: 'plus' },
    { label: 'Payments', href: '/owner#payments', icon: 'credit-card' },
    { label: 'Viewings', href: '/owner#viewings', icon: 'calendar' },
    { label: 'Messages', href: '/messages', icon: 'message' }
  ];

  $effect(() => {
    // reload whenever the signed-in user changes
    const userId = auth.user?.id ?? null;
    void load(userId);
  });

  async function load(_userId: string | null) {
    loading = true;
    error = '';
    try {
      const [listings, views, convs, paymentItems] = await Promise.all([
        getMyListings(),
        getViewings(),
        getConversations(),
        getPayments()
      ]);
      myListings = listings;
      viewings = views;
      conversations = convs;
      payments = paymentItems;
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not load the owner dashboard.';
    } finally {
      loading = false;
    }
  }

  async function reloadPayments() {
    payments = await getPayments();
  }

  const activeCount = $derived(myListings.filter((l) => l.status === 'published').length);
  const pendingCount = $derived(myListings.filter((l) => l.status === 'pending').length);

  const STATUS_BADGES: Record<Listing['status'], { label: string; class: string }> = {
    published: { label: 'Active', class: 'badge-tint' },
    pending: { label: 'Pending review', class: 'badge-accent' },
    rejected: { label: 'Rejected', class: 'badge-terracotta' },
    draft: { label: 'Draft', class: 'chip' }
  };
</script>

<svelte:head>
  <title>Owner dashboard — Kuthuri</title>
</svelte:head>

<div class="container page">
  <div class="owner-layout">
    <Sidebar title={$t('dashboard.ownerPortal')} items={navItems} />

    <div class="owner-main">
      <header class="owner-head">
        <div>
          <p class="owner-kicker">Dhaka homeowner dashboard</p>
          <h1>{$t('dashboard.welcome', { name: firstName })}</h1>
        </div>
        <a href="/owner/new" class="btn btn-accent">
          <Icon name="plus" size={18} />
          {$t('dashboard.add')}
        </a>
      </header>

      {#if !auth.isAuthenticated}
        <div class="card notice">
          <div>
            <h3>Sign in as a homeowner</h3>
            <p class="muted">
              Sign in to publish listings under your name. Demo data is shown below meanwhile.
            </p>
          </div>
          <a href="/login" class="btn btn-primary btn-sm">Sign in</a>
        </div>
      {:else if !auth.isHomeowner && !auth.isAdmin}
        <div class="card notice">
          <div>
            <h3>Homeowner tools</h3>
            <p class="muted">
              Your account is a renter account. Sign in with a homeowner number to manage listings.
            </p>
          </div>
        </div>
      {/if}

      {#if loading}
        <div class="loading-row">
          <span class="spinner"></span><span class="muted">Loading your listings…</span>
        </div>
      {:else if error}
        <div class="state-box">
          <h3>Could not load the dashboard</h3>
          <p>{error}</p>
          <button type="button" class="btn btn-primary" onclick={() => load(null)}>Try again</button>
        </div>
      {:else}
        <section class="stats-grid" aria-label="Key metrics">
          <StatCard label="Active listings" value={activeCount} icon="building" tone="green" />
          <StatCard label="Pending review" value={pendingCount} icon="calendar" tone="accent" />
          <StatCard label="Viewings" value={viewings.length} icon="calendar" tone="terracotta" />
          <StatCard
            label="Inquiries"
            value={conversations.length}
            icon="message"
            tone="green"
          />
        </section>

        <PromotionPanel listings={myListings} oncreated={() => void reloadPayments()} />

        <section id="listings" class="section" aria-label="My listings">
          <div class="section-head">
            <div>
              <h2>{$t('dashboard.myListings')}</h2>
              <p>Your Dhaka properties and their review status.</p>
            </div>
            <a class="link-arrow" href="/owner/new">
              Add listing
              <Icon name="arrow" size={16} />
            </a>
          </div>

          {#if myListings.length === 0}
            <div class="state-box">
              <h3>No listings yet</h3>
              <p>Publish your first home for verified renters and buyers.</p>
              <a href="/owner/new" class="btn btn-accent">Add a listing</a>
            </div>
          {:else}
            <div class="listings-list">
              {#each myListings as listing (listing.id)}
                <a href="/listings/{listing.id}" class="card listing-row">
                  <span class="listing-thumb">
                    <img src={listing.images[0]} alt={listing.title} loading="lazy" {@attach imgFallback} />
                  </span>
                  <span class="listing-main">
                    <span class="listing-title-row">
                      <span class="listing-title">{listing.title}</span>
                      <span class="badge {STATUS_BADGES[listing.status].class}">
                        {STATUS_BADGES[listing.status].label}
                      </span>
                    </span>
                    <span class="listing-sub">
                      {listing.address} · {listing.size_sqft.toLocaleString('en-IN')} sqft
                    </span>
                  </span>
                  <span class="listing-price price">{formatPrice(listing)}</span>
                </a>
              {/each}
            </div>
          {/if}
        </section>

        <div id="payments">
          <PaymentList {payments} />
        </div>

        <section id="viewings" class="section" aria-label="Incoming viewings">
          <div class="section-head">
            <div>
              <h2>Incoming viewings</h2>
              <p>Viewing requests from renters and buyers.</p>
            </div>
          </div>

          {#if viewings.length === 0}
            <div class="state-box">
              <h3>No viewing requests yet</h3>
              <p>Requests will appear here as soon as someone asks to visit.</p>
            </div>
          {:else}
            <div class="list">
              {#each viewings as viewing (viewing.id)}
                <a href="/listings/{viewing.listing_id}" class="card list-row">
                  <span class="list-row-icon"><Icon name="calendar" size={20} /></span>
                  <span class="list-row-main">
                    <span class="list-row-title">{viewing.listing_title ?? 'Listing'}</span>
                    <span class="list-row-sub">
                      {#if viewing.scheduled_at}
                        {formatDateTime(viewing.scheduled_at)}
                      {:else}
                        Date to be confirmed
                      {/if}
                      {#if viewing.message}
                        · “{viewing.message}”
                      {/if}
                    </span>
                  </span>
                  <span class="badge {viewing.status === 'pending' ? 'badge-accent' : 'badge-tint'}">
                    {viewing.status}
                  </span>
                </a>
              {/each}
            </div>
          {/if}
        </section>
      {/if}
    </div>
  </div>
</div>

<style>
  .page {
    padding-top: 28px;
    padding-bottom: 24px;
  }

  .owner-layout {
    display: grid;
    grid-template-columns: 280px minmax(0, 1fr);
    gap: 24px;
    align-items: stretch;
  }

  .owner-main {
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .owner-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 24px;
    flex-wrap: wrap;
  }

  .owner-kicker {
    font-size: 13px;
    color: var(--secondary);
    margin-bottom: 4px;
  }

  .owner-head h1 {
    font-size: 28px;
    font-weight: 700;
  }

  .notice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    padding: 20px 24px;
    margin-bottom: 24px;
    background: var(--tint);
    border-color: transparent;
    flex-wrap: wrap;
  }

  .notice h3 {
    font-size: 16px;
    margin-bottom: 4px;
  }

  .notice p {
    font-size: 14px;
  }

  .loading-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 48px 0;
    justify-content: center;
  }

  .stats-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 20px;
    margin-bottom: 36px;
  }

  .section {
    margin-bottom: 36px;
    scroll-margin-top: 90px;
  }

  .section .section-head h2 {
    font-size: 22px;
  }

  .listings-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .listing-row {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 14px;
    color: var(--ink);
    transition:
      transform 0.15s ease,
      box-shadow 0.15s ease;
  }

  .listing-row:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow);
  }

  .listing-thumb {
    width: 96px;
    height: 72px;
    border-radius: 12px;
    overflow: hidden;
    flex-shrink: 0;
    background: var(--sand);
  }

  .listing-thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .listing-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .listing-title-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .listing-title {
    font-size: 15px;
    font-weight: 700;
  }

  .listing-sub {
    font-size: 13px;
    color: var(--secondary);
  }

  .listing-price {
    font-size: 16px;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .list-row {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 16px 18px;
    color: var(--ink);
    transition:
      transform 0.15s ease,
      box-shadow 0.15s ease;
  }

  .list-row:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow);
  }

  .list-row-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 42px;
    height: 42px;
    border-radius: var(--radius-control);
    background: var(--tint);
    color: var(--primary);
    flex-shrink: 0;
  }

  .list-row-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .list-row-title {
    font-size: 15px;
    font-weight: 700;
  }

  .list-row-sub {
    font-size: 13px;
    color: var(--secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  @media (max-width: 1024px) {
    .owner-layout {
      grid-template-columns: 1fr;
    }

    .stats-grid {
      grid-template-columns: repeat(2, 1fr);
    }
  }

  @media (max-width: 640px) {
    .stats-grid {
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    .owner-head h1 {
      font-size: 22px;
    }

    .listing-row {
      flex-wrap: wrap;
    }

    .listing-price {
      width: 100%;
      padding-left: 112px;
    }
  }
</style>
