import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { Order } from '../types';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/spreadsheets');

let isSigningIn = false;
// Strictly keep OAuth access token in memory only (never in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

export function extractSpreadsheetId(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : trimmed;
}

export function sanitizeSheetTabTitle(raw: string): string {
  // Google Sheets forbids : \ / ? * [ ] and limits tab names to 100 chars
  const cleaned = String(raw || '')
    .replace(/[:\\/?*[\]]/g, '-')
    .trim()
    .slice(0, 99);
  return cleaned || new Date().toISOString().slice(0, 10);
}

export function buildDateTabTitle(dateKey: string, scope: 'date' | 'all' = 'date'): string {
  const cleanDate = sanitizeSheetTabTitle(dateKey || new Date().toISOString().slice(0, 10));
  return scope === 'all' ? sanitizeSheetTabTitle(`${cleanDate} (All)`) : cleanDate;
}

function formatReadableTimestamp(input: Date | string): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return String(input || '-');
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function quoteA1Sheet(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

export function initGoogleSheetsAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthCleared?: () => void
) {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) cachedAccessToken = null;
      onAuthCleared?.();
    }
  });
}

export async function signInGoogleSheets(): Promise<{ user: User; accessToken: string }> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Sheets access token.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getCachedSheetsToken(): string | null {
  return cachedAccessToken;
}

export function clearCachedSheetsToken(): void {
  cachedAccessToken = null;
}

export async function signOutGoogleSheets(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}

export interface DailyReportSummary {
  dateLabel: string;
  scope: 'date' | 'all';
  totalOrdersCount: number;
  validOrdersCount: number;
  cancelledOrdersCount: number;
  rejectedOrdersCount: number;
  pendingOrdersCount: number;
  deliveredOrdersCount: number;
  totalQuantity: number;
  grossSubtotalMmk: number;
  totalDiscountMmk: number;
  netRevenueMmk: number;
  paidOrdersCount: number;
  paidAmountMmk: number;
  unpaidOrdersCount: number;
  unpaidAmountMmk: number;
  couponOrdersCount: number;
  regularOrdersCount: number;
  uniqueBuyers: number;
  dishBreakdown: Array<{
    nameEn: string;
    nameMy: string;
    unitPrice: number;
    quantity: number;
    revenue: number;
  }>;
  paymentBreakdown: Array<{
    label: string;
    orders: number;
    amount: number;
  }>;
  locationBreakdown: Array<{
    location: string;
    orders: number;
    amount: number;
  }>;
  orders: Order[];
}

export function buildDailyAccountingReport(
  allOrders: Order[],
  dateKey: string,
  scope: 'date' | 'all' = 'date'
): DailyReportSummary {
  const scopedOrders = (
    scope === 'all'
      ? [...allOrders]
      : allOrders.filter((o) => o.createdAt.slice(0, 10) === dateKey)
  ).sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const validOrders = scopedOrders.filter(
    (o) => o.status !== 'rejected' && o.status !== 'cancelled'
  );
  const cancelledOrdersCount = scopedOrders.filter((o) => o.status === 'cancelled').length;
  const rejectedOrdersCount = scopedOrders.filter((o) => o.status === 'rejected').length;
  const pendingOrdersCount = scopedOrders.filter((o) => o.status === 'pending').length;
  const deliveredOrdersCount = scopedOrders.filter((o) => o.status === 'delivered').length;

  const totalQuantity = validOrders.reduce((acc, o) => acc + o.totalQuantity, 0);
  const grossSubtotalMmk = validOrders.reduce((acc, o) => acc + o.subtotal, 0);
  const totalDiscountMmk = validOrders.reduce((acc, o) => acc + o.discountAmount, 0);
  const netRevenueMmk = validOrders.reduce((acc, o) => acc + o.totalPrice, 0);

  const paidOrders = validOrders.filter((o) => o.paymentStatus === 'paid');
  const unpaidOrders = validOrders.filter((o) => o.paymentStatus !== 'paid');
  const paidAmountMmk = paidOrders.reduce((acc, o) => acc + o.totalPrice, 0);
  const unpaidAmountMmk = unpaidOrders.reduce((acc, o) => acc + o.totalPrice, 0);

  const couponOrdersCount = validOrders.filter((o) => o.pricingType === 'coupon').length;
  const regularOrdersCount = validOrders.filter((o) => o.pricingType === 'regular').length;
  const uniqueBuyers = new Set(validOrders.map((o) => o.userId)).size;

  const dishMap = new Map<
    string,
    { nameEn: string; nameMy: string; unitPrice: number; quantity: number; revenue: number }
  >();
  for (const order of validOrders) {
    for (const item of order.items) {
      const key = item.menuItemId || item.nameEn;
      const existing = dishMap.get(key) || {
        nameEn: item.nameEn,
        nameMy: item.nameMy,
        unitPrice: item.unitPrice,
        quantity: 0,
        revenue: 0,
      };
      existing.quantity += item.quantity;
      existing.revenue += item.lineTotal;
      dishMap.set(key, existing);
    }
  }
  const dishBreakdown = Array.from(dishMap.values()).sort((a, b) => b.revenue - a.revenue);

  const paymentMap = new Map<string, { orders: number; amount: number }>();
  for (const order of validOrders) {
    const label =
      order.paymentStatus === 'paid'
        ? `Paid · ${order.paymentMethodName || 'Confirmed'}`
        : 'Unpaid / Awaiting Payment';
    const prev = paymentMap.get(label) || { orders: 0, amount: 0 };
    prev.orders += 1;
    prev.amount += order.totalPrice;
    paymentMap.set(label, prev);
  }
  const paymentBreakdown = Array.from(paymentMap.entries())
    .map(([label, stats]) => ({ label, ...stats }))
    .sort((a, b) => b.amount - a.amount);

  const locMap = new Map<string, { orders: number; amount: number }>();
  for (const order of validOrders) {
    const loc = order.userLocation || 'Unknown';
    const prev = locMap.get(loc) || { orders: 0, amount: 0 };
    prev.orders += 1;
    prev.amount += order.totalPrice;
    locMap.set(loc, prev);
  }
  const locationBreakdown = Array.from(locMap.entries())
    .map(([location, stats]) => ({ location, ...stats }))
    .sort((a, b) => b.amount - a.amount);

  return {
    dateLabel: buildDateTabTitle(dateKey, scope),
    scope,
    totalOrdersCount: scopedOrders.length,
    validOrdersCount: validOrders.length,
    cancelledOrdersCount,
    rejectedOrdersCount,
    pendingOrdersCount,
    deliveredOrdersCount,
    totalQuantity,
    grossSubtotalMmk,
    totalDiscountMmk,
    netRevenueMmk,
    paidOrdersCount: paidOrders.length,
    paidAmountMmk,
    unpaidOrdersCount: unpaidOrders.length,
    unpaidAmountMmk,
    couponOrdersCount,
    regularOrdersCount,
    uniqueBuyers,
    dishBreakdown,
    paymentBreakdown,
    locationBreakdown,
    orders: scopedOrders,
  };
}

function sheetBorderStyle(r = 203, g = 213, b = 225) {
  const thin = {
    style: 'SOLID',
    width: 1,
    color: { red: r / 255, green: g / 255, blue: b / 255 },
  };
  return { top: thin, bottom: thin, left: thin, right: thin };
}

function rgb(r: number, g: number, b: number) {
  return { red: r / 255, green: g / 255, blue: b / 255 };
}

async function fetchSpreadsheetMetadata(accessToken: string, spreadsheetId: string) {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=properties.title,spreadsheetUrl,sheets.properties(sheetId,title,index,gridProperties)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401) {
      cachedAccessToken = null;
    }
    throw new Error(data?.error?.message || 'Unable to access target Google Spreadsheet');
  }
  return data as {
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: Array<{
      properties: {
        sheetId: number;
        title: string;
        index?: number;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  };
}

export async function createRestaurantSpreadsheet(
  accessToken: string,
  title: string
): Promise<{ spreadsheetId: string; spreadsheetUrl: string; sheetTitle: string }> {
  const todayKey = new Date().toISOString().slice(0, 10);
  const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [
        {
          properties: {
            title: 'Daily History',
            index: 0,
            gridProperties: { frozenRowCount: 1, columnCount: 14 },
          },
        },
        {
          properties: {
            title: todayKey,
            index: 1,
            gridProperties: { frozenRowCount: 2, columnCount: 10 },
          },
        },
      ],
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401) cachedAccessToken = null;
    throw new Error(data?.error?.message || 'Failed to create Google Spreadsheet');
  }
  const spreadsheetId = data.spreadsheetId as string;

  return {
    spreadsheetId,
    spreadsheetUrl: data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}`,
    sheetTitle: todayKey,
  };
}

export async function exportDailyLedgerToSpreadsheet(params: {
  accessToken: string;
  spreadsheetId: string;
  ordersTabName?: string;
  orders: Order[];
  dateKey: string;
  scope: 'date' | 'all';
  restaurantName: string;
  exportedBy: string;
}): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  ordersTabTitle: string;
  summaryTabTitle: string;
  historyTabTitle: string;
  report: DailyReportSummary;
}> {
  const cleanId = extractSpreadsheetId(params.spreadsheetId);
  if (!cleanId) {
    throw new Error('Invalid Google Spreadsheet ID.');
  }

  const report = buildDailyAccountingReport(params.orders, params.dateKey, params.scope);
  // Create/update a dedicated dated tab INSIDE the same connected spreadsheet
  const dateTabTitle = buildDateTabTitle(params.dateKey, params.scope);
  const historyTabTitle = 'Daily History';

  let meta = await fetchSpreadsheetMetadata(params.accessToken, cleanId);
  let existingSheets = meta.sheets || [];

  const batchAddRequests: any[] = [];
  if (!existingSheets.some((s) => s.properties.title === historyTabTitle)) {
    batchAddRequests.push({
      addSheet: {
        properties: {
          title: historyTabTitle,
          index: 0,
          gridProperties: { rowCount: 500, columnCount: 14, frozenRowCount: 1 },
        },
      },
    });
  }
  if (!existingSheets.some((s) => s.properties.title === dateTabTitle)) {
    batchAddRequests.push({
      addSheet: {
        properties: {
          title: dateTabTitle,
          index: 1,
          gridProperties: {
            rowCount: Math.max(120, report.orders.length + 60),
            columnCount: 10,
            frozenRowCount: 2,
          },
        },
      },
    });
  }

  if (batchAddRequests.length > 0) {
    const addRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${cleanId}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests: batchAddRequests }),
      }
    );
    const addData = await addRes.json();
    if (!addRes.ok) {
      throw new Error(addData?.error?.message || 'Failed to prepare dated Google Sheet tab');
    }
    meta = await fetchSpreadsheetMetadata(params.accessToken, cleanId);
    existingSheets = meta.sheets || [];
  }

  const getSheetId = (title: string): number => {
    const found = existingSheets.find((s) => s.properties.title === title);
    if (!found) throw new Error(`Sheet tab "${title}" not found`);
    return found.properties.sheetId;
  };

  const dateSheetId = getSheetId(dateTabTitle);
  const historySheetId = getSheetId(historyTabTitle);

  // Clear only the target dated tab so previous days' tabs stay completely intact
  const clearRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${cleanId}/values:batchClear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ranges: [`${quoteA1Sheet(dateTabTitle)}!A1:Z2000`],
      }),
    }
  );
  if (!clearRes.ok) {
    const errData = await clearRes.json().catch(() => null);
    throw new Error(errData?.error?.message || 'Failed to clear dated tab range');
  }

  const nowStr = formatReadableTimestamp(new Date());
  const scopeLabel =
    params.scope === 'all' ? 'All Active Orders' : `Daily Ledger (${params.dateKey})`;

  // ============================================================================
  // UNIFIED 10-COLUMN (A..J) EXECUTIVE DAILY LEDGER INSIDE DATED SHEET TAB
  // ============================================================================
  const rows: Array<Array<string | number>> = [];
  const mergeRequests: Array<{
    startRowIndex: number;
    endRowIndex: number;
    startColumnIndex: number;
    endColumnIndex: number;
  }> = [];

  const addMerge = (r0: number, r1: number, c0: number, c1: number) => {
    mergeRequests.push({
      startRowIndex: r0,
      endRowIndex: r1,
      startColumnIndex: c0,
      endColumnIndex: c1,
    });
  };

  // Row 1 (idx 0): Main Banner (A1:J1 merged)
  rows.push([
    `${params.restaurantName} — နေ့စဉ်စာရင်းချုပ် (Daily Accounting Report · ${dateTabTitle})`,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
  ]);
  addMerge(0, 1, 0, 10);

  // Row 2 (idx 1): Clean Metadata Strip
  rows.push([
    'Date:',
    params.dateKey,
    'Scope:',
    scopeLabel,
    'Exported At:',
    nowStr,
    '',
    'Exported By:',
    params.exportedBy,
    '',
  ]);
  addMerge(1, 2, 5, 7); // F2:G2 timestamp
  addMerge(1, 2, 8, 10); // I2:J2 exporter

  // Row 3 (idx 2): Spacer
  rows.push([]);

  // --- SECTION 1: DAILY FINANCIAL KPI SUMMARY (A4:J8) ---
  const sec1TitleIdx = rows.length; // 3
  rows.push(['1. DAILY FINANCIAL SUMMARY (နေ့စဉ် ငွေစာရင်းအချုပ်)', '', '', '', '', '', '', '', '', '']);
  addMerge(sec1TitleIdx, sec1TitleIdx + 1, 0, 10);

  const sec1HeaderIdx = rows.length; // 4
  rows.push([
    'Orders Overview',
    '',
    'Count',
    'Revenue Breakdown (MMK)',
    '',
    'Amount',
    'Settlement & Customer Mix',
    '',
    'Total / Count',
    '',
  ]);
  addMerge(sec1HeaderIdx, sec1HeaderIdx + 1, 0, 2);
  addMerge(sec1HeaderIdx, sec1HeaderIdx + 1, 3, 5);
  addMerge(sec1HeaderIdx, sec1HeaderIdx + 1, 6, 8);
  addMerge(sec1HeaderIdx, sec1HeaderIdx + 1, 8, 10);

  const sec1DataStartIdx = rows.length; // 5
  const kpiPairs: Array<[string, number | string, string, number, string, number | string]> = [
    [
      'Valid Orders (အောင်မြင်)',
      report.validOrdersCount,
      'Gross Subtotal (စုစုပေါင်း)',
      report.grossSubtotalMmk,
      'Paid Revenue (ငွေရှင်းပြီး)',
      report.paidAmountMmk,
    ],
    [
      'Cancelled / Rejected (ပယ်ဖျက်)',
      report.cancelledOrdersCount + report.rejectedOrdersCount,
      'Coupon Discounts (လျှော့ဈေး)',
      report.totalDiscountMmk,
      'Unpaid Balance (ငွေကျန်)',
      report.unpaidAmountMmk,
    ],
    [
      'Total Items Sold (ပွဲအရေအတွက်)',
      report.totalQuantity,
      'Net Revenue (အသားတင်ဝင်ငွေ)',
      report.netRevenueMmk,
      'Coupon / Regular / Buyers',
      `${report.couponOrdersCount} / ${report.regularOrdersCount} / ${report.uniqueBuyers}`,
    ],
  ];
  for (const [l1, v1, l2, v2, l3, v3] of kpiPairs) {
    const rIdx = rows.length;
    rows.push([l1, '', v1, l2, '', v2, l3, '', v3, '']);
    addMerge(rIdx, rIdx + 1, 0, 2);
    addMerge(rIdx, rIdx + 1, 3, 5);
    addMerge(rIdx, rIdx + 1, 6, 8);
    addMerge(rIdx, rIdx + 1, 8, 10);
  }
  const sec1DataEndIdx = rows.length; // 8

  rows.push([]); // Spacer row

  // --- SECTION 2: DISH SALES BREAKDOWN ---
  const sec2TitleIdx = rows.length;
  rows.push(['2. DISH SALES BREAKDOWN (ဟင်းပွဲအလိုက် ရောင်းအားစာရင်း)', '', '', '', '', '', '', '', '', '']);
  addMerge(sec2TitleIdx, sec2TitleIdx + 1, 0, 10);

  const sec2HeaderIdx = rows.length;
  rows.push([
    'No.',
    'Dish Name (English)',
    '',
    '',
    'Dish Name (Myanmar)',
    '',
    '',
    'Unit Price (MMK)',
    'Qty Sold',
    'Total Revenue (MMK)',
  ]);
  addMerge(sec2HeaderIdx, sec2HeaderIdx + 1, 1, 4);
  addMerge(sec2HeaderIdx, sec2HeaderIdx + 1, 4, 7);

  const sec2DataStartRow1 = rows.length + 1;
  if (report.dishBreakdown.length === 0) {
    const rIdx = rows.length;
    rows.push(['-', 'No dish sales recorded for this period', '', '', '-', '', '', 0, 0, 0]);
    addMerge(rIdx, rIdx + 1, 1, 4);
    addMerge(rIdx, rIdx + 1, 4, 7);
  } else {
    report.dishBreakdown.forEach((d, idx) => {
      const rIdx = rows.length;
      rows.push([idx + 1, d.nameEn, '', '', d.nameMy, '', '', d.unitPrice, d.quantity, d.revenue]);
      addMerge(rIdx, rIdx + 1, 1, 4);
      addMerge(rIdx, rIdx + 1, 4, 7);
    });
  }
  const sec2DataEndRow1 = rows.length;
  const sec2TotalIdx = rows.length;
  rows.push([
    'TOTAL',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    `=SUM(I${sec2DataStartRow1}:I${sec2DataEndRow1})`,
    `=SUM(J${sec2DataStartRow1}:J${sec2DataEndRow1})`,
  ]);
  addMerge(sec2TotalIdx, sec2TotalIdx + 1, 0, 8);

  rows.push([]); // Spacer row

  // --- SECTION 3: PAYMENT & DELIVERY LOCATION BREAKDOWN ---
  const sec3TitleIdx = rows.length;
  rows.push([
    '3. PAYMENT & DELIVERY LOCATION BREAKDOWN (ငွေပေးချေမှုနှင့် မြို့နယ်အလိုက် စာရင်း)',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
  ]);
  addMerge(sec3TitleIdx, sec3TitleIdx + 1, 0, 10);

  const sec3HeaderIdx = rows.length;
  rows.push([
    'Category',
    '',
    'Payment Method / Delivery Township',
    '',
    '',
    '',
    'Orders Count',
    '',
    'Total Amount (MMK)',
    '',
  ]);
  addMerge(sec3HeaderIdx, sec3HeaderIdx + 1, 0, 2);
  addMerge(sec3HeaderIdx, sec3HeaderIdx + 1, 2, 6);
  addMerge(sec3HeaderIdx, sec3HeaderIdx + 1, 6, 8);
  addMerge(sec3HeaderIdx, sec3HeaderIdx + 1, 8, 10);

  const sec3DataStartIdx = rows.length;
  if (report.paymentBreakdown.length === 0 && report.locationBreakdown.length === 0) {
    const rIdx = rows.length;
    rows.push(['Info', '', 'No valid orders recorded for this period', '', '', '', 0, '', 0, '']);
    addMerge(rIdx, rIdx + 1, 0, 2);
    addMerge(rIdx, rIdx + 1, 2, 6);
    addMerge(rIdx, rIdx + 1, 6, 8);
    addMerge(rIdx, rIdx + 1, 8, 10);
  } else {
    for (const p of report.paymentBreakdown) {
      const rIdx = rows.length;
      rows.push(['Payment', '', p.label, '', '', '', p.orders, '', p.amount, '']);
      addMerge(rIdx, rIdx + 1, 0, 2);
      addMerge(rIdx, rIdx + 1, 2, 6);
      addMerge(rIdx, rIdx + 1, 6, 8);
      addMerge(rIdx, rIdx + 1, 8, 10);
    }
    for (const loc of report.locationBreakdown) {
      const rIdx = rows.length;
      rows.push(['Location', '', loc.location, '', '', '', loc.orders, '', loc.amount, '']);
      addMerge(rIdx, rIdx + 1, 0, 2);
      addMerge(rIdx, rIdx + 1, 2, 6);
      addMerge(rIdx, rIdx + 1, 6, 8);
      addMerge(rIdx, rIdx + 1, 8, 10);
    }
  }
  const sec3DataEndIdx = rows.length;

  rows.push([]); // Spacer row

  // --- SECTION 4: ORDER DETAILS LEDGER (A..J) ---
  const sec4TitleIdx = rows.length;
  rows.push([
    `4. ORDER DETAILS LEDGER (အော်ဒါအသေးစိတ် မှတ်တမ်း · ${report.orders.length} orders)`,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
  ]);
  addMerge(sec4TitleIdx, sec4TitleIdx + 1, 0, 10);

  const sec4HeaderIdx = rows.length;
  rows.push([
    'Order ID',
    'Date & Time',
    'Customer',
    'Township / Location',
    'Items Ordered',
    'Qty',
    'Pricing / Coupon',
    'Payment',
    'Order Status',
    'Net Total (MMK)',
  ]);

  const sec4DataStartRow1 = rows.length + 1;
  const orderRowStatuses: string[] = [];
  if (report.orders.length === 0) {
    rows.push(['-', nowStr, 'No orders recorded for selected period', '-', '-', 0, '-', '-', '-', 0]);
    orderRowStatuses.push('NONE');
  } else {
    for (const o of report.orders) {
      const itemSummary = o.items.map((i) => `${i.nameEn} ×${i.quantity}`).join(', ');
      const pricingText =
        o.pricingType === 'coupon'
          ? `COUPON (${o.couponCode || '-'})${o.discountAmount > 0 ? ` -${o.discountAmount.toLocaleString()}` : ''}`
          : 'REGULAR';
      const paymentText =
        o.paymentStatus === 'paid'
          ? `PAID (${o.paymentMethodName || 'Cash'})`
          : 'UNPAID';
      rows.push([
        o.id,
        formatReadableTimestamp(o.createdAt),
        o.userName,
        o.userLocation || '-',
        itemSummary,
        o.totalQuantity,
        pricingText,
        paymentText,
        o.status.toUpperCase(),
        o.totalPrice,
      ]);
      orderRowStatuses.push(o.status.toUpperCase());
    }
  }
  const sec4DataEndRow1 = rows.length;
  const sec4TotalIdx = rows.length;
  rows.push([
    `GRAND TOTAL (${report.orders.length} orders)`,
    '',
    '',
    '',
    '',
    `=SUM(F${sec4DataStartRow1}:F${sec4DataEndRow1})`,
    '',
    '',
    '',
    `=SUM(J${sec4DataStartRow1}:J${sec4DataEndRow1})`,
  ]);
  addMerge(sec4TotalIdx, sec4TotalIdx + 1, 0, 5);
  addMerge(sec4TotalIdx, sec4TotalIdx + 1, 6, 9);

  // ============================================================================
  // MASTER INDEX: "Daily History" TAB (Tracks all saved dated tabs)
  // ============================================================================
  const historyHeader = [
    'Sheet Tab / Date',
    'Scope',
    'Valid Orders',
    'Cancelled / Rejected',
    'Items Qty',
    'Gross Subtotal (MMK)',
    'Discounts (MMK)',
    'Net Revenue (MMK)',
    'Paid Revenue (MMK)',
    'Unpaid Balance (MMK)',
    'Coupon / Regular',
    'Exported At',
    'Exported By',
  ];
  const historyEntry = [
    dateTabTitle,
    params.scope === 'all' ? 'All Orders' : 'Daily',
    report.validOrdersCount,
    report.cancelledOrdersCount + report.rejectedOrdersCount,
    report.totalQuantity,
    report.grossSubtotalMmk,
    report.totalDiscountMmk,
    report.netRevenueMmk,
    report.paidAmountMmk,
    report.unpaidAmountMmk,
    `${report.couponOrdersCount} / ${report.regularOrdersCount}`,
    nowStr,
    params.exportedBy,
  ];

  const existingHistRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${cleanId}/values/${encodeURIComponent(historyTabTitle)}!A1:A500`,
    { headers: { Authorization: `Bearer ${params.accessToken}` } }
  );
  const existingHistData = existingHistRes.ok ? await existingHistRes.json() : { values: [] };
  const existingHistColA: string[][] = Array.isArray(existingHistData?.values)
    ? existingHistData.values
    : [];
  let targetHistoryRow1 = existingHistColA.length + 1;
  if (existingHistColA.length === 0) {
    targetHistoryRow1 = 2;
  } else {
    const matchIdx = existingHistColA.findIndex(
      (row, idx) => idx > 0 && String(row?.[0] || '').trim() === dateTabTitle
    );
    if (matchIdx > 0) {
      targetHistoryRow1 = matchIdx + 1;
    }
  }

  // Write values atomically; prefix timestamps with TEXT formatting afterwards so serials never appear
  const batchValuesRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${cleanId}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `${quoteA1Sheet(dateTabTitle)}!A1:J${rows.length}`,
            values: rows,
          },
          {
            range: `${quoteA1Sheet(historyTabTitle)}!A1:M1`,
            values: [historyHeader],
          },
          {
            range: `${quoteA1Sheet(historyTabTitle)}!A${targetHistoryRow1}:M${targetHistoryRow1}`,
            values: [historyEntry],
          },
        ],
      }),
    }
  );
  const batchValuesData = await batchValuesRes.json();
  if (!batchValuesRes.ok) {
    throw new Error(batchValuesData?.error?.message || 'Failed to write daily ledger tables');
  }

  // Re-write plain string timestamps as RAW so Google Sheets never converts "2026-12-02 14:57" into serial numbers
  const rawTimestampUpdates: Array<{ range: string; values: string[][] }> = [
    {
      range: `${quoteA1Sheet(dateTabTitle)}!B2`,
      values: [[params.dateKey]],
    },
    {
      range: `${quoteA1Sheet(dateTabTitle)}!F2`,
      values: [[nowStr]],
    },
    {
      range: `${quoteA1Sheet(historyTabTitle)}!A${targetHistoryRow1}`,
      values: [[dateTabTitle]],
    },
    {
      range: `${quoteA1Sheet(historyTabTitle)}!L${targetHistoryRow1}`,
      values: [[nowStr]],
    },
  ];
  if (report.orders.length > 0) {
    rawTimestampUpdates.push({
      range: `${quoteA1Sheet(dateTabTitle)}!B${sec4DataStartRow1}:B${sec4DataEndRow1}`,
      values: report.orders.map((o) => [formatReadableTimestamp(o.createdAt)]),
    });
  }

  await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${cleanId}/values:batchUpdate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      valueInputOption: 'RAW',
      data: rawTimestampUpdates,
    }),
  });

  // ============================================================================
  // APPLY CLEAN TYPOGRAPHY, WIDTHS, BORDERS, WRAPPING & EXECUTIVE PALETTE
  // ============================================================================
  const border = sheetBorderStyle(203, 213, 225);
  const dateColumnWidths = [125, 145, 140, 145, 250, 75, 145, 145, 115, 145]; // A..J (total ~1420px, zero clipping)
  const historyColumnWidths = [145, 100, 105, 130, 95, 150, 130, 150, 145, 145, 130, 150, 150];

  const formatRequests: any[] = [
    // Unmerge any leftover merges before applying clean section merges
    {
      unmergeCells: {
        range: { sheetId: dateSheetId, startRowIndex: 0, endRowIndex: 2000, startColumnIndex: 0, endColumnIndex: 12 },
      },
    },
    // Reset cell formatting cleanly
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: 0, endRowIndex: 2000, startColumnIndex: 0, endColumnIndex: 12 },
        cell: {
          userEnteredFormat: {
            textFormat: { fontFamily: 'Arial', fontSize: 10, foregroundColor: rgb(15, 23, 42) },
            verticalAlignment: 'MIDDLE',
            wrapStrategy: 'WRAP',
          },
        },
        fields: 'userEnteredFormat',
      },
    },
    // Set explicit column widths for A..J
    ...dateColumnWidths.map((px, idx) => ({
      updateDimensionProperties: {
        range: { sheetId: dateSheetId, dimension: 'COLUMNS', startIndex: idx, endIndex: idx + 1 },
        properties: { pixelSize: px },
        fields: 'pixelSize',
      },
    })),
    // Default comfortable row heights across populated rows
    {
      updateDimensionProperties: {
        range: { sheetId: dateSheetId, dimension: 'ROWS', startIndex: 0, endIndex: rows.length },
        properties: { pixelSize: 28 },
        fields: 'pixelSize',
      },
    },
    {
      updateDimensionProperties: {
        range: { sheetId: dateSheetId, dimension: 'ROWS', startIndex: 0, endIndex: 1 },
        properties: { pixelSize: 40 },
        fields: 'pixelSize',
      },
    },

    // Apply all merges
    ...mergeRequests.map((m) => ({
      mergeCells: {
        range: { sheetId: dateSheetId, ...m },
        mergeType: 'MERGE_ALL',
      },
    })),

    // Row 1 Banner
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(15, 23, 42),
            textFormat: { foregroundColor: rgb(251, 191, 36), bold: true, fontSize: 13 },
            horizontalAlignment: 'LEFT',
            verticalAlignment: 'MIDDLE',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
      },
    },

    // Row 2 Meta Strip
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(241, 245, 249),
            textFormat: { foregroundColor: rgb(51, 65, 85), bold: true, fontSize: 10 },
            verticalAlignment: 'MIDDLE',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 1, endColumnIndex: 2 },
        cell: { userEnteredFormat: { numberFormat: { type: 'TEXT' } } },
        fields: 'userEnteredFormat.numberFormat',
      },
    },
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 5, endColumnIndex: 7 },
        cell: { userEnteredFormat: { numberFormat: { type: 'TEXT' } } },
        fields: 'userEnteredFormat.numberFormat',
      },
    },

    // --- SECTION 1 STYLING (KPI SUMMARY) ---
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec1TitleIdx, endRowIndex: sec1TitleIdx + 1, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(30, 41, 59),
            textFormat: { foregroundColor: rgb(255, 255, 255), bold: true, fontSize: 10 },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec1HeaderIdx, endRowIndex: sec1HeaderIdx + 1, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(15, 118, 110),
            textFormat: { foregroundColor: rgb(255, 255, 255), bold: true, fontSize: 10 },
            horizontalAlignment: 'CENTER',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec1DataStartIdx, endRowIndex: sec1DataEndIdx, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(255, 255, 255),
            textFormat: { foregroundColor: rgb(30, 41, 59), fontSize: 10 },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    // Zebra tint on middle KPI row
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec1DataStartIdx + 1, endRowIndex: sec1DataStartIdx + 2, startColumnIndex: 0, endColumnIndex: 10 },
        cell: { userEnteredFormat: { backgroundColor: rgb(248, 250, 252) } },
        fields: 'userEnteredFormat.backgroundColor',
      },
    },
    // Bold numeric KPI values + right alignment + #,##0
    ...[2, 5, 8].map((colIdx) => ({
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec1DataStartIdx, endRowIndex: sec1DataEndIdx, startColumnIndex: colIdx, endColumnIndex: colIdx + (colIdx === 8 ? 2 : 1) },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'NUMBER', pattern: '#,##0' },
            textFormat: { bold: true, foregroundColor: rgb(15, 23, 42) },
            horizontalAlignment: 'RIGHT',
          },
        },
        fields: 'userEnteredFormat(numberFormat,textFormat,horizontalAlignment)',
      },
    })),
    // Highlight Net Revenue cell in Section 1
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec1DataEndIdx - 1, endRowIndex: sec1DataEndIdx, startColumnIndex: 5, endColumnIndex: 6 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(236, 253, 245),
            textFormat: { bold: true, foregroundColor: rgb(6, 95, 70), fontSize: 11 },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    {
      updateBorders: {
        range: { sheetId: dateSheetId, startRowIndex: sec1HeaderIdx, endRowIndex: sec1DataEndIdx, startColumnIndex: 0, endColumnIndex: 10 },
        ...border,
        innerHorizontal: border.top,
        innerVertical: border.left,
      },
    },

    // --- SECTION 2 STYLING (DISH BREAKDOWN) ---
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec2TitleIdx, endRowIndex: sec2TitleIdx + 1, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(30, 41, 59),
            textFormat: { foregroundColor: rgb(255, 255, 255), bold: true, fontSize: 10 },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec2HeaderIdx, endRowIndex: sec2HeaderIdx + 1, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(30, 64, 175),
            textFormat: { foregroundColor: rgb(255, 255, 255), bold: true, fontSize: 10 },
            horizontalAlignment: 'CENTER',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
      },
    },
    ...Array.from({ length: Math.max(1, report.dishBreakdown.length) }, (_, i) => ({
      repeatCell: {
        range: {
          sheetId: dateSheetId,
          startRowIndex: sec2DataStartRow1 - 1 + i,
          endRowIndex: sec2DataStartRow1 + i,
          startColumnIndex: 0,
          endColumnIndex: 10,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: i % 2 === 1 ? rgb(248, 250, 252) : rgb(255, 255, 255),
          },
        },
        fields: 'userEnteredFormat.backgroundColor',
      },
    })),
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec2DataStartRow1 - 1, endRowIndex: sec2TotalIdx + 1, startColumnIndex: 7, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'NUMBER', pattern: '#,##0' },
            horizontalAlignment: 'RIGHT',
          },
        },
        fields: 'userEnteredFormat(numberFormat,horizontalAlignment)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec2TotalIdx, endRowIndex: sec2TotalIdx + 1, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(236, 253, 245),
            textFormat: { foregroundColor: rgb(6, 95, 70), bold: true, fontSize: 10 },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    {
      updateBorders: {
        range: { sheetId: dateSheetId, startRowIndex: sec2HeaderIdx, endRowIndex: sec2TotalIdx + 1, startColumnIndex: 0, endColumnIndex: 10 },
        ...border,
        innerHorizontal: border.top,
        innerVertical: border.left,
      },
    },

    // --- SECTION 3 STYLING (PAYMENT & LOCATION) ---
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec3TitleIdx, endRowIndex: sec3TitleIdx + 1, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(30, 41, 59),
            textFormat: { foregroundColor: rgb(255, 255, 255), bold: true, fontSize: 10 },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec3HeaderIdx, endRowIndex: sec3HeaderIdx + 1, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(146, 64, 14),
            textFormat: { foregroundColor: rgb(255, 255, 255), bold: true, fontSize: 10 },
            horizontalAlignment: 'CENTER',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec3DataStartIdx, endRowIndex: sec3DataEndIdx, startColumnIndex: 6, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'NUMBER', pattern: '#,##0' },
            horizontalAlignment: 'RIGHT',
          },
        },
        fields: 'userEnteredFormat(numberFormat,horizontalAlignment)',
      },
    },
    {
      updateBorders: {
        range: { sheetId: dateSheetId, startRowIndex: sec3HeaderIdx, endRowIndex: sec3DataEndIdx, startColumnIndex: 0, endColumnIndex: 10 },
        ...border,
        innerHorizontal: border.top,
        innerVertical: border.left,
      },
    },

    // --- SECTION 4 STYLING (ORDER DETAILS LEDGER) ---
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec4TitleIdx, endRowIndex: sec4TitleIdx + 1, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(15, 23, 42),
            textFormat: { foregroundColor: rgb(255, 255, 255), bold: true, fontSize: 10 },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec4HeaderIdx, endRowIndex: sec4HeaderIdx + 1, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(15, 118, 110),
            textFormat: { foregroundColor: rgb(255, 255, 255), bold: true, fontSize: 10 },
            horizontalAlignment: 'CENTER',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
      },
    },
    // Order row zebra + status tinting + TEXT format for timestamp col B
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec4DataStartRow1 - 1, endRowIndex: sec4DataEndRow1, startColumnIndex: 1, endColumnIndex: 2 },
        cell: { userEnteredFormat: { numberFormat: { type: 'TEXT' } } },
        fields: 'userEnteredFormat.numberFormat',
      },
    },
    ...orderRowStatuses.map((status, idx) => {
      const r0 = sec4DataStartRow1 - 1 + idx;
      let bg = idx % 2 === 1 ? rgb(248, 250, 252) : rgb(255, 255, 255);
      if (status === 'CANCELLED' || status === 'REJECTED') {
        bg = rgb(254, 242, 242);
      } else if (status === 'DELIVERED') {
        bg = rgb(240, 253, 244);
      }
      return {
        repeatCell: {
          range: { sheetId: dateSheetId, startRowIndex: r0, endRowIndex: r0 + 1, startColumnIndex: 0, endColumnIndex: 10 },
          cell: { userEnteredFormat: { backgroundColor: bg } },
          fields: 'userEnteredFormat.backgroundColor',
        },
      };
    }),
    // Numeric formatting for Qty (col F) & Net Total (col J)
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec4DataStartRow1 - 1, endRowIndex: sec4TotalIdx + 1, startColumnIndex: 5, endColumnIndex: 6 },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'NUMBER', pattern: '#,##0' },
            horizontalAlignment: 'RIGHT',
          },
        },
        fields: 'userEnteredFormat(numberFormat,horizontalAlignment)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec4DataStartRow1 - 1, endRowIndex: sec4TotalIdx + 1, startColumnIndex: 9, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'NUMBER', pattern: '#,##0' },
            horizontalAlignment: 'RIGHT',
          },
        },
        fields: 'userEnteredFormat(numberFormat,horizontalAlignment)',
      },
    },
    // Grand Total row
    {
      repeatCell: {
        range: { sheetId: dateSheetId, startRowIndex: sec4TotalIdx, endRowIndex: sec4TotalIdx + 1, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(236, 253, 245),
            textFormat: { foregroundColor: rgb(6, 95, 70), bold: true, fontSize: 10 },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    {
      updateBorders: {
        range: { sheetId: dateSheetId, startRowIndex: sec4HeaderIdx, endRowIndex: sec4TotalIdx + 1, startColumnIndex: 0, endColumnIndex: 10 },
        ...border,
        innerHorizontal: border.top,
        innerVertical: border.left,
      },
    },

    // --- DAILY HISTORY MASTER TAB FORMATS ---
    ...historyColumnWidths.map((px, idx) => ({
      updateDimensionProperties: {
        range: { sheetId: historySheetId, dimension: 'COLUMNS', startIndex: idx, endIndex: idx + 1 },
        properties: { pixelSize: px },
        fields: 'pixelSize',
      },
    })),
    {
      repeatCell: {
        range: { sheetId: historySheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 13 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(15, 23, 42),
            textFormat: { foregroundColor: rgb(251, 191, 36), bold: true, fontSize: 10 },
            horizontalAlignment: 'CENTER',
            verticalAlignment: 'MIDDLE',
            wrapStrategy: 'WRAP',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)',
      },
    },
    {
      updateBorders: {
        range: { sheetId: historySheetId, startRowIndex: 0, endRowIndex: targetHistoryRow1, startColumnIndex: 0, endColumnIndex: 13 },
        ...border,
        innerHorizontal: border.top,
        innerVertical: border.left,
      },
    },
    {
      repeatCell: {
        range: { sheetId: historySheetId, startRowIndex: 1, endRowIndex: targetHistoryRow1, startColumnIndex: 5, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'NUMBER', pattern: '#,##0' },
            horizontalAlignment: 'RIGHT',
          },
        },
        fields: 'userEnteredFormat(numberFormat,horizontalAlignment)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: historySheetId, startRowIndex: 1, endRowIndex: targetHistoryRow1, startColumnIndex: 0, endColumnIndex: 1 },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'TEXT' },
            textFormat: { bold: true },
          },
        },
        fields: 'userEnteredFormat(numberFormat,textFormat)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: historySheetId, startRowIndex: 1, endRowIndex: targetHistoryRow1, startColumnIndex: 11, endColumnIndex: 12 },
        cell: { userEnteredFormat: { numberFormat: { type: 'TEXT' } } },
        fields: 'userEnteredFormat.numberFormat',
      },
    },
    {
      updateSheetProperties: {
        properties: {
          sheetId: historySheetId,
          gridProperties: { frozenRowCount: 1 },
        },
        fields: 'gridProperties.frozenRowCount',
      },
    },
    {
      updateSheetProperties: {
        properties: {
          sheetId: dateSheetId,
          gridProperties: { frozenRowCount: 2 },
        },
        fields: 'gridProperties.frozenRowCount',
      },
    },
  ];

  await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${cleanId}:batchUpdate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ requests: formatRequests }),
  });

  return {
    spreadsheetId: cleanId,
    spreadsheetUrl:
      meta.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${cleanId}#gid=${dateSheetId}`,
    ordersTabTitle: dateTabTitle,
    summaryTabTitle: dateTabTitle,
    historyTabTitle,
    report,
  };
}

export async function syncOrdersToSpreadsheet(
  accessToken: string,
  spreadsheetId: string,
  orders: Order[],
  restaurantName = 'Shwe Mandalay Grill',
  exportedBy = 'Admin'
): Promise<{ updatedRows: number; sheetTitle: string }> {
  const todayKey = new Date().toISOString().slice(0, 10);
  const res = await exportDailyLedgerToSpreadsheet({
    accessToken,
    spreadsheetId,
    orders,
    dateKey: todayKey,
    scope: 'all',
    restaurantName,
    exportedBy,
  });
  return {
    updatedRows: res.report.totalOrdersCount,
    sheetTitle: res.ordersTabTitle,
  };
}
