<script lang="ts">
  let {
    light = false,
    size = 36
  }: { light?: boolean; size?: number } = $props();
</script>

<span class="logo {light ? 'light' : ''}">
  <svg
    width={size}
    height={size * 1.1}
    viewBox="0 0 40 44"
    fill="none"
    aria-hidden="true"
    class="mark"
  >
    <!-- arch / kuthuri niche mark -->
    <path
      d="M4 42V20a16 16 0 0 1 32 0v22h-8V20a8 8 0 0 0-16 0v22z"
      fill={light ? '#ffffff' : 'var(--primary)'}
    />
    <path d="M16 42V28a4 4 0 0 1 8 0v14z" fill="var(--accent)" />
  </svg>
  <span class="wordmark">
    <span class="latin">Kuthuri</span>
    <span class="bangla">কুঠুরি</span>
  </span>
</span>

<style>
  .logo {
    display: inline-flex;
    align-items: center;
    gap: 10px;
  }

  .mark {
    flex-shrink: 0;
  }

  .wordmark {
    display: inline-flex;
    align-items: baseline;
    gap: 7px;
    font-weight: 800;
    font-size: 20px;
    letter-spacing: -0.02em;
    color: var(--primary);
  }

  .bangla {
    font-size: 15px;
    font-weight: 600;
    color: var(--secondary);
  }

  .light .wordmark {
    color: #ffffff;
  }

  .light .bangla {
    color: rgba(255, 255, 255, 0.75);
  }
</style>
