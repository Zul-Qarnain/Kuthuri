<script lang="ts">
  import { page } from '$app/state';
  import { demoMode, logout } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { initials } from '$lib/format';
  import { locale, setLocale, t } from '$lib/i18n';
  import Icon from './Icon.svelte';
  import Logo from './Logo.svelte';
  import NotificationBell from './NotificationBell.svelte';

  const path = $derived(page.url.pathname);
  const kind = $derived(page.url.searchParams.get('kind'));

  function signOut() {
    logout();
  }
</script>

<header class="site-header">
  <div class="container header-inner">
    <a href="/" class="brand" aria-label="Kuthuri home">
      <Logo />
    </a>

    <nav class="main-nav" aria-label="Main">
      <a href="/search?kind=rent" class={path === '/search' && kind === 'rent' ? 'active' : ''}>{$t('nav.rent')}</a>
      <a href="/search?kind=sale" class={path === '/search' && kind === 'sale' ? 'active' : ''}>{$t('nav.buy')}</a>
      <a href="/#areas">{$t('nav.areas')}</a>
      <a href="/#how-it-works">{$t('nav.how')}</a>
    </nav>

    <div class="header-actions">
      {#if $demoMode}
        <span class="demo-pill">{$t('nav.demo')}</span>
      {/if}

      <button
        type="button"
        class="language-btn"
        aria-label={$t('nav.language')}
        onclick={() => setLocale($locale === 'en' ? 'bn' : 'en')}
      >
        {$locale === 'en' ? 'বাংলা' : 'English'}
      </button>

      {#if auth.isAuthenticated && auth.user}
        <NotificationBell />
        <a href={auth.dashboardPath} class="user-chip">
          <span class="avatar">{initials(auth.user.name)}</span>
          <span class="user-name">{auth.user.name}</span>
        </a>
        {#if auth.isHomeowner}
          <a href="/owner" class="role-link {path.startsWith('/owner') ? 'active' : ''}">{$t('nav.owner')}</a>
        {/if}
        {#if auth.isAdmin}
          <a href="/admin" class="role-link {path.startsWith('/admin') ? 'active' : ''}">{$t('nav.admin')}</a>
        {/if}
        <button type="button" class="icon-btn" title={$t('nav.signout')} aria-label={$t('nav.signout')} onclick={signOut}>
          <Icon name="logout" size={18} />
        </button>
      {:else}
        <a href="/login" class="signin">{$t('nav.signin')}</a>
      {/if}

      <a href="/owner/new" class="btn btn-primary btn-sm list-btn">
        <span class="cta-full">{$t('nav.list')}</span>
        <span class="cta-short">{$t('nav.listShort')}</span>
      </a>
    </div>
  </div>
</header>

<style>
  .site-header {
    position: sticky;
    top: 0;
    z-index: 50;
    background: rgba(247, 241, 229, 0.92);
    backdrop-filter: blur(12px);
    border-bottom: 1px solid var(--border);
  }

  .header-inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    padding-top: 14px;
    padding-bottom: 14px;
  }

  .brand {
    display: inline-flex;
  }

  .main-nav {
    display: flex;
    align-items: center;
    gap: 30px;
  }

  .main-nav a {
    font-size: 15px;
    font-weight: 500;
    color: var(--secondary);
    padding-bottom: 3px;
    border-bottom: 2px solid transparent;
    transition: color 0.15s ease;
  }

  .main-nav a:hover {
    color: var(--primary);
  }

  .main-nav a.active {
    color: var(--primary);
    font-weight: 600;
    border-bottom-color: var(--accent);
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .signin {
    font-size: 14px;
    font-weight: 600;
    color: var(--secondary);
  }

  .signin:hover {
    color: var(--primary);
  }

  .user-chip {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    font-weight: 600;
    color: var(--ink);
  }

  .avatar {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--tint);
    color: var(--primary);
    font-size: 12px;
    font-weight: 700;
  }

  .role-link {
    font-size: 14px;
    font-weight: 600;
    color: var(--secondary);
  }

  .role-link:hover,
  .role-link.active {
    color: var(--primary);
  }

  .icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: var(--secondary);
  }

  .icon-btn:hover {
    background: var(--tint);
    color: var(--primary);
  }

  .language-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 34px;
    padding: 5px 9px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--card);
    color: var(--primary);
    font-size: 12px;
    font-weight: 700;
    white-space: nowrap;
  }

  .language-btn:hover {
    background: var(--tint);
    border-color: var(--primary);
  }

  .list-btn {
    white-space: nowrap;
    flex-shrink: 0;
  }

  .cta-short {
    display: none;
  }

  @media (max-width: 900px) {
    .main-nav {
      display: none;
    }
  }

  @media (max-width: 640px) {
    .user-name,
    .user-chip,
    .role-link,
    .demo-pill,
    .header-actions > .icon-btn {
      display: none;
    }

    .cta-full {
      display: none;
    }

    .cta-short {
      display: inline;
    }

    .header-inner {
      gap: 12px;
    }

    .header-actions {
      gap: 8px;
    }
  }
</style>
