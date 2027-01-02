/**
 * Conversation and message routes — port of crates/api/src/conversations.rs.
 */

import { Hono } from 'hono';
import type { Context, Next } from 'hono';
import { requireAuth, type AppVariables } from '../auth.js';
import { ApiError } from '../errors.js';
import { readJson } from './auth.js';
import { emitNotification } from '../notifications.js';

type ConversationContext = Context<{ Variables: AppVariables }>;

async function participant(c: ConversationContext, next: Next): Promise<void> {
  const store = c.get('store');
  const user = c.get('user')!;
  const conversation = await store.conversationById(c.req.param('id')!);
  if (!conversation) throw ApiError.notFound('conversation not found');
  if (conversation.customer_id !== user.id && conversation.owner_id !== user.id) {
    throw ApiError.forbidden('not a participant in this conversation');
  }
  await next();
}

export function conversationRoutes(): Hono<{ Variables: AppVariables }> {
  const app = new Hono<{ Variables: AppVariables }>();

  app.post('/conversations', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    const body = (await readJson(c)) as { listing_id?: string; message?: string };
    if (typeof body.message !== 'string' || body.message.trim().length === 0) {
      throw ApiError.validation('message must not be empty');
    }
    if (typeof body.listing_id !== 'string') {
      throw ApiError.validation('listing_id is required');
    }
    const listing = await store.listingById(body.listing_id);
    if (!listing) throw ApiError.notFound('listing not found');
    if (listing.owner_id === user.id) {
      throw ApiError.validation('cannot start a conversation on your own listing');
    }

    let conversation = await store.conversationByListingCustomer(listing.id, user.id);
    let status: 200 | 201 = 200;
    if (!conversation) {
      conversation = {
        id: crypto.randomUUID(),
        listing_id: listing.id,
        customer_id: user.id,
        owner_id: listing.owner_id,
        created_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
      };
      await store.createConversation(conversation);
      status = 201;
    }
    await store.addMessage({
      id: crypto.randomUUID(),
      conversation_id: conversation.id,
      sender_id: user.id,
      body: body.message,
      created_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
    });
    await emitNotification(store, c.get('services').push, {
      user_id: conversation.owner_id,
      type: 'message',
      title: 'New message',
      body: `${user.name}: ${body.message}`,
      link: `/messages/${conversation.id}`
    });
    return c.json(conversation, status);
  });

  app.get('/conversations', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    return c.json({ items: await store.listConversations(user.id) });
  });

  app.get('/conversations/:id/messages', requireAuth, participant, async (c) => {
    const store = c.get('store');
    return c.json({ items: await store.listMessages(c.req.param('id')!) });
  });

  app.post('/conversations/:id/messages', requireAuth, participant, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    const body = (await readJson(c)) as { body?: string };
    if (typeof body.body !== 'string' || body.body.trim().length === 0) {
      throw ApiError.validation('message body must not be empty');
    }
    const message = {
      id: crypto.randomUUID(),
      conversation_id: c.req.param('id')!,
      sender_id: user.id,
      body: body.body,
      created_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
    };
    await store.addMessage(message);
    const conversation = await store.conversationById(message.conversation_id);
    if (conversation) {
      await emitNotification(store, c.get('services').push, {
        user_id: conversation.customer_id === user.id ? conversation.owner_id : conversation.customer_id,
        type: 'message',
        title: 'New message',
        body: `${user.name}: ${message.body}`,
        link: `/messages/${conversation.id}`
      });
    }
    return c.json(message, 201);
  });

  return app;
}
