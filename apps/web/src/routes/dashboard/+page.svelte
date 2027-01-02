<script lang="ts">
  import { getConversations, getFavorites, getViewings, logout } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { capitalize, formatDateTime, timeAgo } from '$lib/format';
  import { t } from '$lib/i18n';
  import Icon from '$lib/components/Icon.svelte';
  import ListingCard from '$lib/components/ListingCard.svelte';
  import StatCard from '$lib/components/StatCard.svelte';
  import type { Conversation, Listing, Viewing } from '$lib/types';

  let favorites = $state<Listing[]>([]);
  let viewings = $state<Viewing[]>([]);
  let conversations = $state<Conversation[]>([]);
  let loading = $state(true);
  let error = $state('');

  const firstName = $derived(auth.user?.name.split(' ')[0] ?? 'there');

  $effect(() => {
    // reload whenever the signed-in user changes
    const userId = auth.user?.id ?? null;
    void load(userId);
  });

  async function load(_userId: string | null) {
    loading = true;
    error = '';
    try {
      const [favs, views, convs] = await Promise.all([
        getFavorites(),
        getViewings(),
        getConversations()
      ]);
      favorites = favs;
      viewings = views;
      conversations = convs;
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not load your dashboard.';
    } finally {
      loading = false;
    }
  }

  function signOut() {
    logout();
  }
</script>

<svelte:head>
  <title>My dashboard — Kuthuri</title>
</svelte:head>

<div class="container page">
  <header class="dash-head">
    <div>
      <p class="dash-kicker">{$t('dashboard.renterPortal')}</p>
      <h1>Assalamu alaikum, {firstName}</h1>
    </div>
    {#if auth.isAuthenticated}
      <button type="button" class="btn btn-outline btn-sm" onclick={signOut}>
        <Icon name="logout" size={16} />
        Sign out
      </button>
    {/if}
  </header>

  {#if !auth.isAuthenticated}
    <div class="card notice">
      <div>
        <h3>Sign in to personalize your dashboard</h3>
        <p class="muted">
          Save homes, request viewings and message owners. Demo data is shown below in the
          meantime.
        </p>
      </div>
      <a href="/login" class="btn btn-primary btn-sm">Sign in</a>
    </div>
  {/if}

  {#if loading}
    <div class="loading-row"><span class="spinner"></span><span class="muted">Loading your dashboard…</span></div>
  {:else if error}
    <div class="state-box">
      <h3>Could not load your dashboard</h3>
      <p>{error}</p>
      <button type="button" class="btn btn-primary" onclick={() => load(null)}>Try again</button>
    </div>
  {:else}
    <section class="stats-grid" aria-label="Account summary">
      <StatCard label="Saved homes" value={favorites.length} icon="heart" tone="terracotta" />
      <StatCard label="Viewings" value={viewings.length} icon="calendar" tone="accent" />
      <StatCard label="Conversations" value={conversations.length} icon="message" tone="green" />
      <div class="account-cell">
        <StatCard
          label="Account"
          value={auth.user ? capitalize(auth.user.roles[0]) : 'Guest'}
          icon="user"
          tone="green"
        />
      </div>
    </section>

    <section class="section" aria-label="Saved homes">
      <div class="section-head">
        <div>
          <h2>Saved homes</h2>
          <p>Homes you shortlisted while browsing.</p>
        </div>
        <a class="link-arrow" href="/search">
          Browse homes
          <Icon name="arrow" size={16} />
        </a>
      </div>
      {#if favorites.length === 0}
        <div class="state-box">
          <h3>No saved homes yet</h3>
          <p>Tap the heart on any listing to keep it here.</p>
          <a href="/search" class="btn btn-primary">Find a home</a>
        </div>
      {:else}
        <div class="grid-listings">
          {#each favorites as listing (listing.id)}
            <ListingCard {listing} />
          {/each}
        </div>
      {/if}
    </section>

    <div class="two-col">
      <section class="section" aria-label="My viewings">
        <div class="section-head">
          <div>
            <h2>My viewings</h2>
            <p>Viewing requests you have sent to owners.</p>
          </div>
        </div>
        {#if viewings.length === 0}
          <div class="state-box">
            <h3>No viewings yet</h3>
            <p>Open a listing and request a viewing to see it here.</p>
            <a href="/search" class="btn btn-primary">Browse homes</a>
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

      <section class="section" aria-label="Messages preview">
        <div class="section-head">
          <div>
            <h2>Messages</h2>
            <p>Recent conversations with owners.</p>
          </div>
          <a class="link-arrow" href="/messages">
            Open inbox
            <Icon name="arrow" size={16} />
          </a>
        </div>
        {#if conversations.length === 0}
          <div class="state-box">
            <h3>No conversations yet</h3>
            <p>Message an owner from any listing to start chatting.</p>
            <a href="/search" class="btn btn-primary">Browse homes</a>
          </div>
        {:else}
          <div class="list">
            {#each conversations as conversation (conversation.id)}
              <a href="/messages?c={conversation.id}" class="card list-row">
                <span class="list-row-icon"><Icon name="chat" size={20} /></span>
                <span class="list-row-main">
                  <span class="list-row-title">
                    {conversation.owner_name ?? 'Owner'}
                    <span class="list-row-sub-inline">· {conversation.listing_title ?? 'Listing'}</span>
                  </span>
                  <span class="list-row-sub">
                    {conversation.last_message ?? 'No messages yet'}
                  </span>
                </span>
                <span class="list-row-time">{timeAgo(conversation.updated_at)}</span>
              </a>
            {/each}
          </div>
        {/if}
      </section>
    </div>
  {/if}
</div>

<style>
  .page {
    padding-top: 32px;
    padding-bottom: 24px;
  }

  .dash-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 24px;
    flex-wrap: wrap;
  }

  .dash-kicker {
    font-size: 13px;
    color: var(--secondary);
    margin-bottom: 4px;
  }

  .dash-head h1 {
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
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 20px;
    margin-bottom: 40px;
  }

  /* Keeps StatCard as the direct grid item on desktop; on mobile the Account
     card spans both columns so the role label never overflows. */
  .account-cell {
    display: contents;
  }

  .section {
    margin-bottom: 40px;
  }

  .section .section-head h2 {
    font-size: 22px;
  }

  .two-col {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 32px;
    align-items: start;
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

  .list-row-sub-inline {
    font-weight: 500;
    color: var(--secondary);
    font-size: 13px;
  }

  .list-row-sub {
    font-size: 13px;
    color: var(--secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .list-row-time {
    font-size: 12px;
    color: var(--secondary);
    flex-shrink: 0;
  }

  @media (max-width: 1024px) {
    .stats-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .two-col {
      grid-template-columns: 1fr;
      gap: 0;
    }
  }

  @media (max-width: 640px) {
    .stats-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }

    .account-cell {
      display: block;
      grid-column: 1 / -1;
    }

    .dash-head h1 {
      font-size: 22px;
    }
  }
</style>
