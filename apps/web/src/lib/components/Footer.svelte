<script lang="ts">
  import { t } from '$lib/i18n';
  import Logo from './Logo.svelte';

  const year = new Date().getFullYear();
</script>

<footer class="site-footer">
  <div class="container footer-inner">
    <div class="footer-brand">
      <Logo light />
      <p class="tagline">Verified homes for rent and sale across Dhaka.</p>
      <p class="copyright">© {year} Kuthuri (কুঠুরি). All rights reserved.</p>
    </div>
    <nav class="footer-nav" aria-label="Footer">
      <a href="/search?kind=rent">{$t('nav.rent')}</a>
      <a href="/search?kind=sale">{$t('nav.buy')}</a>
      <a href="/#areas">{$t('nav.areas')}</a>
      <a href="/#how-it-works">{$t('nav.how')}</a>
      <a href="/owner/new">{$t('nav.list')}</a>
      <a href="/login">{$t('nav.signin')}</a>
    </nav>
  </div>
</footer>

<style>
  .site-footer {
    background: var(--gradient-green);
    color: rgba(255, 255, 255, 0.85);
    margin-top: 64px;
  }

  .footer-inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 32px;
    padding-top: 44px;
    padding-bottom: 44px;
    flex-wrap: wrap;
  }

  .footer-brand {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .tagline {
    font-size: 14px;
    color: rgba(255, 255, 255, 0.7);
  }

  .copyright {
    font-size: 13px;
    color: rgba(255, 255, 255, 0.55);
  }

  .footer-nav {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 26px;
  }

  .footer-nav a {
    font-size: 14px;
    font-weight: 500;
    color: rgba(255, 255, 255, 0.8);
  }

  .footer-nav a:hover {
    color: #ffffff;
  }

  @media (max-width: 640px) {
    .footer-inner {
      flex-direction: column;
      align-items: flex-start;
    }
  }
</style>
