<script lang="ts">
  import { createListing, uploadListingImages } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { formatBdt } from '$lib/format';
  import Icon from '$lib/components/Icon.svelte';
  import {
    AMENITIES,
    AREAS,
    PROPERTY_TYPES,
    type ListingKind,
    type PropertyType
  } from '$lib/types';

  let form = $state({
    title: '',
    kind: 'rent' as ListingKind,
    property_type: 'Apartment' as PropertyType,
    price_bdt: 0 as number,
    area: '' as string,
    address: '',
    beds: 3 as number,
    baths: 2 as number,
    size_sqft: 0 as number,
    description: '',
    imageUrl: ''
  });

  let amenities = $state<string[]>([]);
  let errors = $state<Record<string, string>>({});
  let submitting = $state(false);
  let submitError = $state('');
  let uploadWarning = $state('');
  let selectedFiles = $state<File[]>([]);
  let submitted = $state(false);

  function selectFiles(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    selectedFiles = Array.from(input.files ?? []);
    uploadWarning = '';
  }

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!form.title.trim()) e.title = 'Give your listing a title.';
    if (!form.area) e.area = 'Choose an area.';
    if (!form.address.trim()) e.address = 'Enter the road / address.';
    if (!form.price_bdt || form.price_bdt <= 0) e.price = 'Enter a valid price in BDT.';
    if (!form.beds || form.beds < 1) e.beds = 'At least 1 bed.';
    if (!form.baths || form.baths < 1) e.baths = 'At least 1 bath.';
    if (!form.size_sqft || form.size_sqft < 100) e.size = 'Enter a valid size in sqft.';
    errors = e;
    return Object.keys(e).length === 0;
  }

  async function submit() {
    if (!validate()) return;
    submitting = true;
    submitError = '';
    uploadWarning = '';
    try {
      let images = form.imageUrl.trim() ? [form.imageUrl.trim()] : undefined;
      if (selectedFiles.length > 0) {
        try {
          const uploaded = await uploadListingImages(selectedFiles);
          images = [...uploaded, ...(images ?? [])];
        } catch {
          uploadWarning =
            'Photo upload is unavailable. You can still submit with a photo URL or the placeholder.';
        }
      }
      await createListing({
        title: form.title.trim(),
        kind: form.kind,
        property_type: form.property_type,
        price_bdt: form.price_bdt,
        area: form.area,
        address: form.address.trim(),
        beds: form.beds,
        baths: form.baths,
        size_sqft: form.size_sqft,
        description: form.description.trim(),
        amenities,
        images
      });
      submitted = true;
    } catch (err) {
      submitError = err instanceof Error ? err.message : 'Could not submit your listing.';
    } finally {
      submitting = false;
    }
  }
</script>

<svelte:head>
  <title>List your home — Kuthuri</title>
</svelte:head>

<div class="container page">
  <div class="new-layout">
    <!-- Green guidance panel -->
    <aside class="panel-green guide-panel">
      <span class="arch-deco deco-1"></span>
      <span class="arch-deco deco-2"></span>

      <div class="guide-top">
        <h1>List your home</h1>
        <p>Share your Dhaka apartment or house with verified renters and buyers.</p>
      </div>

      <ul class="guide-points">
        <li>
          <Icon name="shield" size={18} />
          <span>Published under your verified owner name</span>
        </li>
        <li>
          <Icon name="key" size={18} />
          <span>Connect directly — no hidden broker fee</span>
        </li>
        <li>
          <Icon name="eye" size={18} />
          <span>Every listing is reviewed before going live</span>
        </li>
      </ul>
    </aside>

    <!-- Form / success -->
    <main class="form-side">
      {#if !auth.isAuthenticated}
        <div class="card notice">
          <div>
            <h3>You are browsing in demo mode</h3>
            <p class="muted">
              Sign in with a homeowner number to publish under your name. Without sign-in, your
              listing is saved locally for the demo.
            </p>
          </div>
          <a href="/login" class="btn btn-primary btn-sm">Sign in</a>
        </div>
      {/if}

      {#if submitted}
        <div class="card success-card">
          <span class="success-icon"><Icon name="check" size={26} /></span>
          <h2>Submitted for review</h2>
          <p class="muted">
            Your listing “{form.title}” is pending review by the Kuthuri team. It will go live once
            approved.
          </p>
          <div class="success-actions">
            <a href="/owner" class="btn btn-primary">View my listings</a>
            <a href="/" class="btn btn-ghost">Back to home</a>
          </div>
        </div>
      {:else}
        <form
          class="listing-form"
          onsubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <!-- Kind toggle -->
          <div class="kind-row">
            <span class="label">I want to</span>
            <div class="segmented" role="group" aria-label="Listing type">
              <button
                type="button"
                class={form.kind === 'rent' ? 'active' : ''}
                onclick={() => (form.kind = 'rent')}>Rent out</button
              >
              <button
                type="button"
                class={form.kind === 'sale' ? 'active' : ''}
                onclick={() => (form.kind = 'sale')}>Sell</button
              >
            </div>
          </div>

          <!-- Property details -->
          <section class="card form-card">
            <h2>Property details</h2>
            <div class="form-grid">
              <div class="field span-2">
                <label class="label" for="f-title">Listing title</label>
                <input
                  id="f-title"
                  class="input"
                  type="text"
                  placeholder="e.g. Sunny 3-bed flat near Dhanmondi Lake"
                  bind:value={form.title}
                />
                {#if errors.title}<p class="field-error">{errors.title}</p>{/if}
              </div>

              <div class="field">
                <label class="label" for="f-type">Property type</label>
                <select id="f-type" class="select" bind:value={form.property_type}>
                  {#each PROPERTY_TYPES as t (t)}
                    <option value={t}>{t}</option>
                  {/each}
                </select>
              </div>

              <div class="field">
                <label class="label" for="f-area">Area</label>
                <select id="f-area" class="select" bind:value={form.area}>
                  <option value="" disabled>Choose area</option>
                  {#each AREAS as a (a)}
                    <option value={a}>{a}</option>
                  {/each}
                </select>
                {#if errors.area}<p class="field-error">{errors.area}</p>{/if}
              </div>

              <div class="field span-2">
                <label class="label" for="f-address">Road / address</label>
                <input
                  id="f-address"
                  class="input"
                  type="text"
                  placeholder="e.g. Road 9A, House 42, Dhanmondi"
                  bind:value={form.address}
                />
                {#if errors.address}<p class="field-error">{errors.address}</p>{/if}
              </div>

              <div class="field">
                <label class="label" for="f-beds">Beds</label>
                <input
                  id="f-beds"
                  class="input"
                  type="number"
                  min="1"
                  bind:value={form.beds}
                />
                {#if errors.beds}<p class="field-error">{errors.beds}</p>{/if}
              </div>

              <div class="field">
                <label class="label" for="f-baths">Baths</label>
                <input
                  id="f-baths"
                  class="input"
                  type="number"
                  min="1"
                  bind:value={form.baths}
                />
                {#if errors.baths}<p class="field-error">{errors.baths}</p>{/if}
              </div>

              <div class="field">
                <label class="label" for="f-size">Size (sqft)</label>
                <input
                  id="f-size"
                  class="input"
                  type="number"
                  min="100"
                  placeholder="e.g. 1650"
                  bind:value={form.size_sqft}
                />
                {#if errors.size}<p class="field-error">{errors.size}</p>{/if}
              </div>
            </div>
          </section>

          <!-- Pricing & description -->
          <section class="card form-card">
            <h2>Pricing &amp; description</h2>
            <div class="form-grid">
              <div class="field span-2">
                <label class="label" for="f-price">
                  {form.kind === 'rent' ? 'Monthly rent (BDT)' : 'Sale price (BDT)'}
                </label>
                <input
                  id="f-price"
                  class="input"
                  type="number"
                  min="0"
                  step="1000"
                  placeholder="e.g. 45000"
                  bind:value={form.price_bdt}
                />
                {#if form.price_bdt > 0}
                  <p class="field-hint">Preview: {formatBdt(form.price_bdt)}{form.kind === 'rent' ? '/month' : ''}</p>
                {/if}
                {#if errors.price}<p class="field-error">{errors.price}</p>{/if}
              </div>

              <div class="field span-2">
                <label class="label" for="f-desc">Description</label>
                <textarea
                  id="f-desc"
                  class="textarea"
                  placeholder="Describe the home, the building, and what makes it special."
                  bind:value={form.description}
                ></textarea>
              </div>

              <div class="field span-2">
                <label class="label" for="f-image">Photo URL (optional)</label>
                <input
                  id="f-image"
                  class="input"
                  type="url"
                  placeholder="https://… (a bright, daylight photo works best)"
                  bind:value={form.imageUrl}
                />
                <p class="field-hint">No photo? We will use a placeholder until you add one.</p>
              </div>

              <div class="field span-2">
                <label class="label" for="f-upload">Upload photos (optional)</label>
                <input
                  id="f-upload"
                  class="input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onchange={selectFiles}
                />
                <p class="field-hint">
                  JPEG, PNG, or WebP; up to 5 files of 5 MiB each. {selectedFiles.length > 0
                    ? `${selectedFiles.length} file(s) selected.`
                    : ''}
                </p>
              </div>
            </div>
          </section>

          <!-- Amenities -->
          <section class="card form-card">
            <h2>Amenities</h2>
            <div class="amenities-grid">
              {#each AMENITIES as amenity (amenity)}
                <label class="amenity-check">
                  <input type="checkbox" bind:group={amenities} value={amenity} />
                  <span>{amenity}</span>
                </label>
              {/each}
            </div>
          </section>

          {#if uploadWarning}
            <p class="field-hint">{uploadWarning}</p>
          {/if}

          {#if submitError}
            <p class="form-error">{submitError}</p>
          {/if}

          <div class="form-actions">
            <a href="/owner" class="btn btn-ghost">Cancel</a>
            <button type="submit" class="btn btn-accent" disabled={submitting}>
              {submitting ? 'Submitting…' : 'Submit for review'}
              <Icon name="arrow" size={18} />
            </button>
          </div>
        </form>
      {/if}
    </main>
  </div>
</div>

<style>
  .page {
    padding-top: 28px;
    padding-bottom: 24px;
  }

  .new-layout {
    display: grid;
    grid-template-columns: 320px minmax(0, 1fr);
    gap: 24px;
    align-items: start;
  }

  .guide-panel {
    padding: 32px 28px;
    display: flex;
    flex-direction: column;
    gap: 32px;
    position: sticky;
    top: 90px;
  }

  .deco-1 {
    width: 200px;
    height: 260px;
    top: -70px;
    right: -60px;
    background: rgba(255, 255, 255, 0.04);
  }

  .deco-2 {
    width: 160px;
    height: 220px;
    bottom: -60px;
    left: -50px;
    background: rgba(8, 56, 42, 0.35);
    border-color: rgba(255, 255, 255, 0.08);
  }

  .guide-top {
    position: relative;
  }

  .guide-top h1 {
    font-size: 26px;
    font-weight: 700;
    color: #ffffff;
    margin-bottom: 10px;
  }

  .guide-top p {
    font-size: 14px;
    color: rgba(255, 255, 255, 0.8);
    line-height: 1.6;
  }

  .guide-points {
    position: relative;
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .guide-points li {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    font-size: 13px;
    color: var(--tint);
    line-height: 1.5;
  }

  .guide-points :global(svg) {
    color: var(--accent);
    flex-shrink: 0;
    margin-top: 1px;
  }

  .form-side {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .notice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    padding: 20px 24px;
    background: var(--tint);
    border-color: transparent;
    flex-wrap: wrap;
  }

  .notice h3 {
    font-size: 16px;
    margin-bottom: 4px;
  }

  .notice p {
    font-size: 14px;
  }

  .listing-form {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .kind-row {
    display: flex;
    align-items: center;
    gap: 16px;
  }

  .kind-row .label {
    margin-bottom: 0;
  }

  .segmented {
    display: inline-flex;
    gap: 4px;
    background: var(--sand);
    border-radius: var(--radius-control);
    padding: 4px;
  }

  .segmented button {
    border: none;
    background: transparent;
    border-radius: 10px;
    padding: 9px 24px;
    font-size: 14px;
    font-weight: 600;
    color: var(--secondary);
  }

  .segmented button.active {
    background: var(--primary);
    color: var(--on-primary);
    box-shadow: var(--shadow-sm);
  }

  .form-card {
    padding: 26px;
  }

  .form-card h2 {
    font-size: 19px;
    color: var(--primary);
    margin-bottom: 20px;
  }

  .form-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 18px;
  }

  .span-2 {
    grid-column: span 2;
  }

  .field-hint {
    font-size: 12px;
    color: var(--secondary);
    margin-top: 6px;
  }

  .field-error {
    font-size: 12px;
    color: #ba1a1a;
    margin-top: 6px;
  }

  .amenities-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
  }

  .amenity-check {
    display: flex;
    align-items: center;
    gap: 10px;
    border: 1.5px solid var(--border);
    border-radius: var(--radius-control);
    padding: 12px 14px;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition:
      border-color 0.15s ease,
      background 0.15s ease;
  }

  .amenity-check:hover {
    border-color: var(--primary);
  }

  .amenity-check:has(input:checked) {
    border-color: var(--primary);
    background: var(--tint);
  }

  .amenity-check input {
    width: 16px;
    height: 16px;
    accent-color: var(--primary);
  }

  .form-error {
    font-size: 14px;
    color: #ba1a1a;
  }

  .form-actions {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
  }

  .success-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 14px;
    padding: 56px 32px;
  }

  .success-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 64px;
    height: 64px;
    border-radius: 50%;
    background: var(--tint);
    color: var(--primary);
  }

  .success-card h2 {
    font-size: 24px;
    color: var(--primary);
  }

  .success-card p {
    font-size: 15px;
    max-width: 440px;
    line-height: 1.6;
  }

  .success-actions {
    display: flex;
    gap: 12px;
    margin-top: 8px;
    flex-wrap: wrap;
    justify-content: center;
  }

  @media (max-width: 1024px) {
    .new-layout {
      grid-template-columns: 1fr;
    }

    .guide-panel {
      position: static;
    }
  }

  @media (max-width: 640px) {
    .form-grid {
      grid-template-columns: 1fr;
    }

    .span-2 {
      grid-column: span 1;
    }

    .amenities-grid {
      grid-template-columns: 1fr 1fr;
    }

    .form-card {
      padding: 20px;
    }
  }
</style>
