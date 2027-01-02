<script lang="ts">
  import { auth } from '$lib/auth.svelte';
  import {
    notificationItems,
    readAllNotifications,
    readNotification,
    refreshNotifications,
    unreadNotificationCount
  } from '$lib/notification-store';
  import { t } from '$lib/i18n';
  import { timeAgo } from '$lib/format';
  import Icon from './Icon.svelte';

  let open = $state(false);
  let loading = $state(false);
  let error = $state('');

  $effect(() => {
    const userId = auth.user?.id ?? null;
    const token = auth.accessToken;
    if (!userId || !token) {
      notificationItems.set([]);
      unreadNotificationCount.set(0);
      return;
    }
    void refreshNotifications().catch(() => undefined);
  });

  async function toggle() {
    open = !open;
    if (!open) return;
    loading = true;
    error = '';
    try {
      await refreshNotifications();
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not load notifications.';
    } finally {
      loading = false;
    }
  }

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

<div class="notification-wrap">
  <button
    type="button"
    class="bell-button"
    aria-label={$t('nav.notifications')}
    aria-expanded={open}
    aria-controls="notifications-panel"
    onclick={toggle}
  >
    <Icon name="bell" size={19} />
    {#if $unreadNotificationCount > 0}
      <span class="unread-badge" aria-label={`${$unreadNotificationCount} unread notifications`}>
        {$unreadNotificationCount > 99 ? '99+' : $unreadNotificationCount}
      </span>
    {/if}
  </button>

  {#if open}
    <section
      id="notifications-panel"
      class="notification-panel card"
      aria-label="Notifications panel"
    >
      <header class="panel-head">
        <div>
          <h2>{$t('nav.notifications')}</h2>
          <p class="muted">{$unreadNotificationCount} unread</p>
        </div>
        <button type="button" class="close-button" aria-label="Close notifications" onclick={() => (open = false)}>
          <Icon name="close" size={17} />
        </button>
      </header>

      {#if error}
        <p class="panel-error" role="alert">{error}</p>
      {/if}

      {#if loading}
        <div class="panel-loading" aria-label="Loading notifications">
          <span class="skeleton"></span><span class="skeleton"></span><span class="skeleton"></span>
        </div>
      {:else if $notificationItems.length === 0}
        <div class="panel-empty">
          <Icon name="bell" size={24} />
          <p>No notifications yet.</p>
          <a href="/search" onclick={() => (open = false)}>Browse homes</a>
        </div>
      {:else}
        <div class="notification-list">
          {#each $notificationItems.slice(0, 5) as item (item.id)}
            <article class="notification-item {item.read_at ? 'read' : 'unread'}">
              <div class="notification-copy">
                <strong>{item.title}</strong>
                <p>{item.body}</p>
                <span>{timeAgo(item.created_at)}</span>
              </div>
              <div class="notification-actions">
                {#if item.link}
                  <a href={item.link} onclick={() => (open = false)}>Open</a>
                {/if}
                {#if !item.read_at}
                  <button type="button" onclick={() => markRead(item.id)}>Mark read</button>
                {/if}
              </div>
            </article>
          {/each}
        </div>
        <footer class="panel-footer">
          <a href="/notifications" onclick={() => (open = false)}>View all notifications</a>
          {#if $unreadNotificationCount > 0}
            <button type="button" onclick={markAll}>Mark all read</button>
          {/if}
        </footer>
      {/if}
    </section>
  {/if}
</div>

<style>
  .notification-wrap {
    position: relative;
    display: inline-flex;
  }

  .bell-button {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border: none;
    border-radius: 11px;
    background: transparent;
    color: var(--secondary);
  }

  .bell-button:hover,
  .bell-button[aria-expanded='true'] {
    background: var(--tint);
    color: var(--primary);
  }

  .unread-badge {
    position: absolute;
    top: -3px;
    right: -4px;
    min-width: 18px;
    height: 18px;
    padding: 0 4px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 9999px;
    background: var(--accent);
    color: var(--on-accent);
    font-size: 10px;
    font-weight: 800;
    box-shadow: 0 2px 6px rgba(8, 56, 42, 0.18);
  }

  .notification-panel {
    position: absolute;
    top: 44px;
    right: 0;
    z-index: 80;
    width: min(360px, calc(100vw - 32px));
    overflow: hidden;
    box-shadow: var(--shadow-lift);
  }

  .panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 18px;
    border-bottom: 1px solid var(--border);
  }

  .panel-head h2 {
    font-size: 16px;
    color: var(--primary);
  }

  .panel-head p {
    font-size: 12px;
    margin-top: 2px;
  }

  .close-button {
    display: inline-flex;
    border: none;
    background: transparent;
    color: var(--secondary);
    padding: 5px;
    border-radius: 8px;
  }

  .close-button:hover {
    background: var(--tint);
    color: var(--primary);
  }

  .notification-list {
    max-height: 390px;
    overflow-y: auto;
  }

  .notification-item {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    padding: 14px 18px;
    border-bottom: 1px solid var(--border);
  }

  .notification-item.unread {
    background: #f2f8f4;
  }

  .notification-item.read {
    opacity: 0.78;
  }

  .notification-copy {
    min-width: 0;
  }

  .notification-copy strong {
    display: block;
    font-size: 13px;
    color: var(--ink);
  }

  .notification-copy p {
    margin-top: 3px;
    font-size: 12px;
    color: var(--secondary);
    line-height: 1.45;
  }

  .notification-copy span {
    display: block;
    margin-top: 5px;
    font-size: 11px;
    color: var(--secondary);
  }

  .notification-actions {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 5px;
    flex-shrink: 0;
  }

  .notification-actions a,
  .notification-actions button,
  .panel-footer a,
  .panel-footer button {
    border: none;
    background: none;
    padding: 0;
    color: var(--primary);
    font-size: 11px;
    font-weight: 700;
    white-space: nowrap;
  }

  .notification-actions a:hover,
  .notification-actions button:hover,
  .panel-footer a:hover,
  .panel-footer button:hover {
    text-decoration: underline;
  }

  .panel-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 13px 18px;
    background: var(--canvas);
  }

  .panel-empty,
  .panel-loading {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 30px 20px;
    text-align: center;
    color: var(--secondary);
    font-size: 13px;
  }

  .panel-empty a {
    font-weight: 700;
  }

  .panel-error {
    padding: 10px 18px;
    color: #ba1a1a;
    font-size: 12px;
  }

  .skeleton {
    display: block;
    width: 100%;
    height: 42px;
    border-radius: 10px;
    background: linear-gradient(90deg, var(--sand), var(--tint), var(--sand));
    background-size: 200% 100%;
    animation: shimmer 1.4s infinite;
  }

  @keyframes shimmer {
    to { background-position: -200% 0; }
  }

  @media (max-width: 640px) {
    .notification-panel {
      position: fixed;
      top: 72px;
      right: 16px;
      left: 16px;
      width: auto;
    }
  }
</style>
