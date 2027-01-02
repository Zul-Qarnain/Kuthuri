<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import BottomNav from '$lib/components/BottomNav.svelte';
  import Footer from '$lib/components/Footer.svelte';
  import Header from '$lib/components/Header.svelte';
  import { initI18n, locale } from '$lib/i18n';

  let { children } = $props();

  onMount(initI18n);

  $effect(() => {
    document.documentElement.lang = $locale;
  });
</script>

<Header />
<main>
  {@render children()}
</main>
<Footer />
<BottomNav />
