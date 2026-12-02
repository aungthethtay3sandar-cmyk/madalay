import { GoogleGenAI, Type } from '@google/genai';
import type { IntegrationNode, Order, OrderItem } from '../src/types.ts';
import { getDb, saveDb, syncStateToSupabase } from './store.ts';

interface TelegramChatUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
}

interface TelegramMessage {
  message_id: number;
  date?: number;
  from?: TelegramChatUser;
  chat: {
    id: number | string;
    type: string;
    title?: string;
    username?: string;
  };
  text?: string;
  caption?: string;
}

interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  channel_post?: TelegramMessage;
}

interface PollerHandle {
  token: string;
  active: boolean;
  abortController: AbortController | null;
}

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

interface AiTelegramDecision {
  intent?: 'create_order' | 'menu_inquiry' | 'general_reply';
  replyText?: string;
  items?: Array<{ menuItemId?: string; quantity?: number }>;
  deliveryLocation?: string;
  customerNote?: string;
}

const activePollers = new Map<string, PollerHandle>();
const processedMessageKeys = new Set<string>();
const chatHistories = new Map<string, ChatTurn[]>();

let fallbackOrigin =
  process.env.SHARED_APP_URL ||
  process.env.APP_URL ||
  'https://ais-pre-gltoek5ztd7vojjjnhu2ie-640337703315.us-east1.run.app';

let onOrderCreatedHook: ((order: Order) => Promise<void> | void) | null = null;

export function setTelegramOrderHook(hook: (order: Order) => Promise<void> | void) {
  onOrderCreatedHook = hook;
}

export function rememberAppOrigin(origin: string | null | undefined) {
  if (!origin || typeof origin !== 'string') return;
  const trimmed = origin.trim().replace(/\/+$/, '');
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) return;
  if (trimmed.includes('localhost') || trimmed.includes('127.0.0.1')) return;
  fallbackOrigin = trimmed;
}

function getEffectiveWebsiteUrl(configuredUrl?: string): string {
  const clean = (configuredUrl || '').trim().replace(/\/+$/, '');
  if (clean && !clean.includes('localhost') && !clean.includes('127.0.0.1')) {
    return clean;
  }
  return clean || fallbackOrigin;
}

function getAiClient(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function sendTelegramMessage(
  botToken: string,
  chatId: string | number,
  text: string,
  parseMode?: 'HTML'
): Promise<{ ok: boolean; error?: string }> {
  try {
    const resp = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        ...(parseMode ? { parse_mode: parseMode } : {}),
        disable_web_page_preview: false,
      }),
    });
    const data = (await resp.json()) as { ok?: boolean; description?: string };
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.description || `Telegram HTTP ${resp.status}` };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Telegram network error' };
  }
}

export async function fetchTelegramBotInfo(
  botToken: string
): Promise<{ ok: boolean; username?: string; firstName?: string; error?: string }> {
  try {
    const resp = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
    const data = (await resp.json()) as {
      ok?: boolean;
      description?: string;
      result?: { username?: string; first_name?: string };
    };
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.description || `Invalid Bot Token (HTTP ${resp.status})` };
    }
    return {
      ok: true,
      username: data.result?.username,
      firstName: data.result?.first_name,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to verify bot token' };
  }
}

function recordChatTurn(key: string, role: 'user' | 'assistant', text: string) {
  const prev = chatHistories.get(key) || [];
  const next = [...prev, { role, text }].slice(-8);
  chatHistories.set(key, next);
}

async function generateTelegramAiResponse(params: {
  userText: string;
  history: ChatTurn[];
  websiteUrl: string;
}): Promise<AiTelegramDecision> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }

  const db = getDb();
  const availableMenu = db.menu
    .filter((m) => m.available)
    .map((m) => ({
      id: m.id,
      nameEn: m.nameEn,
      nameMy: m.nameMy,
      category: m.category,
      priceMmk: m.priceMmk,
      spiceLevel: m.spiceLevel,
      isSignature: m.isSignature,
      descriptionEn: m.descriptionEn,
      descriptionMy: m.descriptionMy,
    }));

  const recentHistory = params.history
    .map((t) => `${t.role === 'user' ? 'Customer' : 'Assistant'}: ${t.text}`)
    .join('\n');

  const systemInstruction = `You are the live Telegram AI Concierge for "${db.settings.restaurantNameEn}" (${db.settings.restaurantNameMy}).
Website order link: ${params.websiteUrl}

RULES:
1. Respond in the SAME language the customer used (natural Burmese / Myanmar Unicode if they wrote Burmese, English if they wrote English).
2. Always base dishes, categories, descriptions, and MMK prices strictly on the LIVE MENU below. Never invent dishes or prices.
3. If the customer greets (/start), asks what dishes are available, asks for prices/menu, or asks general questions:
   - Set intent = "menu_inquiry" (or "general_reply" for general chat).
   - Provide a clear, helpful summary of relevant dishes with MMK prices.
   - Mention they can either reply right here with dish name + quantity + location to place a quick order, OR visit the website link for full photos, coupons, and detailed ordering, and ALWAYS include the exact URL: ${params.websiteUrl}
4. If the customer explicitly orders specific menu item(s) (in this message or confirming a dish from conversation history, e.g. "2 pork belly to Sanchaung", "မန္တလေး မုန့်ဟင်းခါး ၂ ပွဲ မှာမယ်"):
   - Set intent = "create_order".
   - Fill "items" with matching exact "menuItemId" from LIVE MENU and integer "quantity" (>= 1).
   - Extract "deliveryLocation" if provided (otherwise "").
   - Extract "customerNote" for any extra notes/phone number.
   - Write a friendly brief confirmation intro in "replyText".
   - If the user says they want to order WITHOUT specifying which dish yet (e.g. "order တင်ချင်လို့ ဘာတွေရနိုင်လဲ"), do NOT guess dishes — set intent = "menu_inquiry", list signature dishes with prices, and include ${params.websiteUrl}.

CONVERSATION HISTORY:
${recentHistory || '(new chat)'}

LIVE MENU:
${JSON.stringify(availableMenu, null, 2)}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: params.userText,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          intent: {
            type: Type.STRING,
            description: "One of: 'create_order', 'menu_inquiry', 'general_reply'",
          },
          replyText: {
            type: Type.STRING,
            description:
              'Customer-facing reply in Burmese or English including website link for menu_inquiry/general_reply.',
          },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                menuItemId: { type: Type.STRING },
                quantity: { type: Type.INTEGER },
              },
              required: ['menuItemId', 'quantity'],
            },
          },
          deliveryLocation: { type: Type.STRING },
          customerNote: { type: Type.STRING },
        },
        required: ['intent', 'replyText'],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  return JSON.parse(rawText) as AiTelegramDecision;
}

async function handleIncomingMessage(params: {
  token: string;
  adminChatId: string;
  websiteUrl: string;
  msg: TelegramMessage;
}) {
  const { token, adminChatId, websiteUrl, msg } = params;
  if (msg.from?.is_bot) return;

  const incomingText = (msg.text || msg.caption || '').trim();
  if (!incomingText) return;

  const chatId = String(msg.chat.id);
  const dedupeKey = `${token.slice(0, 10)}:${chatId}:${msg.message_id}`;
  if (processedMessageKeys.has(dedupeKey)) return;
  processedMessageKeys.add(dedupeKey);
  if (processedMessageKeys.size > 2000) {
    const oldest = processedMessageKeys.values().next().value;
    if (oldest) processedMessageKeys.delete(oldest);
  }

  const historyKey = `${token.slice(0, 10)}:${chatId}`;
  const history = chatHistories.get(historyKey) || [];

  try {
    const aiResult = await generateTelegramAiResponse({
      userText: incomingText,
      history,
      websiteUrl,
    });

    const db = getDb();
    const resolvedItems: OrderItem[] = [];

    if (aiResult.intent === 'create_order' && Array.isArray(aiResult.items)) {
      for (const reqItem of aiResult.items) {
        const dish = db.menu.find((m) => m.id === reqItem.menuItemId && m.available);
        if (!dish) continue;
        const qty = Math.max(1, Math.min(50, Math.floor(Number(reqItem.quantity) || 1)));
        const existing = resolvedItems.find((r) => r.menuItemId === dish.id);
        if (existing) {
          existing.quantity += qty;
          existing.lineTotal = existing.unitPrice * existing.quantity;
        } else {
          resolvedItems.push({
            menuItemId: dish.id,
            nameEn: dish.nameEn,
            nameMy: dish.nameMy,
            unitPrice: dish.priceMmk,
            quantity: qty,
            lineTotal: dish.priceMmk * qty,
          });
        }
      }
    }

    if (resolvedItems.length > 0) {
      const subtotal = resolvedItems.reduce((acc, i) => acc + i.lineTotal, 0);
      const totalQuantity = resolvedItems.reduce((acc, i) => acc + i.quantity, 0);
      const senderDisplayName = msg.from
        ? [msg.from.first_name, msg.from.last_name].filter(Boolean).join(' ') ||
          (msg.from.username ? `@${msg.from.username}` : `Telegram User ${chatId}`)
        : msg.chat.title || `Telegram Channel ${chatId}`;

      const senderEmail = msg.from?.username
        ? `@${msg.from.username}@telegram.user`
        : `tg_${chatId.replace(/[^a-zA-Z0-9_-]/g, '')}@telegram.user`;

      const nowIso = new Date().toISOString();
      const deliveryLoc = (aiResult.deliveryLocation || '').trim() || 'Telegram Order';
      const extraNote = (aiResult.customerNote || '').trim();

      const newOrder: Order = {
        id: `ORD-${Date.now().toString(36).toUpperCase()}`,
        userId: `TG-${chatId}`,
        userEmail: senderEmail,
        userName: senderDisplayName,
        userLocation: deliveryLoc,
        userTier: 'standard',
        items: resolvedItems,
        subtotal,
        discountAmount: 0,
        totalPrice: subtotal,
        totalQuantity,
        pricingType: 'regular',
        couponCode: null,
        status: 'pending',
        notes: extraNote ? `Ordered via Telegram — ${extraNote}` : 'Ordered via Telegram',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      db.orders.unshift(newOrder);
      saveDb(db);
      void syncStateToSupabase({ order: newOrder });
      if (onOrderCreatedHook) {
        void onOrderCreatedHook(newOrder);
      }

      const itemsLines = newOrder.items
        .map(
          (item) =>
            `• ${item.nameMy} (${item.nameEn}) x${item.quantity} — ${item.lineTotal.toLocaleString()} MMK`
        )
        .join('\n');

      const customerReply = [
        aiResult.replyText || 'အော်ဒါလက်ခံရရှိပါပြီ။',
        '',
        `🧾 Order ID: ${newOrder.id}`,
        itemsLines,
        `📍 Delivery: ${newOrder.userLocation}`,
        `💰 Total: ${newOrder.totalPrice.toLocaleString()} MMK`,
        `⏳ Status: Pending (Admin Panel သို့ ပို့ပြီးပါပြီ)`,
        '',
        `🌐 အသေးစိတ်ကြည့်ရှုမှာယူရန်: ${websiteUrl}`,
      ].join('\n');

      await sendTelegramMessage(token, chatId, customerReply);
      recordChatTurn(historyKey, 'user', incomingText);
      recordChatTurn(historyKey, 'assistant', customerReply);

      if (adminChatId && String(adminChatId) !== chatId) {
        const adminAlert = [
          `<b>🆕 New Telegram Order ${newOrder.id}</b>`,
          `Customer: ${newOrder.userName}`,
          `Location: ${newOrder.userLocation}`,
          `Items: ${newOrder.items.map((i) => `${i.nameEn} x${i.quantity}`).join(', ')}`,
          `Total: <b>${newOrder.totalPrice.toLocaleString()} MMK</b>`,
        ].join('\n');
        await sendTelegramMessage(token, adminChatId, adminAlert, 'HTML');
      }
      return;
    }

    let reply = (aiResult.replyText || '').trim();
    if (!reply) {
      reply = `မင်္ဂလာပါ။ ${db.settings.restaurantNameEn} မှ ကြိုဆိုပါတယ်။\nအသေးစိတ် ကြည့်ရှုမှာယူလိုပါက ဤ Website Link မှ ဝင်ရောက်မှာယူနိုင်ပါတယ်: ${websiteUrl}`;
    } else if (!reply.includes(websiteUrl)) {
      reply = `${reply}\n\n🌐 အသေးစိတ်မှာယူရန် Website: ${websiteUrl}`;
    }

    await sendTelegramMessage(token, chatId, reply);
    recordChatTurn(historyKey, 'user', incomingText);
    recordChatTurn(historyKey, 'assistant', reply);
  } catch (err: any) {
    console.error('Telegram AI Assistant error:', err);
    const errReply = `လတ်တလော AI Assistant ချိတ်ဆက်မှု ယာယီအဆင်မပြေဖြစ်နေပါသည်။\nအသေးစိတ် မီနူးကြည့်ရှုပြီး တိုက်ရိုက်မှာယူရန် ဤ Website Link ကို နှိပ်ပါ:\n${websiteUrl}`;
    await sendTelegramMessage(token, chatId, errReply);
  }
}

async function runTelegramPoller(handle: PollerHandle) {
  const { token } = handle;

  // Fetch bot identity and clear any stale webhook so getUpdates always works
  const info = await fetchTelegramBotInfo(token);
  if (info.ok && info.username) {
    const db = getDb();
    let updated = false;
    for (const node of db.integrations) {
      if (
        node.type === 'telegram' &&
        node.config.botToken === token &&
        node.config.botUsername !== info.username
      ) {
        node.config.botUsername = info.username;
        updated = true;
      }
    }
    if (updated) saveDb(db);
  }

  try {
    await fetch(`https://api.telegram.org/bot${token}/deleteWebhook?drop_pending_updates=false`);
  } catch {
    // Non-fatal
  }

  let offset = 0;
  const bootCutOffUnix = Math.floor(Date.now() / 1000) - 120;

  while (handle.active) {
    const controller = new AbortController();
    handle.abortController = controller;

    try {
      const allowed = encodeURIComponent(JSON.stringify(['message', 'channel_post']));
      const url = `https://api.telegram.org/bot${token}/getUpdates?offset=${offset}&timeout=20&allowed_updates=${allowed}`;
      const resp = await fetch(url, { signal: controller.signal });
      if (!handle.active) break;

      if (!resp.ok) {
        await new Promise((r) => setTimeout(r, 4000));
        continue;
      }

      const data = (await resp.json()) as { ok?: boolean; result?: TelegramUpdate[] };
      if (!data.ok || !Array.isArray(data.result)) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }

      for (const update of data.result) {
        offset = Math.max(offset, update.update_id + 1);
        const msg = update.message || update.channel_post;
        if (!msg) continue;
        if (offset > 0 && msg.date && msg.date < bootCutOffUnix) {
          continue;
        }

        const db = getDb();
        const node = db.integrations.find(
          (n) => n.type === 'telegram' && n.connected && n.config.botToken === token
        );
        if (!node) continue;

        const adminChatId = (node.config.chatId || '').trim();
        const websiteUrl = getEffectiveWebsiteUrl(node.config.websiteUrl);

        await handleIncomingMessage({
          token,
          adminChatId,
          websiteUrl,
          msg,
        });
      }
    } catch (err: any) {
      if (!handle.active || err?.name === 'AbortError') break;
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
}

export function syncTelegramBotPollers() {
  const db = getDb();
  const desiredTokens = new Set<string>();

  for (const node of db.integrations) {
    const token = (node.config.botToken || '').trim();
    if (node.type === 'telegram' && node.connected && token) {
      desiredTokens.add(token);
    }
  }

  for (const [token, handle] of activePollers.entries()) {
    if (!desiredTokens.has(token)) {
      handle.active = false;
      handle.abortController?.abort();
      activePollers.delete(token);
    }
  }

  for (const token of desiredTokens) {
    if (!activePollers.has(token)) {
      const handle: PollerHandle = { token, active: true, abortController: null };
      activePollers.set(token, handle);
      void runTelegramPoller(handle);
    }
  }
}

export async function activateTelegramIntegration(
  node: IntegrationNode,
  originHint?: string
): Promise<{ ok: boolean; botUsername?: string; error?: string }> {
  if (originHint) rememberAppOrigin(originHint);
  const token = (node.config.botToken || '').trim();
  const chatId = (node.config.chatId || '').trim();

  if (!token) {
    return { ok: false, error: 'Telegram Bot Token is required.' };
  }

  const info = await fetchTelegramBotInfo(token);
  if (!info.ok) {
    return { ok: false, error: info.error || 'Failed to verify Telegram Bot Token.' };
  }

  node.config.botUsername = info.username || node.config.botUsername;
  node.config.websiteUrl = getEffectiveWebsiteUrl(node.config.websiteUrl || originHint);
  node.connected = true;
  node.lastSyncAt = new Date().toISOString();

  const db = getDb();
  const idx = db.integrations.findIndex((n) => n.id === node.id);
  if (idx !== -1) {
    db.integrations[idx] = node;
    saveDb(db);
    void syncStateToSupabase({ integration: node });
  }

  syncTelegramBotPollers();

  if (chatId) {
    await sendTelegramMessage(
      token,
      chatId,
      `✅ ${db.settings.restaurantNameEn} Telegram AI Assistant ချိတ်ဆက်ပြီးပါပြီ!\nCustomer များ မီနူးမေးမြန်းခြင်းနှင့် Order တင်ခြင်းများကို အလိုအလျောက် ပြန်ဖြေပေးနေပါပြီ။\n\n🌐 ${node.config.websiteUrl}`
    );
  }

  return { ok: true, botUsername: info.username };
}
