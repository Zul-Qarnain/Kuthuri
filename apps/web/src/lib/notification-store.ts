import { writable } from 'svelte/store';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead
} from './api';
import type { AppNotification } from './types';

export const notificationItems = writable<AppNotification[]>([]);
export const unreadNotificationCount = writable(0);

export async function refreshNotifications(): Promise<void> {
  const result = await getNotifications();
  notificationItems.set(result.items);
  unreadNotificationCount.set(result.unread_count);
}

export async function readNotification(id: string): Promise<void> {
  const updated = await markNotificationRead(id);
  notificationItems.update((items) =>
    items.map((item) => (item.id === id ? updated : item))
  );
  unreadNotificationCount.set(
    Math.max(
      0,
      (await getNotifications()).unread_count
    )
  );
}

export async function readAllNotifications(): Promise<void> {
  await markAllNotificationsRead();
  notificationItems.update((items) =>
    items.map((item) => ({ ...item, read_at: item.read_at ?? new Date().toISOString() }))
  );
  unreadNotificationCount.set(0);
}
