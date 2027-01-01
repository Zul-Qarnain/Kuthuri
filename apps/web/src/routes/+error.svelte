<script lang="ts">
  import { page } from '$app/state';
</script>

<svelte:head>
  <title>{page.status === 404 ? 'Not found' : 'Something went wrong'} — Kuthuri</title>
</svelte:head>

<div class="container" style="padding-top: 48px; padding-bottom: 48px;">
  <div class="state-box">
    <h3>{page.status === 404 ? 'Page not found' : 'Something went wrong'}</h3>
    <p>{page.error?.message ?? 'The page you are looking for does not exist.'}</p>
    <a href="/" class="btn btn-primary">Back to home</a>
  </div>
</div>
