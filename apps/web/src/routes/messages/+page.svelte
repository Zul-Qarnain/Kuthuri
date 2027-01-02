<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { getConversations, getMessages, sendMessage } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { formatDateTime, initials, timeAgo } from '$lib/format';
  import Icon from '$lib/components/Icon.svelte';
  import type { Conversation, Message } from '$lib/types';

  let conversations = $state<Conversation[]>([]);
  let loading = $state(true);
  let error = $state('');

  let messages = $state<Message[]>([]);
  let threadLoading = $state(false);
  let draft = $state('');
  let sending = $state(false);

  let messagesEl = $state<HTMLDivElement | null>(null);

  const selectedId = $derived(page.url.searchParams.get('c'));
  const selected = $derived(conversations.find((c) => c.id === selectedId) ?? null);

  $effect(() => {
    // load conversations; reload when the signed-in user changes
    const userId = auth.user?.id ?? null;
    void loadConversations(userId);
  });

  $effect(() => {
    // auto-select the first conversation when none is chosen
    if (!loading && !selectedId && conversations.length > 0) {
      select(conversations[0].id);
    }
  });

  $effect(() => {
    // load the thread whenever the selection changes
    const id = selectedId;
    if (id) void loadThread(id);
    else messages = [];
  });

  $effect(() => {
    // keep the thread scrolled to the latest message
    messages.length;
    if (messagesEl) messagesEl.scrollTop = messagesEl.scrollHeight;
  });

  async function loadConversations(_userId: string | null) {
    loading = true;
    error = '';
    try {
      conversations = await getConversations();
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not load conversations.';
    } finally {
      loading = false;
    }
  }

  async function loadThread(id: string) {
    threadLoading = true;
    try {
      messages = await getMessages(id);
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not load messages.';
    } finally {
      threadLoading = false;
    }
  }

  function select(id: string) {
    goto(`?c=${id}`, { replaceState: true, noScroll: true, keepFocus: true });
  }

  async function send() {
    const body = draft.trim();
    if (!body || !selectedId || sending) return;
    sending = true;
    error = '';
    try {
      const message = await sendMessage(selectedId, body);
      messages = [...messages, message];
      draft = '';
      conversations = conversations.map((c) =>
        c.id === selectedId
          ? { ...c, last_message: message.body, updated_at: message.created_at }
          : c
      );
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not send the message.';
    } finally {
      sending = false;
    }
  }
</script>

<svelte:head>
  <title>Messages — Kuthuri</title>
</svelte:head>

<div class="container page">
  <header class="messages-head">
    <div>
      <h1>Messages</h1>
      <p class="muted">Chat directly with verified owners.</p>
    </div>
    {#if !auth.isAuthenticated}
      <a href="/login" class="btn btn-primary btn-sm">Sign in to chat</a>
    {/if}
  </header>

  {#if error && conversations.length === 0}
    <div class="state-box">
      <h3>Could not load conversations</h3>
      <p>{error}</p>
      <button type="button" class="btn btn-primary" onclick={() => loadConversations(null)}>
        Try again
      </button>
    </div>
  {:else}
    <div class="messages-layout {selectedId ? 'has-selection' : ''}">
      <aside class="conv-list card" aria-label="Conversations">
        <div class="conv-list-head">
          <h2>Conversations</h2>
          <span class="chip">{conversations.length}</span>
        </div>

        {#if loading}
          <div class="pane-center"><span class="spinner"></span></div>
        {:else if conversations.length === 0}
          <div class="pane-center pane-empty">
            <span class="thread-placeholder-icon"><Icon name="chat" size={28} /></span>
            <p class="muted">
              No conversations yet.<br />Message an owner from any listing to start chatting.
            </p>
            <a href="/search" class="btn btn-primary btn-sm">Browse homes</a>
          </div>
        {:else}
          <div class="conv-items">
            {#each conversations as conversation (conversation.id)}
              <button
                type="button"
                class="conv-item {selectedId === conversation.id ? 'active' : ''}"
                onclick={() => select(conversation.id)}
              >
                <span class="conv-avatar">{initials(conversation.owner_name ?? 'O')}</span>
                <span class="conv-main">
                  <span class="conv-title">{conversation.owner_name ?? 'Owner'}</span>
                  <span class="conv-sub">{conversation.listing_title ?? 'Listing'}</span>
                  {#if conversation.last_message}
                    <span class="conv-preview">{conversation.last_message}</span>
                  {/if}
                </span>
                <span class="conv-time">{timeAgo(conversation.updated_at)}</span>
              </button>
            {/each}
          </div>
        {/if}
      </aside>

      <section class="thread card" aria-label="Conversation thread">
        {#if !selected}
          <div class="pane-center pane-empty">
            <span class="thread-placeholder-icon"><Icon name="chat" size={28} /></span>
            <p class="muted">Select a conversation to start chatting.</p>
          </div>
        {:else}
          <header class="thread-head">
            <a href="/messages" class="back-link" aria-label="All conversations">
              <Icon name="arrow" size={18} />
            </a>
            <span class="conv-avatar">{initials(selected.owner_name ?? 'O')}</span>
            <div class="thread-head-text">
              <p class="thread-title">{selected.owner_name ?? 'Owner'}</p>
              {#if selected.listing_id}
                <a href="/listings/{selected.listing_id}" class="thread-listing">
                  {selected.listing_title ?? 'View listing'}
                </a>
              {/if}
            </div>
          </header>

          <div class="thread-messages" bind:this={messagesEl}>
            {#if threadLoading}
              <div class="pane-center"><span class="spinner"></span></div>
            {:else if messages.length === 0}
              <div class="pane-center pane-empty">
                <p class="muted">No messages yet. Say hello to {selected.owner_name ?? 'the owner'}.</p>
              </div>
            {:else}
              {#each messages as message (message.id)}
                <div class="bubble-row {message.sender === 'me' ? 'mine' : 'theirs'}">
                  <div class="bubble">
                    <p>{message.body}</p>
                    <span class="bubble-time">{formatDateTime(message.created_at)}</span>
                  </div>
                </div>
              {/each}
            {/if}
          </div>

          <form
            class="thread-compose"
            onsubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <input
              class="input"
              type="text"
              placeholder="Write a message…"
              aria-label="Message"
              bind:value={draft}
            />
            <button type="submit" class="btn btn-primary send-btn" disabled={sending || !draft.trim()}>
              <Icon name="arrow" size={18} />
              <span class="send-label">Send</span>
            </button>
          </form>
        {/if}
      </section>
    </div>
  {/if}
</div>

<style>
  .page {
    padding-top: 32px;
    padding-bottom: 24px;
  }

  .messages-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 24px;
    flex-wrap: wrap;
  }

  .messages-head h1 {
    font-size: 28px;
    font-weight: 700;
    margin-bottom: 4px;
  }

  .messages-layout {
    display: grid;
    grid-template-columns: 340px minmax(0, 1fr);
    gap: 20px;
    align-items: stretch;
    min-height: 560px;
  }

  .conv-list {
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .conv-list-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18px 20px;
    border-bottom: 1px solid var(--border);
  }

  .conv-list-head h2 {
    font-size: 17px;
  }

  .conv-items {
    overflow-y: auto;
    max-height: 640px;
  }

  .conv-item {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    border: none;
    background: transparent;
    padding: 14px 20px;
    text-align: left;
    border-bottom: 1px solid var(--border);
    transition: background 0.12s ease;
  }

  .conv-item:hover {
    background: var(--canvas);
  }

  .conv-item.active {
    background: var(--tint);
  }

  .conv-avatar {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--tint);
    color: var(--primary);
    font-size: 14px;
    font-weight: 700;
    flex-shrink: 0;
  }

  .conv-item.active .conv-avatar {
    background: var(--primary);
    color: var(--on-primary);
  }

  .conv-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .conv-title {
    font-size: 14px;
    font-weight: 700;
    color: var(--ink);
  }

  .conv-sub {
    font-size: 12px;
    color: var(--primary);
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .conv-preview {
    font-size: 12px;
    color: var(--secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .conv-time {
    font-size: 11px;
    color: var(--secondary);
    flex-shrink: 0;
    align-self: flex-start;
    margin-top: 2px;
  }

  .thread {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    min-height: 560px;
  }

  .thread-head {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 16px 20px;
    border-bottom: 1px solid var(--border);
  }

  .back-link {
    display: none;
    color: var(--secondary);
  }

  .back-link :global(svg) {
    transform: rotate(180deg);
  }

  .thread-head-text {
    min-width: 0;
  }

  .thread-title {
    font-size: 15px;
    font-weight: 700;
  }

  .thread-listing {
    font-size: 12px;
    font-weight: 600;
    color: var(--primary);
  }

  .thread-listing:hover {
    text-decoration: underline;
  }

  .thread-messages {
    flex: 1;
    overflow-y: auto;
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    background: var(--canvas);
    max-height: 480px;
  }

  .bubble-row {
    display: flex;
  }

  .bubble-row.mine {
    justify-content: flex-end;
  }

  .bubble {
    max-width: 75%;
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 16px;
    border-bottom-left-radius: 4px;
    padding: 10px 14px;
  }

  .bubble-row.mine .bubble {
    background: var(--primary);
    border-color: var(--primary);
    color: var(--on-primary);
    border-radius: 16px;
    border-bottom-right-radius: 4px;
  }

  .bubble p {
    font-size: 14px;
    line-height: 1.5;
    word-break: break-word;
  }

  .bubble-time {
    display: block;
    font-size: 10px;
    margin-top: 4px;
    opacity: 0.65;
  }

  .thread-compose {
    display: flex;
    gap: 10px;
    padding: 14px 20px;
    border-top: 1px solid var(--border);
  }

  .send-btn {
    flex-shrink: 0;
  }

  .pane-center {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 14px;
    flex: 1;
    padding: 40px 20px;
    text-align: center;
  }

  .pane-empty {
    color: var(--secondary);
  }

  .thread-placeholder-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 64px;
    height: 64px;
    border-radius: 50%;
    background: var(--tint);
    color: var(--primary);
  }

  @media (max-width: 820px) {
    .messages-layout {
      grid-template-columns: 1fr;
      min-height: 0;
    }

    .conv-items {
      max-height: none;
    }

    .thread {
      display: none;
      min-height: 480px;
    }

    .messages-layout.has-selection .conv-list {
      display: none;
    }

    .messages-layout.has-selection .thread {
      display: flex;
    }

    .back-link {
      display: inline-flex;
    }

    .bubble {
      max-width: 85%;
    }
  }

  @media (max-width: 640px) {
    .send-label {
      display: none;
    }

    .send-btn {
      padding: 12px 16px;
    }
  }
</style>
