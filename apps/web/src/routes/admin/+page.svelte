<script lang="ts">
  import {
    approveListing,
    getAdminListings,
    getAdminStats,
    getAdminUsers,
    getPayments,
    rejectListing
  } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { formatPrice } from '$lib/format';
  import { t } from '$lib/i18n';
  import { imgFallback } from '$lib/image';
  import Icon, { type IconName } from '$lib/components/Icon.svelte';
  import PaymentList from '$lib/components/PaymentList.svelte';
  import Sidebar from '$lib/components/Sidebar.svelte';
  import StatCard from '$lib/components/StatCard.svelte';
  import type { AdminStats, Listing, Payment, User } from '$lib/types';

  let stats = $state<AdminStats | null>(null);
  let queue = $state<Listing[]>([]);
  let users = $state<User[]>([]);
  let payments = $state<Payment[]>([]);
  let loading = $state(true);
  let error = $state('');
  let actionError = $state('');
  let busyId = $state('');

  const navItems: { label: string; href: string; icon: IconName }[] = [
    { label: 'Overview', href: '/admin', icon: 'home' },
    { label: 'Moderation queue', href: '/admin#queue', icon: 'shield' },
    { label: 'Payments', href: '/admin#payments', icon: 'credit-card' },
    { label: 'Users', href: '/admin#users', icon: 'user' }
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
      const [s, pending, u, paymentItems] = await Promise.all([
        getAdminStats(),
        getAdminListings('pending'),
        getAdminUsers(),
        getPayments(true)
      ]);
      stats = s;
      queue = pending;
      users = u;
      payments = paymentItems;
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not load the admin console.';
    } finally {
      loading = false;
    }
  }

  async function moderate(listing: Listing, decision: 'approve' | 'reject') {
    busyId = listing.id;
    actionError = '';
    try {
      if (decision === 'approve') await approveListing(listing.id);
      else await rejectListing(listing.id);
      queue = queue.filter((l) => l.id !== listing.id);
      if (stats) {
        stats = {
          ...stats,
          pending: Math.max(0, stats.pending - 1),
          published: stats.published + (decision === 'approve' ? 1 : 0)
        };
      }
    } catch (err) {
      actionError = err instanceof Error ? err.message : 'Moderation action failed.';
    } finally {
      busyId = '';
    }
  }
</script>

<svelte:head>
  <title>Admin console — Kuthuri</title>
</svelte:head>

<div class="container page">
  <div class="admin-layout">
    <Sidebar title="System console" items={navItems} />

    <div class="admin-main">
      <header class="admin-head">
        <div>
          <p class="admin-kicker">Platform overview</p>
          <h1>{$t('dashboard.adminConsole')}</h1>
        </div>
      </header>

      {#if !auth.isAuthenticated}
        <div class="card notice">
          <div>
            <h3>Sign in with an admin account</h3>
            <p class="muted">
              Use demo number +8801700000003 on the sign-in page. Demo data is shown below
              meanwhile.
            </p>
          </div>
          <a href="/login" class="btn btn-primary btn-sm">Sign in</a>
        </div>
      {:else if !auth.isAdmin}
        <div class="card notice">
          <div>
            <h3>Admin access notice</h3>
            <p class="muted">
              You are signed in as {auth.user?.roles.join(', ')}. The console below is a demo
              preview — moderation actions are saved locally.
            </p>
          </div>
        </div>
      {/if}

      {#if loading}
        <div class="loading-row">
          <span class="spinner"></span><span class="muted">Loading platform stats…</span>
        </div>
      {:else if error}
        <div class="state-box">
          <h3>Could not load the console</h3>
          <p>{error}</p>
          <button type="button" class="btn btn-primary" onclick={() => load(null)}>Try again</button>
        </div>
      {:else}
        <section class="stats-grid" aria-label="Platform metrics">
          <StatCard
            label="Total listings"
            value={stats?.total_listings ?? 0}
            icon="building"
            tone="green"
          />
          <StatCard label="Pending review" value={stats?.pending ?? 0} icon="calendar" tone="accent" />
          <StatCard
            label="Published"
            value={stats?.published ?? 0}
            icon="check"
            tone="green"
          />
          <StatCard label="Users" value={stats?.users ?? 0} icon="user" tone="terracotta" />
        </section>

        {#if actionError}
          <p class="form-error action-error">{actionError}</p>
        {/if}

        <section id="queue" class="section" aria-label="Moderation queue">
          <div class="section-head">
            <div>
              <h2>Moderation queue</h2>
              <p>Verify ownership and details before listings go live.</p>
            </div>
            <span class="chip">{queue.length} pending</span>
          </div>

          {#if queue.length === 0}
            <div class="state-box">
              <h3>Queue is clear</h3>
              <p>No listings are awaiting review right now.</p>
            </div>
          {:else}
            <div class="queue-list">
              {#each queue as listing (listing.id)}
                <article class="card queue-row">
                  <span class="queue-thumb">
                    <img src={listing.images[0]} alt={listing.title} loading="lazy" {@attach imgFallback} />
                  </span>
                  <div class="queue-main">
                    <a href="/listings/{listing.id}" class="queue-title">{listing.title}</a>
                    <p class="queue-sub">
                      {listing.owner.name} · {listing.area} · {listing.size_sqft.toLocaleString('en-IN')}
                      sqft
                    </p>
                    <p class="queue-price price">{formatPrice(listing)}</p>
                  </div>
                  <div class="queue-actions">
                    <button
                      type="button"
                      class="btn btn-primary btn-sm"
                      disabled={busyId === listing.id}
                      onclick={() => moderate(listing, 'approve')}
                    >
                      <Icon name="check" size={15} />
                      Approve
                    </button>
                    <button
                      type="button"
                      class="btn btn-outline btn-sm reject-btn"
                      disabled={busyId === listing.id}
                      onclick={() => moderate(listing, 'reject')}
                    >
                      Reject
                    </button>
                  </div>
                </article>
              {/each}
            </div>
          {/if}
        </section>

        <div id="payments">
          <PaymentList {payments} title="All payments" />
        </div>

        <section id="users" class="section" aria-label="Users">
          <div class="section-head">
            <div>
              <h2>Users</h2>
              <p>Registered accounts and demo personas.</p>
            </div>
          </div>

          <div class="card table-card">
            <div class="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Phone</th>
                    <th>Roles</th>
                    <th>Verified</th>
                  </tr>
                </thead>
                <tbody>
                  {#each users as user (user.id)}
                    <tr>
                      <td class="cell-name">{user.name}</td>
                      <td class="cell-phone">{user.phone}</td>
                      <td>
                        <span class="chip">{user.roles.join(', ')}</span>
                      </td>
                      <td>
                        {#if user.verified}
                          <span class="badge badge-tint">
                            <Icon name="check" size={12} />
                            Verified
                          </span>
                        {:else}
                          <span class="muted">—</span>
                        {/if}
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </div>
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

  .admin-layout {
    display: grid;
    grid-template-columns: 280px minmax(0, 1fr);
    gap: 24px;
    align-items: stretch;
  }

  .admin-main {
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .admin-head {
    margin-bottom: 24px;
  }

  .admin-kicker {
    font-size: 13px;
    color: var(--secondary);
    margin-bottom: 4px;
  }

  .admin-head h1 {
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

  .action-error {
    margin-bottom: 16px;
  }

  .section {
    margin-bottom: 36px;
    scroll-margin-top: 90px;
  }

  .section .section-head h2 {
    font-size: 22px;
  }

  .queue-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .queue-row {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 14px;
    flex-wrap: wrap;
  }

  .queue-thumb {
    width: 96px;
    height: 72px;
    border-radius: 12px;
    overflow: hidden;
    flex-shrink: 0;
    background: var(--sand);
  }

  .queue-thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .queue-main {
    flex: 1;
    min-width: 200px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .queue-title {
    font-size: 15px;
    font-weight: 700;
    color: var(--ink);
  }

  .queue-title:hover {
    color: var(--primary);
  }

  .queue-sub {
    font-size: 13px;
    color: var(--secondary);
  }

  .queue-price {
    font-size: 15px;
  }

  .queue-actions {
    display: flex;
    gap: 8px;
    flex-shrink: 0;
  }

  .reject-btn {
    color: var(--terracotta);
    border-color: var(--terracotta);
  }

  .reject-btn:hover {
    background: #fbe3d7;
  }

  .table-card {
    overflow: hidden;
  }

  .table-scroll {
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }

  th {
    text-align: left;
    font-family: var(--font-label);
    font-size: 12px;
    font-weight: 600;
    color: var(--secondary);
    padding: 14px 20px;
    border-bottom: 1px solid var(--border);
    background: var(--canvas);
  }

  td {
    padding: 14px 20px;
    border-bottom: 1px solid var(--border);
    vertical-align: middle;
  }

  tbody tr:last-child td {
    border-bottom: none;
  }

  .cell-name {
    font-weight: 700;
  }

  .cell-phone {
    font-family: var(--font-label);
    color: var(--secondary);
    white-space: nowrap;
  }

  .form-error {
    font-size: 14px;
    color: #ba1a1a;
  }

  @media (max-width: 1024px) {
    .admin-layout {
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

    .admin-head h1 {
      font-size: 22px;
    }

    .queue-actions {
      width: 100%;
      padding-left: 112px;
    }
  }
</style>
