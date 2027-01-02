<script lang="ts">
  import Icon, { type IconName } from './Icon.svelte';

  let {
    label,
    value,
    icon,
    tone = 'green'
  }: {
    label: string;
    value: string | number;
    icon: IconName;
    tone?: 'green' | 'accent' | 'terracotta';
  } = $props();
</script>

<div class="stat-card card">
  <span class="stat-icon {tone}">
    <Icon name={icon} size={22} />
  </span>
  <div class="stat-text">
    <p class="stat-value">{value}</p>
    <p class="stat-label">{label}</p>
  </div>
</div>

<style>
  .stat-card {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 20px;
  }

  .stat-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 48px;
    height: 48px;
    border-radius: var(--radius-control);
    flex-shrink: 0;
  }

  .stat-icon.green {
    background: var(--tint);
    color: var(--primary);
  }

  .stat-icon.accent {
    background: #fdeecb;
    color: #6f4600;
  }

  .stat-icon.terracotta {
    background: #fbe3d7;
    color: #783111;
  }

  .stat-text {
    min-width: 0;
  }

  .stat-value {
    font-size: 24px;
    font-weight: 800;
    color: var(--primary);
    letter-spacing: -0.01em;
    overflow-wrap: anywhere;
  }

  .stat-label {
    font-size: 13px;
    color: var(--secondary);
    margin-top: 2px;
  }
</style>
