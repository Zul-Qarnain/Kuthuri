<script lang="ts">
  import { createReview, demoMode, getReviews, respondToReview } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { formatDateTime } from '$lib/format';
  import Icon from './Icon.svelte';
  import type { Listing, Review } from '$lib/types';

  let { listing }: { listing: Listing } = $props();

  let reviews = $state<Review[]>([]);
  let average = $state(0);
  let loading = $state(true);
  let error = $state('');
  let rating = $state(5);
  let comment = $state('');
  let submitting = $state(false);
  let submitted = $state(false);
  let responseDrafts = $state<Record<string, string>>({});
  let respondingId = $state('');

  const canManage = $derived(
    auth.isAdmin ||
      auth.user?.id === listing.owner.id ||
      ($demoMode && auth.isHomeowner)
  );
  const canReview = $derived(
    auth.isAuthenticated && auth.hasRole('customer') && !canManage
  );

  $effect(() => {
    const listingId = listing.id;
    const userId = auth.user?.id ?? null;
    void load(listingId, userId);
  });

  async function load(listingId: string, _userId: string | null) {
    loading = true;
    error = '';
    try {
      const result = await getReviews(listingId);
      reviews = result.items;
      average = result.average_rating;
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not load reviews.';
    } finally {
      loading = false;
    }
  }

  async function submitReview() {
    if (!comment.trim()) {
      error = 'Write a comment before submitting your review.';
      return;
    }
    submitting = true;
    error = '';
    submitted = false;
    try {
      await createReview(listing.id, rating, comment);
      comment = '';
      rating = 5;
      submitted = true;
      await load(listing.id, auth.user?.id ?? null);
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not submit your review.';
    } finally {
      submitting = false;
    }
  }

  async function respond(review: Review) {
    const response = responseDrafts[review.id]?.trim();
    if (!response) {
      error = 'Write a response before submitting.';
      return;
    }
    respondingId = review.id;
    error = '';
    try {
      await respondToReview(review.id, response);
      responseDrafts[review.id] = '';
      await load(listing.id, auth.user?.id ?? null);
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not save the response.';
    } finally {
      respondingId = '';
    }
  }
</script>

<section class="card engagement-panel" id="reviews" aria-labelledby="reviews-title">
  <div class="engagement-head">
    <div>
      <h2 id="reviews-title">Reviews</h2>
      <p class="muted">Experiences from renters and buyers.</p>
    </div>
    {#if reviews.length > 0}
      <span class="rating-summary">
        <Icon name="star" size={17} filled />
        {average.toFixed(1)} · {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}
      </span>
    {/if}
  </div>

  {#if error}
    <p class="form-error" role="alert">{error}</p>
  {/if}
  {#if submitted}
    <p class="success-message" aria-live="polite">Your review was submitted.</p>
  {/if}

  {#if loading}
    <div class="review-skeletons" aria-label="Loading reviews">
      <span class="skeleton"></span><span class="skeleton"></span>
    </div>
  {:else if reviews.length === 0}
    <div class="engagement-empty">
      <Icon name="star" size={23} />
      <h3>No reviews yet</h3>
      <p>Reviews appear after a customer has requested a viewing or started a conversation.</p>
    </div>
  {:else}
    <div class="review-list">
      {#each reviews as review (review.id)}
        <article class="review-item">
          <div class="review-meta">
            <span class="review-stars" aria-label={`${review.rating} out of 5 stars`}>
              {#each Array(review.rating) as _}
                <Icon name="star" size={15} filled />
              {/each}
            </span>
            <span>{formatDateTime(review.created_at)}</span>
          </div>
          <p class="review-comment">{review.comment}</p>
          {#if review.response}
            <div class="owner-response">
              <strong>Response from the homeowner</strong>
              <p>{review.response}</p>
            </div>
          {:else if canManage}
            <form
              class="response-form"
              onsubmit={(event) => {
                event.preventDefault();
                void respond(review);
              }}
            >
              <label class="label" for="response-{review.id}">Your response</label>
              <textarea
                id="response-{review.id}"
                class="textarea"
                bind:value={responseDrafts[review.id]}
                placeholder="Thank the reviewer or clarify the listing details."
              ></textarea>
              <button type="submit" class="btn btn-outline btn-sm" disabled={respondingId === review.id}>
                {respondingId === review.id ? 'Saving…' : 'Send response'}
              </button>
            </form>
          {/if}
        </article>
      {/each}
    </div>
  {/if}

  {#if canReview}
    <form
      class="review-form"
      onsubmit={(event) => {
        event.preventDefault();
        void submitReview();
      }}
    >
      <h3>Write a review</h3>
      <div class="field">
        <label class="label" for="review-rating">Rating</label>
        <select id="review-rating" class="select" bind:value={rating}>
          {#each [5, 4, 3, 2, 1] as value (value)}
            <option value={value}>{value} out of 5</option>
          {/each}
        </select>
      </div>
      <div class="field">
        <label class="label" for="review-comment">Comment</label>
        <textarea
          id="review-comment"
          class="textarea"
          bind:value={comment}
          placeholder="How was the home and the owner?"
        ></textarea>
      </div>
      <p class="form-hint">A viewing request or conversation with the owner is required.</p>
      <button type="submit" class="btn btn-primary" disabled={submitting}>
        {submitting ? 'Submitting…' : 'Submit review'}
      </button>
    </form>
  {:else if !auth.isAuthenticated}
    <div class="signin-prompt">
      <p>Sign in as a customer to review this home after an interaction.</p>
      <a href="/login" class="btn btn-outline btn-sm">Sign in</a>
    </div>
  {/if}
</section>

<style>
  .engagement-panel {
    padding: 28px;
    scroll-margin-top: 90px;
  }

  .engagement-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 14px;
    margin-bottom: 18px;
  }

  .engagement-head h2 {
    color: var(--primary);
    font-size: 21px;
  }

  .engagement-head p {
    margin-top: 3px;
    font-size: 13px;
  }

  .rating-summary {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: #6f4600;
    font-size: 13px;
    font-weight: 700;
    white-space: nowrap;
  }

  .rating-summary :global(svg) {
    color: var(--accent);
  }

  .review-list {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .review-item {
    padding: 16px;
    border: 1px solid var(--border);
    border-radius: var(--radius-control);
    background: var(--canvas);
  }

  .review-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    color: var(--secondary);
    font-size: 12px;
  }

  .review-stars {
    display: inline-flex;
    gap: 2px;
    color: var(--accent-dark);
  }

  .review-comment {
    margin-top: 10px;
    font-size: 14px;
    line-height: 1.6;
  }

  .owner-response {
    margin-top: 13px;
    padding: 12px 14px;
    border-left: 3px solid var(--primary);
    border-radius: 0 10px 10px 0;
    background: var(--tint);
  }

  .owner-response strong {
    color: var(--primary);
    font-size: 12px;
  }

  .owner-response p {
    margin-top: 4px;
    color: var(--secondary);
    font-size: 13px;
  }

  .response-form,
  .review-form {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
    margin-top: 14px;
  }

  .response-form .textarea,
  .review-form .textarea,
  .review-form .field {
    width: 100%;
  }

  .review-form {
    margin-top: 22px;
    padding-top: 20px;
    border-top: 1px solid var(--border);
  }

  .review-form h3 {
    color: var(--primary);
    font-size: 17px;
  }

  .form-hint {
    color: var(--secondary);
    font-size: 12px;
  }

  .form-error {
    margin-bottom: 12px;
    color: #ba1a1a;
    font-size: 13px;
  }

  .success-message {
    margin-bottom: 12px;
    color: var(--primary);
    font-size: 13px;
    font-weight: 700;
  }

  .engagement-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 7px;
    padding: 24px 12px;
    color: var(--secondary);
    text-align: center;
  }

  .engagement-empty h3 {
    color: var(--ink);
    font-size: 16px;
  }

  .engagement-empty p {
    max-width: 420px;
    font-size: 13px;
  }

  .signin-prompt {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 20px;
    padding-top: 18px;
    border-top: 1px solid var(--border);
    color: var(--secondary);
    font-size: 13px;
    flex-wrap: wrap;
  }

  .review-skeletons {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .skeleton {
    display: block;
    height: 80px;
    border-radius: 12px;
    background: linear-gradient(90deg, var(--sand), var(--tint), var(--sand));
    background-size: 200% 100%;
    animation: shimmer 1.4s infinite;
  }

  @keyframes shimmer {
    to { background-position: -200% 0; }
  }

  @media (max-width: 640px) {
    .engagement-panel {
      padding: 20px;
    }

    .engagement-head {
      flex-direction: column;
    }
  }
</style>
