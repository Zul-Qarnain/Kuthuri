<script lang="ts">
  import { page } from '$app/state';
  import { auth } from '$lib/auth.svelte';
  import Icon, { type IconName } from './Icon.svelte';

  const path = $derived(page.url.pathname);
  const profilePath = $derived(auth.isAuthenticated ? auth.dashboardPath : '/login');

  const items = $derived.by((): {
    label: string;
    href: string;
    icon: IconName;
    match: (p: string) => boolean;
  }[] => [
    { label: 'Home', href: '/', icon: 'home', match: (p) => p === '/' },
    { label: 'Search', href: '/search', icon: 'search', match: (p) => p.startsWith('/search') },
    { label: 'Saved', href: '/dashboard', icon: 'heart', match: (p) => p.startsWith('/dashboard') },
    {
      label: 'Messages',
      href: '/messages',
      icon: 'message',
      match: (p) => p.startsWith('/messages')
    },
    {
      label: 'Profile',
      href: profilePath,
      icon: 'user',
      match: (p) => p.startsWith('/owner') || p.startsWith('/admin') || p.startsWith('/login')
    }
  ]);
</script>

<nav class="bottom-nav" aria-label="Mobile">
  {#each items as item (item.label)}
    <a href={item.href} class={item.match(path) ? 'active' : ''}>
      <span class="pill">
        <Icon name={item.icon} size={20} filled={item.label === 'Saved' && item.match(path)} />
      </span>
      <span class="label">{item.label}</span>
    </a>
  {/each}
</nav>

<style>
  .bottom-nav {
    display: none;
  }

  @media (max-width: 820px) {
    .bottom-nav {
      display: flex;
      position: fixed;
      bottom: 0;
      left: 0;
      right: 0;
      z-index: 60;
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(12px);
      border-top: 1px solid var(--border);
      padding: 8px 12px calc(8px + env(safe-area-inset-bottom));
      justify-content: space-around;
    }

    .bottom-nav a {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      color: var(--secondary);
      font-size: 11px;
      font-weight: 600;
      padding: 2px 10px;
    }

    .pill {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 30px;
      border-radius: 9999px;
      transition: background 0.15s ease;
    }

    .bottom-nav a.active {
      color: var(--primary);
    }

    .bottom-nav a.active .pill {
      background: var(--accent);
      color: var(--on-accent);
    }
  }
</style>
