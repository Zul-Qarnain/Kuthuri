<script lang="ts">
  import { page } from '$app/state';
  import Icon, { type IconName } from './Icon.svelte';
  import Logo from './Logo.svelte';

  let {
    title = 'Dashboard',
    items
  }: {
    title?: string;
    items: { label: string; href: string; icon: IconName }[];
  } = $props();

  const path = $derived(page.url.pathname);

  function isActive(href: string): boolean {
    return path === href || path.startsWith(href + '/');
  }
</script>

<aside class="sidebar panel-green">
  <span class="arch-deco deco-1"></span>
  <span class="arch-deco deco-2"></span>

  <div class="sidebar-head">
    <Logo light size={32} />
    <p class="sidebar-title">{title}</p>
  </div>

  <nav class="sidebar-nav" aria-label="Dashboard">
    {#each items as item (item.href)}
      <a href={item.href} class={isActive(item.href) ? 'active' : ''}>
        <Icon name={item.icon} size={18} />
        <span>{item.label}</span>
      </a>
    {/each}
  </nav>
</aside>

<style>
  .sidebar {
    display: flex;
    flex-direction: column;
    gap: 28px;
    padding: 28px 20px;
    min-height: 100%;
  }

  .deco-1 {
    width: 180px;
    height: 240px;
    top: -70px;
    right: -60px;
  }

  .deco-2 {
    width: 120px;
    height: 160px;
    bottom: -50px;
    left: -40px;
    background: rgba(255, 255, 255, 0.04);
  }

  .sidebar-head {
    display: flex;
    flex-direction: column;
    gap: 14px;
    position: relative;
  }

  .sidebar-title {
    font-size: 13px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.65);
  }

  .sidebar-nav {
    display: flex;
    flex-direction: column;
    gap: 6px;
    position: relative;
  }

  .sidebar-nav a {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 16px;
    border-radius: var(--radius-control);
    font-size: 14px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.75);
    transition:
      background 0.15s ease,
      color 0.15s ease;
  }

  .sidebar-nav a:hover {
    background: rgba(255, 255, 255, 0.08);
    color: #ffffff;
  }

  .sidebar-nav a.active {
    background: var(--accent);
    color: var(--on-accent);
  }
</style>
