<script lang="ts">
  import { auth } from '$lib/auth.svelte';
  import { timeAgo } from '$lib/format';
  import { t } from '$lib/i18n';
  import Icon from '$lib/components/Icon.svelte';
  import {
    notificationItems,
    readAllNotifications,
    readNotification,
    refreshNotifications,
    unreadNotificationCount
  } from '$lib/notification-store';

  let loading = $state(true);
  let error = $state('');

  $effect(() => {
    const userId = auth.user?.id ?? null;
    const token = auth.accessToken;
    if (!userId || !token) {
      loading = false;
      notificationItems.set([]);
      unreadNotificationCount.set(0);
      return;
    }
    loading = true;
    error = '';
    void refreshNotifications()
      .catch((err) => {
        error = err instanceof Error ? err.message : 'Could not load notifications.';
      })
      .finally(() => {
        loading = false;
      });
  });

  async function markRead(id: string) {
    error = '';
    try {
      await readNotification(id);
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not update the notification.';
    }
  }

  async function markAll() {
    error = '';
    try {
      await readAllNotifications();
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not update notifications.';
    }
  }
</script>

<svelte:head>
  <title>Notifications — Kuthuri</title>
</svelte:head>

<div class="container page">
  <header class="page-head">
    <div>
      <p class="kicker">Your activity</p>
      <h1>{$t('nav.notifications')}</h1>
      <p class="muted">Viewing, message, listing, payment, review, and offer updates.</p>
    </div>
    {#if $unreadNotificationCount > 0}
      <button type="button" class="btn btn-outline btn-sm" onclick={markAll}>
        <Icon name="check" size={16} />
        Mark all read
      </button>
    {/if}
  </header>

  {#if !auth.isAuthenticated}
    <div class="state-box">
      <span class="state-icon"><Icon name="bell" size={26} /></span>
      <h3>Sign in to see your notifications</h3>
      <p>Your viewing, message, and listing updates will appear here.</p>
      <a href="/login" class="btn btn-primary">{$t('nav.signin')}</a>
    </div>
  {:else if loading}
    <div class="notification-skeletons" aria-label="Loading notifications">
      <span class="skeleton"></span><span class="skeleton"></span><span class="skeleton"></span>
    </div>
  {:else if error}
    <div class="state-box" role="alert">
      <h3>Could not load notifications</h3>
      <p>{error}</p>
      <button type="button" class="btn btn-primary" onclick={() => refreshNotifications()}>
        {$t('common.retry')}
      </button>
    </div>
  {:else}
    {#if $unreadNotificationCount === 0 && $notificationItems.length > 0}
      <p class="caught-up" aria-live="polite">
        <Icon name="check" size={16} />
        You are all caught up
      </p>
    {/if}

    {#if $notificationItems.length === 0}
      <div class="state-box">
        <span class="state-icon"><Icon name="bell" size={26} /></span>
        <h3>No notifications yet</h3>
        <p>When something happens on your listings or conversations, you will see it here.</p>
        <a href="/search" class="btn btn-primary">Browse homes</a>
      </div>
    {:else}
      <div class="notification-list">
        {#each $notificationItems as item (item.id)}
          <article class="notification-card card {item.read_at ? 'read' : 'unread'}">
            <span class="notification-icon"><Icon name="bell" size={20} /></span>
            <div class="notification-main">
              <div class="notification-title-row">
                <h2>{item.title}</h2>
                {#if !item.read_at}<span class="badge badge-accent">New</span>{/if}
              </div>
              <p>{item.body}</p>
              <span class="notification-time">{timeAgo(item.created_at)}</span>
              <div class="notification-actions">
                {#if item.link}
                  <a href={item.link} class="link-arrow" onclick={() => markRead(item.id)}>
                    Open update
                    <Icon name="arrow" size={15} />
                  </a>
                {/if}
                {#if !item.read_at}
                  <button type="button" class="mark-read" onclick={() => markRead(item.id)}>
                    Mark read
                  </button>
                {/if}
              </div>
            </div>
          </article>
        {/each}
      </div>
    {/if}
  {/if}
</div>

<style>
  .page {
    max-width: 900px;
    padding-top: 32px;
    padding-bottom: 24px;
  }

  .page-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
    margin-bottom: 24px;
    flex-wrap: wrap;
  }

  .kicker {
    color: var(--secondary);
    font-size: 13px;
    margin-bottom: 4px;
  }

  .page-head h1 {
    color: var(--primary);
    font-size: 28px;
  }

  .page-head .muted {
    margin-top: 5px;
    font-size: 14px;
  }

  .state-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 54px;
    height: 54px;
    margin: 0 auto 14px;
    border-radius: 50%;
    background: var(--tint);
    color: var(--primary);
  }

  .caught-up {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-bottom: 16px;
    padding: 11px 15px;
    border-radius: var(--radius-control);
    background: var(--tint);
    color: var(--primary);
    font-size: 13px;
    font-weight: 700;
  }

  .notification-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .notification-card {
    display: flex;
    align-items: flex-start;
    gap: 15px;
    padding: 20px;
  }

  .notification-card.unread {
    border-left: 4px solid var(--accent);
  }

  .notification-card.read {
    opacity: 0.78;
  }

  .notification-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 42px;
    height: 42px;
    flex-shrink: 0;
    border-radius: 13px;
    background: var(--tint);
    color: var(--primary);
  }

  .notification-main {
    min-width: 0;
    flex: 1;
  }

  .notification-title-row {
    display: flex;
    align-items: center;
    gap: 9px;
    flex-wrap: wrap;
  }

  .notification-title-row h2 {
    font-size: 16px;
  }

  .notification-main > p {
    margin-top: 5px;
    color: var(--secondary);
    font-size: 14px;
    line-height: 1.55;
  }

  .notification-time {
    display: block;
    margin-top: 7px;
    color: var(--secondary);
    font-size: 12px;
  }

  .notification-actions {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-top: 12px;
  }

  .mark-read {
    border: none;
    background: none;
    padding: 0;
    color: var(--primary);
    font-size: 12px;
    font-weight: 700;
  }

  .mark-read:hover {
    text-decoration: underline;
  }

  .notification-skeletons {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .skeleton {
    display: block;
    height: 104px;
    border-radius: var(--radius-card);
    background: linear-gradient(90deg, var(--sand), var(--tint), var(--sand));
    background-size: 200% 100%;
    animation: shimmer 1.4s infinite;
  }

  @keyframes shimmer {
    to { background-position: -200% 0; }
  }

  @media (max-width: 640px) {
    .page-head h1 {
      font-size: 24px;
    }

    .notification-card {
      padding: 16px;
    }
  }
</style>
