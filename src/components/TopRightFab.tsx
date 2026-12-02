import React, { useEffect, useState } from 'react';
import {
  Bot,
  Check,
  ExternalLink,
  FileSpreadsheet,
  FileUp,
  Globe,
  KeyRound,
  Layers,
  Link2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { t } from '../i18n/translations';
import type { IntegrationNode, Language, Order } from '../types';
import { apiFetch } from '../utils/api';
import {
  buildDateTabTitle,
  createRestaurantSpreadsheet,
  exportDailyLedgerToSpreadsheet,
  extractSpreadsheetId,
  getCachedSheetsToken,
  initGoogleSheetsAuth,
  signInGoogleSheets,
  signOutGoogleSheets,
} from '../utils/googleSheets';
import { RippleButton } from './RippleButton';

interface TopRightFabProps {
  isAdmin: boolean;
  language: Language;
  restaurantName?: string;
  adminName?: string;
  integrations: IntegrationNode[];
  orders: Order[];
  inspectedNode: IntegrationNode | null;
  onClearInspected: () => void;
  onIntegrationsUpdated: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const TopRightFab: React.FC<TopRightFabProps> = ({
  isAdmin,
  language,
  restaurantName = 'Shwe Mandalay Grill',
  adminName = 'Admin',
  integrations,
  orders,
  inspectedNode,
  onClearInspected,
  onIntegrationsUpdated,
  onNotify,
}) => {
  const [openCascade, setOpenCascade] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNode, setEditingNode] = useState<IntegrationNode | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Form states for add/edit integration
  const [type, setType] = useState<IntegrationNode['type']>('api');
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [botToken, setBotToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [spreadsheetId, setSpreadsheetId] = useState('');
  const [sheetTab, setSheetTab] = useState('Orders');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [agentRole, setAgentRole] = useState('');
  const [apiUrl, setApiUrl] = useState('');
  const [apiMethod, setApiMethod] = useState<'POST' | 'GET' | 'PUT'>('POST');
  const [apiKey, setApiKey] = useState('');
  const [apiMode, setApiMode] = useState<'url' | 'api' | 'file' | 'telegram_user'>('url');
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [fileMimeType, setFileMimeType] = useState('');
  const [fileContent, setFileContent] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [editingConnection, setEditingConnection] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  // Google Workspace OAuth state (access token kept in memory only)
  const [googleUserEmail, setGoogleUserEmail] = useState<string | null>(null);
  const [sheetsLoading, setSheetsLoading] = useState(false);
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);

  useEffect(() => {
    const unsub = initGoogleSheetsAuth(
      (user) => setGoogleUserEmail(user.email),
      () => setGoogleUserEmail(null)
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (inspectedNode) {
      openNodeModal(inspectedNode);
      onClearInspected();
    }
  }, [inspectedNode, onClearInspected]);

  const defaultOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  const openNodeModal = (node: IntegrationNode) => {
    setIsCreating(false);
    setEditingNode(node);
    setType(node.type);
    setName(node.name);
    setSubtitle(node.subtitle);
    setBotToken(node.config.botToken || '');
    setChatId(node.config.chatId || '');
    setWebsiteUrl(node.config.websiteUrl || defaultOrigin);
    setEditingConnection(!node.connected);
    setSpreadsheetId(node.config.spreadsheetId || '');
    setSheetTab(node.config.sheetTab || 'Orders');
    setWebhookUrl(node.config.webhookUrl || '');
    setAgentRole(node.config.agentRole || '');
    setApiUrl(node.config.apiUrl || '');
    setApiMethod(node.config.apiMethod || 'POST');
    setApiKey(node.config.apiKey || '');
    setApiMode(node.config.apiType || 'api');
    setFileName(node.config.fileName || '');
    setFileSize(node.config.fileSize || 0);
    setFileMimeType(node.config.fileMimeType || '');
    setFileContent(node.config.fileContent || '');
    setOpenCascade(false);
    setModalOpen(true);
  };

  const openAddModal = () => {
    setIsCreating(true);
    setEditingNode(null);
    setType('api');
    setName('');
    setSubtitle('');
    setBotToken('');
    setChatId('');
    setWebsiteUrl(defaultOrigin);
    setEditingConnection(true);
    setSpreadsheetId('');
    setSheetTab('Orders');
    setWebhookUrl('');
    setAgentRole('');
    setApiUrl('');
    setApiMethod('POST');
    setApiKey('');
    setApiMode('url');
    setFileName('');
    setFileSize(0);
    setFileMimeType('');
    setFileContent('');
    setOpenCascade(false);
    setModalOpen(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onNotify(
        language === 'my'
          ? 'File အရွယ်အစား 2MB ထက် မကျော်ရပါ။'
          : 'Please choose a file smaller than 2MB.',
        'error'
      );
      return;
    }

    setFileName(file.name);
    setFileSize(file.size);
    setFileMimeType(file.type || 'application/octet-stream');
    if (!name.trim()) {
      setName(file.name.replace(/\.[^/.]+$/, ''));
    }

    const isTextReadable =
      file.type.startsWith('text/') ||
      /\.(json|csv|txt|md|xml|yaml|yml)$/i.test(file.name);

    if (isTextReadable) {
      try {
        const text = await file.text();
        setFileContent(text.slice(0, 150000));
      } catch {
        setFileContent('');
      }
    } else {
      setFileContent('');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;

    if (type === 'api') {
      if (apiMode === 'url' && !apiUrl.trim()) {
        onNotify(
          language === 'my' ? 'URL ဖြည့်သွင်းပေးပါ။' : 'Please enter the URL.',
          'error'
        );
        return;
      }
      if (apiMode === 'api' && !apiUrl.trim() && !apiKey.trim()) {
        onNotify(
          language === 'my'
            ? 'API Key သို့မဟုတ် API URL ထည့်သွင်းပေးပါ။'
            : 'Please enter an API Key or Endpoint URL.',
          'error'
        );
        return;
      }
      if (apiMode === 'file' && !fileName.trim()) {
        onNotify(
          language === 'my' ? 'File တစ်ခု ရွေးချယ်ထည့်သွင်းပေးပါ။' : 'Please select a file to attach.',
          'error'
        );
        return;
      }
      if (apiMode === 'telegram_user' && !chatId.trim()) {
        onNotify(
          language === 'my'
            ? 'Telegram User ID ဖြည့်သွင်းပေးပါ။'
            : 'Please enter the Telegram User ID.',
          'error'
        );
        return;
      }
    }

    const cleanSheetId = type === 'google_sheet' ? extractSpreadsheetId(spreadsheetId) : spreadsheetId.trim();
    if (type === 'google_sheet' && !cleanSheetId && !webhookUrl.trim() && !getCachedSheetsToken()) {
      onNotify(
        language === 'my'
          ? 'Google Sheet Link / ID ထည့်ပါ (သို့) Google ဖြင့် New Sheet ဖန်တီးပါ။'
          : 'Please paste a Google Sheet Link / ID or create a New Sheet.',
        'error'
      );
      return;
    }

    setSaving(true);
    try {
      const normalizedApiUrl =
        type === 'api' && apiMode === 'url' && apiUrl.trim() && !/^https?:\/\//i.test(apiUrl.trim())
          ? `https://${apiUrl.trim()}`
          : apiUrl.trim();

      const apiDefaultName =
        apiMode === 'url'
          ? 'URL Connection'
          : apiMode === 'file'
            ? fileName || 'File Connection'
            : apiMode === 'telegram_user'
              ? `Telegram User (${chatId.trim()})`
              : 'API Connection';

      const apiDefaultSubtitle =
        apiMode === 'url'
          ? `URL: ${normalizedApiUrl}`
          : apiMode === 'file'
            ? `File: ${fileName.trim()}`
            : apiMode === 'telegram_user'
              ? `Telegram User ID: ${chatId.trim()}`
              : /^https?:\/\//i.test(normalizedApiUrl)
                ? `${apiMethod} API Endpoint`
                : 'API Key / Token Connected';

      const payload = {
        type,
        name:
          name.trim() ||
          (type === 'api'
            ? apiDefaultName
            : type === 'telegram'
              ? 'Telegram Order Bot'
              : type === 'google_sheet'
                ? 'Google Sheets Ledger'
                : 'Custom AI Agent'),
        subtitle:
          type === 'api'
            ? apiDefaultSubtitle
            : subtitle.trim() ||
              (type === 'telegram'
                ? '24/7 AI Assistant & Instant Telegram Order Sync'
                : type === 'google_sheet'
                  ? 'Daily Accounting Tables & Order Sync'
                  : 'Active API connection'),
        connected:
          type === 'api'
            ? apiMode === 'file'
              ? Boolean(fileName.trim())
              : apiMode === 'telegram_user'
                ? Boolean(chatId.trim())
                : apiMode === 'api'
                  ? Boolean(normalizedApiUrl || apiKey.trim())
                  : Boolean(normalizedApiUrl)
            : type === 'telegram'
              ? Boolean(botToken.trim())
              : type === 'google_sheet'
                ? Boolean(cleanSheetId || webhookUrl.trim() || getCachedSheetsToken())
                : true,
        lastSyncAt: new Date().toISOString(),
        config: {
          botToken: botToken.trim(),
          chatId: chatId.trim(),
          websiteUrl: websiteUrl.trim() || defaultOrigin,
          spreadsheetId: cleanSheetId,
          sheetTab: sheetTab.trim() || 'Orders',
          webhookUrl: webhookUrl.trim(),
          agentRole: agentRole.trim(),
          model: 'gemini-4-hydrogen',
          apiUrl: normalizedApiUrl,
          apiMethod: apiMode === 'url' ? 'GET' : apiMethod,
          apiKey: apiKey.trim(),
          ...(type === 'api'
            ? {
                apiType: apiMode,
                fileName: fileName.trim(),
                fileSize,
                fileMimeType,
                fileContent,
              }
            : {}),
        },
      };

      if (isCreating) {
        await apiFetch('/api/integrations', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify(
          language === 'my' ? 'ချိတ်ဆက်မှုအသစ် ထည့်သွင်းပြီးပါပြီ' : 'New connection added!',
          'success'
        );
      } else if (editingNode) {
        await apiFetch(`/api/integrations/${editingNode.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onNotify(
          type === 'telegram'
            ? language === 'my'
              ? 'Telegram AI Bot ချိတ်ဆက်ဖွင့်လှစ်ပြီးပါပြီ'
              : 'Telegram AI Bot active & saved!'
            : type === 'google_sheet'
              ? language === 'my'
                ? 'Google Sheet ချိတ်ဆက်ပြီးပါပြီ — Admin Panel မှ နေ့စဉ်စာရင်း တိုက်ရိုက်ထုတ်နိုင်ပါပြီ!'
                : 'Google Sheet connected! You can export Daily Reports directly from Admin Panel.'
              : language === 'my'
                ? 'ချိတ်ဆက်မှု သိမ်းဆည်းပြီးပါပြီ'
                : 'Integration updated!',
          'success'
        );
      }

      await onIntegrationsUpdated();
      setModalOpen(false);
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnectNode = async () => {
    if (!editingNode || !isAdmin) return;
    setSaving(true);
    try {
      const nextConfig =
        editingNode.type === 'telegram'
          ? {
              ...editingNode.config,
              botToken: '',
              chatId: '',
            }
          : editingNode.config;

      await apiFetch(`/api/integrations/${editingNode.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          connected: false,
          config: nextConfig,
        }),
      });
      if (editingNode.type === 'telegram') {
        setBotToken('');
        setChatId('');
      }
      setEditingNode({ ...editingNode, connected: false, config: nextConfig });
      setEditingConnection(true);
      await onIntegrationsUpdated();
      onNotify(
        language === 'my'
          ? `${editingNode.name} ချိတ်ဆက်မှု ဖြုတ်ပြီးပါပြီ`
          : `${editingNode.name} disconnected`,
        'success'
      );
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!editingNode) return;
    setTesting(true);
    try {
      await apiFetch(`/api/integrations/${editingNode.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: name.trim() || editingNode.name,
          subtitle: subtitle.trim() || editingNode.subtitle,
          config: {
            ...editingNode.config,
            botToken: botToken.trim(),
            chatId: chatId.trim(),
            spreadsheetId: spreadsheetId.trim(),
            sheetTab: sheetTab.trim() || 'Orders',
            webhookUrl: webhookUrl.trim(),
            agentRole: agentRole.trim(),
            apiUrl: apiUrl.trim(),
            apiMethod: apiMode === 'url' ? 'GET' : apiMethod,
            apiKey: apiKey.trim(),
            ...(type === 'api'
              ? {
                  apiType: apiMode,
                  fileName: fileName.trim(),
                  fileSize,
                  fileMimeType,
                  fileContent,
                }
              : {}),
          },
        }),
      });
      const res = await apiFetch<{ message: string }>(`/api/integrations/${editingNode.id}/test`, {
        method: 'POST',
      });
      await onIntegrationsUpdated();
      onNotify(res.message, 'success');
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setTesting(false);
    }
  };

  const handleDeleteNode = async () => {
    if (!editingNode || !isAdmin) return;
    try {
      await apiFetch(`/api/integrations/${editingNode.id}`, { method: 'DELETE' });
      await onIntegrationsUpdated();
      setModalOpen(false);
      onNotify('Integration removed', 'success');
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const handleGoogleSignIn = async () => {
    setSheetsLoading(true);
    try {
      const { user } = await signInGoogleSheets();
      setGoogleUserEmail(user.email);
      onNotify(`Connected Google account: ${user.email}`, 'success');
    } catch (err: any) {
      onNotify(err.message || 'Google Sign-In cancelled', 'error');
    } finally {
      setSheetsLoading(false);
    }
  };

  const handleCreateSpreadsheet = async () => {
    let token = getCachedSheetsToken();
    if (!token) {
      try {
        const res = await signInGoogleSheets();
        token = res.accessToken;
        setGoogleUserEmail(res.user.email);
      } catch (err: any) {
        onNotify(err.message, 'error');
        return;
      }
    }
    setSheetsLoading(true);
    try {
      const created = await createRestaurantSpreadsheet(
        token,
        `Shwe Mandalay Grill Orders (${new Date().toISOString().slice(0, 10)})`
      );
      setSpreadsheetId(created.spreadsheetId);
      setSheetTab(created.sheetTitle);
      if (editingNode) {
        const updated = await apiFetch<IntegrationNode>(`/api/integrations/${editingNode.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            connected: true,
            lastSyncAt: new Date().toISOString(),
            config: {
              ...editingNode.config,
              spreadsheetId: created.spreadsheetId,
              sheetTab: created.sheetTitle,
            },
          }),
        });
        setEditingNode(updated);
        setEditingConnection(false);
        await onIntegrationsUpdated();
      }
      onNotify(
        language === 'my'
          ? 'Google Sheet အသစ် ဖန်တီးချိတ်ဆက်ပြီးပါပြီ! နေ့စဉ်စာရင်း တိုက်ရိုက်ထုတ်နိုင်ပါပြီ။'
          : `Created & linked Google Sheet! ID: ${created.spreadsheetId}`,
        'success'
      );
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setSheetsLoading(false);
    }
  };

  const executeConfirmSyncToSheet = async () => {
    setConfirmOverwriteOpen(false);
    const cleanId = extractSpreadsheetId(spreadsheetId);
    if (!cleanId && !webhookUrl.trim()) {
      onNotify(
        language === 'my'
          ? 'Spreadsheet Link / ID သို့မဟုတ် Webhook URL အရင်ထည့်ပါ။'
          : 'Please create or enter a Spreadsheet Link / ID first.',
        'error'
      );
      return;
    }

    setSheetsLoading(true);
    try {
      const todayKey = new Date().toISOString().slice(0, 10);
      let syncedSummaryText = '';

      if (cleanId) {
        let token = getCachedSheetsToken();
        if (!token) {
          const authRes = await signInGoogleSheets();
          token = authRes.accessToken;
          setGoogleUserEmail(authRes.user.email);
        }
        const res = await exportDailyLedgerToSpreadsheet({
          accessToken: token,
          spreadsheetId: cleanId,
          ordersTabName: sheetTab.trim() || 'Orders',
          orders,
          dateKey: todayKey,
          scope: 'all',
          restaurantName,
          exportedBy: adminName,
        });
        syncedSummaryText = `${res.report.totalOrdersCount} orders → ${res.summaryTabTitle} & ${res.ordersTabTitle}`;
      }

      if (webhookUrl.trim()) {
        await apiFetch('/api/integrations/google-sheet/export-daily', {
          method: 'POST',
          body: JSON.stringify({ dateKey: todayKey, scope: 'all' }),
        });
      }

      if (editingNode) {
        await apiFetch(`/api/integrations/${editingNode.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            connected: true,
            lastSyncAt: new Date().toISOString(),
            config: {
              ...editingNode.config,
              spreadsheetId: cleanId,
              sheetTab: sheetTab.trim() || 'Orders',
              webhookUrl: webhookUrl.trim(),
            },
          }),
        });
        await onIntegrationsUpdated();
      }
      onNotify(
        language === 'my'
          ? `Google Sheet Table စာရင်းများ (${syncedSummaryText || `${orders.length} orders`}) မှတ်သားပြီးပါပြီ!`
          : `Synced formatted tables (${syncedSummaryText || `${orders.length} orders`}) to Google Sheet!`,
        'success'
      );
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setSheetsLoading(false);
    }
  };

  const handleQuickSheetSyncClick = async () => {
    const cleanId = extractSpreadsheetId(spreadsheetId);
    if (cleanId && !getCachedSheetsToken()) {
      setSheetsLoading(true);
      try {
        const res = await signInGoogleSheets();
        setGoogleUserEmail(res.user.email);
      } catch (err: any) {
        onNotify(err.message || 'Google Sign-In cancelled', 'error');
        setSheetsLoading(false);
        return;
      } finally {
        setSheetsLoading(false);
      }
    }
    setConfirmOverwriteOpen(true);
  };

  const nodeIcon = (nodeType: IntegrationNode['type']) => {
    if (nodeType === 'api') return <Link2 className="w-4 h-4" />;
    if (nodeType === 'telegram') return <Send className="w-4 h-4" />;
    if (nodeType === 'google_sheet') return <FileSpreadsheet className="w-4 h-4" />;
    return <Bot className="w-4 h-4" />;
  };

  const nodeColorClass = (node: IntegrationNode) => {
    if (!node.connected) {
      return 'glass-surface-sub text-[var(--app-text-muted)]';
    }
    if (node.type === 'api') {
      return 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-border)] shadow-md';
    }
    if (node.type === 'telegram') {
      return 'bg-[var(--app-accent-soft)] text-[var(--app-accent-text)] border-[var(--app-accent-border)] shadow-md';
    }
    if (node.type === 'google_sheet') {
      return 'bg-emerald-500/90 text-white border-emerald-400 shadow-md';
    }
    return 'bg-[var(--app-magenta-soft)] text-[var(--app-magenta-text)] border-[var(--app-magenta-border)] shadow-md';
  };

  return (
    <>
      {/* Top-Right FAB Anchor */}
      <div className="fixed top-4 right-5 z-40 flex flex-col items-end">
        <RippleButton
          variant="primary"
          onClick={() => setOpenCascade((prev) => !prev)}
          title={t(language, 'connectedFabTitle')}
          aria-expanded={openCascade}
          className="!w-12 !h-12 !rounded-full !p-0 border-2 border-[var(--btn-primary-border)] shadow-lg"
        >
          {openCascade ? <X className="w-5 h-5" /> : <Layers className="w-5 h-5" />}
        </RippleButton>

        {/* Circular Shape Cascade Dropdown */}
        {openCascade && (
          <div className="mt-3 flex flex-col items-end gap-2.5">
            {integrations.map((node, index) => (
              <div
                key={node.id}
                className="flex items-center gap-2.5 transition-all duration-200"
                style={{
                  animation: `waterWobble 280ms cubic-bezier(0.34, 1.56, 0.64, 1) ${index * 45}ms both`,
                }}
              >
                <span className="px-2.5 py-1 rounded-lg text-xs font-medium glass-panel text-[var(--app-text)] shadow-sm whitespace-nowrap">
                  {node.name}
                </span>
                <button
                  type="button"
                  onClick={() => openNodeModal(node)}
                  className={`w-11 h-11 rounded-full border-2 flex items-center justify-center transition-transform hover:scale-110 active:scale-90 cursor-pointer ${nodeColorClass(
                    node
                  )}`}
                  title={node.name}
                >
                  {nodeIcon(node.type)}
                </button>
              </div>
            ))}

            {/* Bottom (+) Circular Button to connect additional agents/sheets */}
            {isAdmin && (
              <div className="flex items-center gap-2.5 pt-1">
                <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--app-magenta-soft)] border border-[var(--app-magenta-border)] text-[var(--app-magenta-text)] shadow-sm whitespace-nowrap">
                  {t(language, 'addConnection')}
                </span>
                <RippleButton
                  variant="secondary"
                  onClick={openAddModal}
                  aria-label="Connect new agent or sheet"
                  className="!w-11 !h-11 !rounded-full !p-0 border-2 border-dashed !border-[var(--app-accent-border)] !text-[var(--app-accent-text)]"
                >
                  <Plus className="w-5 h-5" />
                </RippleButton>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Integration Inspector / Connector Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl glass-panel p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-[var(--app-glass-border)]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[var(--app-accent-soft)] text-[var(--app-accent-text)] flex items-center justify-center">
                  {nodeIcon(type)}
                </div>
                <div>
                  <h3 className="font-display font-bold text-lg">
                    {isCreating
                      ? language === 'my'
                        ? 'ချိတ်ဆက်မှုအသစ် ထည့်သွင်းရန်'
                        : 'Add New Connection'
                      : editingNode?.name}
                  </h3>
                  <p className="text-xs text-[var(--app-text-muted)]">
                    {isCreating
                      ? language === 'my'
                        ? 'URL၊ API၊ File သို့မဟုတ် Telegram User ID ရွေးချယ်ချိတ်ဆက်ပါ'
                        : 'Choose URL, API, File Upload, or Telegram User ID'
                      : editingNode?.subtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:bg-[var(--app-glass-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!isAdmin ? (
              <div className="py-6 text-sm text-[var(--app-text)] space-y-2">
                <p>
                  {language === 'my'
                    ? 'ဤချိတ်ဆက်မှုများကို ဆိုင်ပိုင်ရှင် Admin အကောင့်ဖြင့်သာ ပြင်ဆင်နိုင်ပါသည်။'
                    : 'Integration tokens and Google Sheet sync controls are managed by the Master Admin.'}
                </p>
                <div className="p-3 rounded-lg glass-surface-sub text-xs">
                  Status: {editingNode?.connected ? 'Active' : 'Standby'}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSave} className="mt-4 space-y-4">
                {(() => {
                  const isConnectedSummaryView = Boolean(
                    editingNode?.connected && !isCreating && !editingConnection
                  );
                  const maskTail = (val: string, keep = 4) => {
                    const clean = val.trim();
                    if (!clean) return '••••';
                    return clean.length <= keep ? `••••${clean}` : `••••${clean.slice(-keep)}`;
                  };

                  return (
                    <>
                      {!isConnectedSummaryView && (
                        type === 'api' ? (
                          <div>
                            <label className="block text-xs font-semibold mb-1">Display Name</label>
                            <input
                              type="text"
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              placeholder={
                                language === 'my'
                                  ? 'ဥပမာ - Delivery Link / Price File / Staff Telegram'
                                  : 'e.g. Delivery Link / Price List / Staff Telegram'
                              }
                              className="w-full px-3 py-2 rounded-lg glass-input text-sm outline-none"
                            />
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold mb-1">Display Name</label>
                              <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. Delivery / POS API"
                                className="w-full px-3 py-2 rounded-lg glass-input text-sm outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold mb-1">Role / Purpose</label>
                              <input
                                type="text"
                                value={subtitle}
                                onChange={(e) => setSubtitle(e.target.value)}
                                placeholder="Auto-sync daily orders via API"
                                className="w-full px-3 py-2 rounded-lg glass-input text-sm outline-none"
                              />
                            </div>
                          </div>
                        )
                      )}

                      {type === 'api' && isConnectedSummaryView && (
                        <div className="space-y-3.5 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                              <span className="text-xs font-bold text-emerald-500">
                                {apiMode === 'url'
                                  ? language === 'my'
                                    ? 'URL ချိတ်ဆက်မှု အလုပ်လုပ်နေပါသည်'
                                    : 'URL Connection Active'
                                  : apiMode === 'file'
                                    ? language === 'my'
                                      ? 'File ချိတ်ဆက်မှု အဆင်သင့်ဖြစ်နေပါသည်'
                                      : 'File Linked & Ready'
                                    : apiMode === 'telegram_user'
                                      ? language === 'my'
                                        ? 'Telegram User ID ချိတ်ဆက်ပြီးပါပြီ'
                                        : 'Telegram User Alert Active'
                                      : language === 'my'
                                        ? 'API ချိတ်ဆက်မှု အလုပ်လုပ်နေပါသည်'
                                        : 'API Connection Active'}
                              </span>
                            </div>
                            <span className="px-2 py-0.5 rounded-md glass-surface-sub text-[var(--app-accent-text)] text-[11px] font-mono-tabular uppercase">
                              {apiMode === 'telegram_user'
                                ? 'User ID'
                                : apiMode === 'api'
                                  ? /^https?:\/\//i.test(apiUrl.trim())
                                    ? `${apiMethod} API`
                                    : 'API Key'
                                  : apiMode}
                            </span>
                          </div>

                          <div className="text-xs text-[var(--app-text)] space-y-1.5 leading-relaxed">
                            <p className="flex items-start gap-2">
                              <Sparkles className="w-3.5 h-3.5 text-[var(--app-accent-text)] shrink-0 mt-0.5" />
                              <span>
                                {apiMode === 'url'
                                  ? language === 'my'
                                    ? 'Order တင်တိုင်းနှင့် အခြေအနေပြောင်းတိုင်း ချိတ်ဆက်ထားသော URL သို့ အလိုအလျောက် Sync ပို့ပေးပါမည်။'
                                    : 'Automatically receives live order updates whenever customers place or update orders.'
                                  : apiMode === 'file'
                                    ? language === 'my'
                                      ? 'ထည့်သွင်းထားသော File ကို စနစ်ထဲတွင် လုံခြုံစွာ သိမ်းဆည်းထားပြီး အချိန်မရွေး အသုံးပြုနိုင်ပါသည်။'
                                      : 'Your attached file is safely stored in this workspace and ready whenever needed.'
                                    : apiMode === 'telegram_user'
                                      ? language === 'my'
                                        ? 'Telegram Bot မှတစ်ဆင့် ဤ User / Channel ID သို့ Order အကြောင်းကြားစာများ တိုက်ရိုက်ပို့ပေးနေပါသည်။'
                                        : 'Instant order notifications are routed to this Telegram ID via your active Telegram Bot.'
                                      : language === 'my'
                                        ? 'API Key / Endpoint အချက်အလက်များကို လုံခြုံစွာ ဖုံးအုပ်သိမ်းဆည်းထားပြီး ချိတ်ဆက်အလုပ်လုပ်နေပါသည်။'
                                        : 'API credentials and connection details are securely stored and kept private while active.'}
                              </span>
                            </p>
                            <p className="flex items-start gap-2">
                              <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                              <span>
                                {language === 'my'
                                  ? 'အချက်အလက်ပြင်ဆင်လိုပါက အောက်ပါ "ပြင်ဆင်မည်" ခလုတ်ကို နှိပ်၍ ပြောင်းလဲနိုင်ပါသည်။'
                                  : 'Settings are locked cleanly for safety. Use Edit Connection below anytime you want to update them.'}
                              </span>
                            </p>
                          </div>

                          {apiMode === 'url' && apiUrl.trim() && (
                            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg glass-input">
                              <span className="text-xs font-mono-tabular text-[var(--app-text)] truncate">
                                {apiUrl.trim()}
                              </span>
                              {/^https?:\/\//i.test(apiUrl.trim()) && (
                                <a
                                  href={apiUrl.trim()}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="p-1 rounded text-[var(--app-text-muted)] hover:text-[var(--app-accent-text)] shrink-0"
                                  title="Open URL"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          )}

                          {apiMode === 'api' && (
                            <div className="px-3 py-2 rounded-lg glass-input text-[11px] font-mono-tabular text-[var(--app-text)] space-y-0.5">
                              {apiUrl.trim() && (
                                <div className="truncate">
                                  {/^https?:\/\//i.test(apiUrl.trim())
                                    ? `Endpoint: ${apiUrl.trim()}`
                                    : `Credential: ${maskTail(apiUrl, 5)}`}
                                </div>
                              )}
                              {apiKey.trim() && <div>Token: {maskTail(apiKey, 4)}</div>}
                            </div>
                          )}

                          {apiMode === 'file' && fileName && (
                            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg glass-input text-xs">
                              <span className="font-medium text-[var(--app-text)] truncate">
                                {fileName}
                              </span>
                              {fileSize > 0 && (
                                <span className="text-[11px] font-mono-tabular text-[var(--app-text-muted)] shrink-0">
                                  {(fileSize / 1024).toFixed(1)} KB
                                </span>
                              )}
                            </div>
                          )}

                          {apiMode === 'telegram_user' && chatId.trim() && (
                            <div className="text-[11px] text-[var(--app-text-muted)] font-mono-tabular">
                              Linked Telegram ID: {maskTail(chatId, 4)}
                            </div>
                          )}
                        </div>
                      )}

                      {type === 'api' && !isConnectedSummaryView && (
                        <div className="space-y-3.5">
                          {/* 4-Way Connection Type Selector */}
                          <div>
                            <label className="block text-xs font-semibold mb-1.5 text-[var(--app-text)]">
                              {language === 'my' ? 'ချိတ်ဆက်မည့် အမျိုးအစား' : 'Connection Type'}
                            </label>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl glass-surface-sub">
                              {[
                                { id: 'url' as const, label: 'URL', icon: Globe },
                                { id: 'api' as const, label: 'API', icon: Link2 },
                                { id: 'file' as const, label: 'File', icon: FileUp },
                                { id: 'telegram_user' as const, label: 'User ID', icon: Send },
                              ].map((tab) => {
                                const Icon = tab.icon;
                                const active = apiMode === tab.id;
                                return (
                                  <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setApiMode(tab.id)}
                                    className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                      active
                                        ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border border-[var(--btn-primary-border)] shadow-sm'
                                        : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                                    }`}
                                  >
                                    <Icon className="w-3.5 h-3.5 shrink-0" />
                                    <span>{tab.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Panel 1: Direct URL Only */}
                          {apiMode === 'url' && (
                            <div className="p-3.5 rounded-xl glass-surface-sub space-y-2">
                              <label className="block text-xs font-semibold">
                                {language === 'my' ? 'Website / Webhook URL' : 'URL'}
                              </label>
                              <input
                                type="text"
                                required
                                value={apiUrl}
                                onChange={(e) => setApiUrl(e.target.value)}
                                placeholder="https://example.com"
                                className="w-full px-3 py-2 rounded-lg glass-input text-sm font-mono-tabular outline-none"
                              />
                            </div>
                          )}

                          {/* Panel 2: Full API Key or Endpoint */}
                          {apiMode === 'api' && (
                            <div className="space-y-3 p-3.5 rounded-xl glass-surface-sub">
                              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                                <div className="sm:col-span-3">
                                  <label className="block text-xs font-semibold mb-1">
                                    {language === 'my'
                                      ? 'API Key သို့မဟုတ် Endpoint URL'
                                      : 'API Key / Endpoint URL'}
                                  </label>
                                  <input
                                    type="text"
                                    value={apiUrl}
                                    onChange={(e) => setApiUrl(e.target.value)}
                                    placeholder="https://api.example.com/orders or API Key"
                                    className="w-full px-3 py-2 rounded-lg glass-input text-sm font-mono-tabular outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold mb-1">Method</label>
                                  <select
                                    value={apiMethod}
                                    onChange={(e) => setApiMethod(e.target.value as 'POST' | 'GET' | 'PUT')}
                                    className="w-full px-2.5 py-2 rounded-lg glass-input text-sm font-mono-tabular outline-none"
                                  >
                                    <option value="POST">POST</option>
                                    <option value="GET">GET</option>
                                    <option value="PUT">PUT</option>
                                  </select>
                                </div>
                              </div>
                              <div>
                                <label className="block text-xs font-semibold mb-1">
                                  API Key / Bearer Token (Optional)
                                </label>
                                <input
                                  type="password"
                                  value={apiKey}
                                  onChange={(e) => setApiKey(e.target.value)}
                                  placeholder="sk_live_... or Bearer token"
                                  className="w-full px-3 py-2 rounded-lg glass-input text-sm font-mono-tabular outline-none"
                                />
                              </div>
                            </div>
                          )}

                          {/* Panel 3: File Upload Only */}
                          {apiMode === 'file' && (
                            <div className="p-3.5 rounded-xl glass-surface-sub space-y-2.5">
                              <label className="block text-xs font-semibold">
                                {language === 'my'
                                  ? 'File ထည့်သွင်းရန် (JSON, CSV, TXT, PDF, Excel)'
                                  : 'Attach File (JSON, CSV, TXT, PDF, Excel)'}
                              </label>
                              <label className="flex flex-col items-center justify-center gap-1.5 px-4 py-5 rounded-xl border-2 border-dashed border-[var(--app-accent-border)] glass-input hover:border-[var(--app-accent)] cursor-pointer transition-colors">
                                <FileUp className="w-5 h-5 text-[var(--app-accent-text)]" />
                                <span className="text-xs font-medium text-[var(--app-text)]">
                                  {fileName
                                    ? fileName
                                    : language === 'my'
                                      ? 'File ရွေးချယ်ရန် နှိပ်ပါ (Max 2MB)'
                                      : 'Click to choose a file (Max 2MB)'}
                                </span>
                                {fileSize > 0 && (
                                  <span className="text-[11px] text-[var(--app-text-muted)] font-mono-tabular">
                                    {(fileSize / 1024).toFixed(1)} KB
                                  </span>
                                )}
                                <input
                                  type="file"
                                  onChange={handleFileChange}
                                  accept=".json,.csv,.txt,.md,.pdf,.xlsx,.xls,.xml"
                                  className="hidden"
                                />
                              </label>
                              {fileName && (
                                <div className="flex items-center justify-between text-xs text-emerald-500">
                                  <span className="truncate">Attached: {fileName}</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFileName('');
                                      setFileSize(0);
                                      setFileMimeType('');
                                      setFileContent('');
                                    }}
                                    className="text-rose-400 hover:underline cursor-pointer shrink-0 ml-2"
                                  >
                                    Clear
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Panel 4: Telegram User ID Only */}
                          {apiMode === 'telegram_user' && (
                            <div className="p-3.5 rounded-xl glass-surface-sub space-y-2">
                              <label className="block text-xs font-semibold">
                                {language === 'my'
                                  ? 'Telegram User ID / Channel ID'
                                  : 'Telegram User ID / Chat ID'}
                              </label>
                              <input
                                type="text"
                                required
                                value={chatId}
                                onChange={(e) => setChatId(e.target.value)}
                                placeholder="e.g. 8071908751 or -1001234567890"
                                className="w-full px-3 py-2 rounded-lg glass-input text-sm font-mono-tabular outline-none"
                              />
                              <p className="text-[11px] text-[var(--app-text-muted)]">
                                {language === 'my'
                                  ? 'ချိတ်ဆက်ထားသော Telegram Bot မှတစ်ဆင့် ဤ User ID သို့ Order အကြောင်းကြားစာများ ပို့ပေးပါမည်။'
                                  : 'Links this Telegram User / Channel ID directly to your active Telegram Bot for alerts.'}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {type === 'telegram' && isConnectedSummaryView && (
                        <div className="space-y-3.5 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                              <span className="text-xs font-bold text-emerald-500">
                                {language === 'my'
                                  ? 'Telegram AI Assistant ချိတ်ဆက်ပြီး အလုပ်လုပ်နေပါသည်'
                                  : '24/7 Telegram AI Assistant Active'}
                              </span>
                            </div>
                            {editingNode?.config.botUsername && (
                              <span className="px-2 py-0.5 rounded-md glass-surface-sub text-[var(--app-accent-text)] text-[11px] font-mono-tabular">
                                @{editingNode.config.botUsername}
                              </span>
                            )}
                          </div>

                          <div className="text-xs text-[var(--app-text)] space-y-1.5 leading-relaxed">
                            <p className="flex items-start gap-2">
                              <Sparkles className="w-3.5 h-3.5 text-[var(--app-accent-text)] shrink-0 mt-0.5" />
                              <span>
                                {language === 'my'
                                  ? 'Customer များ ဘာတွေရလဲ မေးမြန်းသမျှကို Live Menu မှ AI Assistant က အလိုအလျောက် ပြန်ဖြေပြီး Website Link ပို့ပေးပါမည်။'
                                  : 'AI Assistant automatically answers customer menu questions in Burmese/English and shares your website order link.'}
                              </span>
                            </p>
                            <p className="flex items-start gap-2">
                              <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                              <span>
                                {language === 'my'
                                  ? 'Telegram မှတစ်ဆင့် Order တင်လိုက်သည်နှင့် Admin Panel ၏ Orders စာရင်းသို့ တိုက်ရိုက်တက်လာပါမည်။'
                                  : 'Customer orders placed in Telegram automatically appear in your Admin Panel Orders queue.'}
                              </span>
                            </p>
                          </div>

                          <div className="pt-1">
                            <label className="block text-xs font-semibold mb-1 text-[var(--app-text)]">
                              {language === 'my'
                                ? 'Bot မှ ပို့ပေးမည့် Website Link'
                                : 'Website Link Shared by Bot'}
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="url"
                                value={websiteUrl}
                                onChange={(e) => setWebsiteUrl(e.target.value)}
                                placeholder="https://..."
                                className="w-full px-3 py-2 rounded-lg glass-input text-xs font-mono-tabular outline-none"
                              />
                              {websiteUrl && (
                                <a
                                  href={websiteUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="p-2 rounded-lg glass-surface-sub text-[var(--app-text-muted)] hover:text-[var(--app-accent-text)]"
                                  title="Open website link"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          </div>

                          {chatId && (
                            <div className="text-[11px] text-[var(--app-text-muted)] font-mono-tabular">
                              Admin Alert Chat ID: {maskTail(chatId, 4)}
                            </div>
                          )}
                        </div>
                      )}

                      {type === 'telegram' && !isConnectedSummaryView && (
                        <div className="space-y-3 p-3.5 rounded-xl glass-surface-sub">
                          <div>
                            <label className="block text-xs font-semibold mb-1">Telegram Bot Token</label>
                            <input
                              type="password"
                              required
                              value={botToken}
                              onChange={(e) => setBotToken(e.target.value)}
                              placeholder="123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ"
                              className="w-full px-3 py-2 rounded-lg glass-input text-sm font-mono-tabular outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1">
                              Admin Notification Chat / Channel ID (Optional)
                            </label>
                            <input
                              type="text"
                              value={chatId}
                              onChange={(e) => setChatId(e.target.value)}
                              placeholder="-1001234567890 or your user ID"
                              className="w-full px-3 py-2 rounded-lg glass-input text-sm font-mono-tabular outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1">
                              {language === 'my'
                                ? 'Customer များကို ပို့ပေးမည့် Website Link'
                                : 'Website Order Link'}
                            </label>
                            <input
                              type="url"
                              value={websiteUrl}
                              onChange={(e) => setWebsiteUrl(e.target.value)}
                              placeholder="https://..."
                              className="w-full px-3 py-2 rounded-lg glass-input text-xs font-mono-tabular outline-none"
                            />
                          </div>
                        </div>
                      )}

                      {type === 'google_sheet' && isConnectedSummaryView && (
                        <div className="space-y-3.5 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                              <span className="text-xs font-bold text-emerald-500">
                                {language === 'my'
                                  ? 'Google Sheets နေ့စဉ်စာရင်း ချိတ်ဆက်ပြီးပါပြီ'
                                  : 'Google Sheets Ledger Connected'}
                              </span>
                            </div>
                            <span className="px-2 py-0.5 rounded-md glass-surface-sub text-emerald-500 text-[11px] font-mono-tabular">
                              Tab: {buildDateTabTitle(new Date().toISOString().slice(0, 10), 'date')}
                            </span>
                          </div>

                          <div className="text-xs text-[var(--app-text)] space-y-1.5 leading-relaxed">
                            <p className="flex items-start gap-2">
                              <Sparkles className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                              <span>
                                {language === 'my'
                                  ? 'Spreadsheet အသစ်မဖွင့်ဘဲ ဤ Sheet ဖိုင်ထဲတွင် နေ့စွဲအလိုက် Sheet Tab အသစ်ဖွင့်ပြီး ငွေစာရင်းအချုပ်၊ ဟင်းပွဲရောင်းအား နှင့် Order Table များကို ရှင်းလင်းစွာ ဆွဲပေးပါမည်။'
                                  : 'Automatically creates a new dated sheet tab inside this same spreadsheet with clean KPI Summary, Dish Breakdown, Payment Summary, and Order Ledger tables.'}
                              </span>
                            </p>
                            <p className="flex items-start gap-2">
                              <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                              <span>
                                {language === 'my'
                                  ? 'Test Connection ထပ်ခါထပ်ခါ နှိပ်စရာမလိုဘဲ တစ်ခါချိတ်ရုံဖြင့် အဆင်သင့် အသုံးပြုနိုင်ပါပြီ။'
                                  : 'Ready immediately — no repeated connection testing needed.'}
                              </span>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-mono-tabular text-[var(--app-text-muted)]">
                            <div className="flex items-center gap-2">
                              <span>
                                {extractSpreadsheetId(spreadsheetId)
                                  ? `Sheet ID: ${maskTail(extractSpreadsheetId(spreadsheetId), 6)}`
                                  : webhookUrl.trim()
                                    ? 'Apps Script Auto-Sync Enabled'
                                    : 'Google Workspace Connected'}
                              </span>
                              {extractSpreadsheetId(spreadsheetId) && (
                                <a
                                  href={`https://docs.google.com/spreadsheets/d/${extractSpreadsheetId(spreadsheetId)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[var(--app-accent-text)] hover:underline font-sans font-semibold"
                                >
                                  <span>{language === 'my' ? 'Sheet ဖွင့်မည်' : 'Open Sheet'}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                            {googleUserEmail && (
                              <span className="text-emerald-500">
                                {googleUserEmail}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {type === 'google_sheet' && !isConnectedSummaryView && (
                        <div className="space-y-3 p-3.5 rounded-xl glass-surface-sub">
                          {/* Official Sign in with Google button for Google Workspace Sheets API */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--app-glass-border)]">
                            {googleUserEmail ? (
                              <div className="flex items-center gap-2 text-xs text-emerald-500 font-medium">
                                <Check className="w-4 h-4" />
                                <span>Google: {googleUserEmail}</span>
                                <button
                                  type="button"
                                  onClick={() => signOutGoogleSheets().then(() => setGoogleUserEmail(null))}
                                  className="underline text-[var(--app-text-muted)] ml-1 cursor-pointer"
                                >
                                  Disconnect
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={handleGoogleSignIn}
                                disabled={sheetsLoading}
                                className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-md bg-white text-[#070C29] border border-[var(--app-glass-border)] text-xs font-medium shadow-xs hover:bg-[#EFE7DA] cursor-pointer"
                              >
                                <svg className="w-4 h-4" viewBox="0 0 48 48">
                                  <path
                                    fill="#EA4335"
                                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                                  />
                                  <path
                                    fill="#4285F4"
                                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                                  />
                                  <path
                                    fill="#FBBC05"
                                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                                  />
                                  <path
                                    fill="#34A853"
                                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                                  />
                                </svg>
                                <span>Sign in with Google</span>
                              </button>
                            )}

                            <div className="flex items-center gap-2">
                              <RippleButton
                                variant="secondary"
                                onClick={handleCreateSpreadsheet}
                                disabled={sheetsLoading}
                                className="px-2.5 py-1.5 text-xs"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>{language === 'my' ? 'Sheet အသစ်ဖွင့်' : 'New Sheet'}</span>
                              </RippleButton>
                              {extractSpreadsheetId(spreadsheetId) && (
                                <RippleButton
                                  variant="success"
                                  onClick={handleQuickSheetSyncClick}
                                  disabled={sheetsLoading}
                                  className="px-2.5 py-1.5 text-xs"
                                >
                                  <FileSpreadsheet className="w-3.5 h-3.5" />
                                  <span>{language === 'my' ? 'စာရင်းပို့မည်' : `Sync (${orders.length})`}</span>
                                </RippleButton>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div className="sm:col-span-2">
                              <label className="block text-xs font-semibold mb-1">
                                {language === 'my'
                                  ? 'Google Sheet Link (သို့) Spreadsheet ID'
                                  : 'Google Sheet Link or Spreadsheet ID'}
                              </label>
                              <input
                                type="text"
                                value={spreadsheetId}
                                onChange={(e) => setSpreadsheetId(extractSpreadsheetId(e.target.value))}
                                placeholder="https://docs.google.com/spreadsheets/d/... or ID"
                                className="w-full px-3 py-2 rounded-lg glass-input text-xs font-mono-tabular outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold mb-1">Orders Tab</label>
                              <input
                                type="text"
                                value={sheetTab}
                                onChange={(e) => setSheetTab(e.target.value)}
                                placeholder="Orders"
                                className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold mb-1">
                              Apps Script Auto-Sync Webhook URL (Optional)
                            </label>
                            <input
                              type="url"
                              value={webhookUrl}
                              onChange={(e) => setWebhookUrl(e.target.value)}
                              placeholder="https://script.google.com/macros/s/.../exec"
                              className="w-full px-3 py-2 rounded-lg glass-input text-xs font-mono-tabular outline-none"
                            />
                          </div>

                          <p className="text-[11px] text-[var(--app-text-muted)]">
                            {language === 'my'
                              ? 'Sheet Link / ID ထည့်ပြီး "Save Connection" နှိပ်ရုံဖြင့် ချိတ်ဆက်မှု ပြီးစီးပါမည် (Test Connection ထပ်နှိပ်ရန် မလိုပါ)။'
                              : 'Paste your Sheet link or create a new one, then click Save Connection — no repeated Test Connection needed.'}
                          </p>
                        </div>
                      )}

                      {type === 'ai_agent' && isConnectedSummaryView && (
                        <div className="space-y-3.5 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                              <span className="text-xs font-bold text-emerald-500">
                                {language === 'my'
                                  ? 'AI Operations Agent အလုပ်လုပ်နေပါသည်'
                                  : 'AI Operations Agent Active'}
                              </span>
                            </div>
                            <span className="px-2 py-0.5 rounded-md glass-surface-sub text-[var(--app-accent-text)] text-[11px] font-mono-tabular">
                              Gemini 4 Hydrogen
                            </span>
                          </div>

                          <div className="text-xs text-[var(--app-text)] space-y-1.5 leading-relaxed">
                            <p className="flex items-start gap-2">
                              <Sparkles className="w-3.5 h-3.5 text-[var(--app-accent-text)] shrink-0 mt-0.5" />
                              <span>
                                {language === 'my'
                                  ? 'ဆိုင်၏ Menu၊ Order စာရင်းနှင့် ဝင်ငွေအချက်အလက်များကို ချိတ်ဆက်ပြီး အချိန်နှင့်တပြေးညီ တွက်ချက်ကူညီပေးနေပါသည်။'
                                  : 'Connected to live menu, order queue, and revenue analytics for real-time operational support.'}
                              </span>
                            </p>
                            <p className="flex items-start gap-2">
                              <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                              <span>
                                {language === 'my'
                                  ? `တာဝန်: ${agentRole.trim() || 'စာရင်းကိုင်နှင့် နေ့စဉ်အရောင်းသုံးသပ်ချက်'}`
                                  : `Specialization: ${agentRole.trim() || 'Accounting, Daily Closing & Margin Analysis'}`}
                              </span>
                            </p>
                          </div>
                        </div>
                      )}

                      {type === 'ai_agent' && !isConnectedSummaryView && (
                        <div className="space-y-3 p-3.5 rounded-xl glass-surface-sub">
                          <div>
                            <label className="block text-xs font-semibold mb-1">Agent Specialization</label>
                            <input
                              type="text"
                              value={agentRole}
                              onChange={(e) => setAgentRole(e.target.value)}
                              placeholder="Accounting, Daily Closing & Margin Analysis"
                              className="w-full px-3 py-2 rounded-lg glass-input text-sm outline-none"
                            />
                          </div>
                          <div className="text-xs text-[var(--app-text-muted)] flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-[var(--app-accent-text)]" />
                            <span>Powered by server-side Gemini 4 Hydrogen with live database access.</span>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--app-glass-border)]">
                        <div className="flex items-center gap-2">
                          {!isCreating && editingNode && (
                            isConnectedSummaryView ? (
                              <>
                                <RippleButton
                                  variant="secondary"
                                  onClick={() => setEditingConnection(true)}
                                  className="px-3 py-2 text-xs"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                  <span>
                                    {type === 'telegram'
                                      ? language === 'my'
                                        ? 'Token ပြင်မည်'
                                        : 'Edit Token'
                                      : language === 'my'
                                        ? 'ပြင်ဆင်မည်'
                                        : 'Edit Settings'}
                                  </span>
                                </RippleButton>
                                <RippleButton
                                  variant="danger"
                                  onClick={handleDisconnectNode}
                                  disabled={saving}
                                  className="px-3 py-2 text-xs"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>{language === 'my' ? 'ဖြုတ်မည်' : 'Disconnect'}</span>
                                </RippleButton>
                              </>
                            ) : (
                              <>
                                {editingNode.connected && (
                                  <RippleButton
                                    variant="ghost"
                                    onClick={() => setEditingConnection(false)}
                                    className="px-3 py-2 text-xs"
                                  >
                                    {language === 'my' ? 'နောက်သို့' : 'Back'}
                                  </RippleButton>
                                )}
                                {type !== 'telegram' && type !== 'google_sheet' && (
                                  <RippleButton
                                    variant="secondary"
                                    onClick={handleTest}
                                    disabled={testing}
                                    className="px-3 py-2 text-xs"
                                  >
                                    <span>{testing ? 'Testing...' : 'Test Connection'}</span>
                                  </RippleButton>
                                )}
                                {integrations.length > 1 && type !== 'telegram' && type !== 'google_sheet' && (
                                  <RippleButton
                                    variant="danger"
                                    onClick={handleDeleteNode}
                                    className="px-3 py-2 text-xs"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Remove</span>
                                  </RippleButton>
                                )}
                              </>
                            )
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <RippleButton
                            variant="ghost"
                            onClick={() => setModalOpen(false)}
                            className="px-3.5 py-2 text-xs"
                          >
                            {language === 'my' ? 'ပိတ်မည်' : 'Close'}
                          </RippleButton>
                          {isConnectedSummaryView ? (
                            type === 'telegram' ? (
                              <RippleButton type="submit" disabled={saving} className="px-4 py-2 text-xs">
                                <span>
                                  {saving
                                    ? 'Saving...'
                                    : language === 'my'
                                      ? 'Link သိမ်းမည်'
                                      : 'Save Link'}
                                </span>
                              </RippleButton>
                            ) : type === 'google_sheet' && (extractSpreadsheetId(spreadsheetId) || webhookUrl.trim()) ? (
                              <RippleButton
                                variant="success"
                                onClick={handleQuickSheetSyncClick}
                                disabled={sheetsLoading}
                                className="px-4 py-2 text-xs"
                              >
                                <FileSpreadsheet className="w-3.5 h-3.5" />
                                <span>
                                  {sheetsLoading
                                    ? language === 'my'
                                      ? 'ပို့နေပါသည်...'
                                      : 'Exporting...'
                                    : language === 'my'
                                      ? 'စာရင်းထုတ်မည်'
                                      : `Export Ledger (${orders.length})`}
                                </span>
                              </RippleButton>
                            ) : null
                          ) : (
                            <RippleButton type="submit" disabled={saving} className="px-4 py-2 text-xs">
                              <span>
                                {saving
                                  ? 'Saving...'
                                  : type === 'telegram'
                                    ? language === 'my'
                                      ? 'ချိတ်ဆက်ဖွင့်မည်'
                                      : 'Connect & Activate Bot'
                                    : type === 'google_sheet'
                                      ? language === 'my'
                                        ? 'Sheet ချိတ်ဆက်သိမ်းမည်'
                                        : 'Save Google Sheet'
                                      : 'Save Connection'}
                              </span>
                            </RippleButton>
                          )}
                        </div>
                      </div>
                    </>
                  );
                })()}
              </form>
            )}
          </div>
        </div>
      )}

      {/* Explicit Confirmation Dialog before overwriting Google Spreadsheet cells */}
      {confirmOverwriteOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl glass-panel p-6 shadow-2xl">
            <h4 className="font-display font-bold text-lg">
              {language === 'my' ? 'Google Sheet စာရင်းထုတ်ရန် အတည်ပြုပါ' : 'Confirm Google Sheet Export'}
            </h4>
            <p className="text-sm text-[var(--app-text-muted)] mt-2">
              {language === 'my' ? (
                <>
                  လက်ရှိ Order <strong>{orders.length} ခု</strong> နှင့် နေ့စဉ်စာရင်းချုပ် Table များကို ဤ Google Sheet ဖိုင်ထဲရှိ{' '}
                  <span className="font-mono-tabular text-emerald-400 font-semibold">
                    {buildDateTabTitle(new Date().toISOString().slice(0, 10), 'all')}
                  </span>{' '}
                  Tab နှင့် <span className="font-mono-tabular">Daily History</span> ထဲသို့ ရှင်းလင်းစွာ မှတ်သားပေးပါမည်။
                </>
              ) : (
                <>
                  This will write clean, wide-column accounting tables for <strong>{orders.length} order(s)</strong> into a dated tab{' '}
                  <span className="font-mono-tabular text-emerald-400 font-semibold">
                    {buildDateTabTitle(new Date().toISOString().slice(0, 10), 'all')}
                  </span>{' '}
                  and update <span className="font-mono-tabular">Daily History</span> inside the same spreadsheet.
                </>
              )}
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <RippleButton
                variant="ghost"
                onClick={() => setConfirmOverwriteOpen(false)}
                className="px-4 py-2 text-xs"
              >
                {language === 'my' ? 'မလုပ်တော့ပါ' : 'Cancel'}
              </RippleButton>
              <RippleButton
                variant="success"
                onClick={executeConfirmSyncToSheet}
                className="px-4 py-2 text-xs"
              >
                {language === 'my' ? 'အတည်ပြုပြီး ထုတ်မည်' : 'Confirm Export'}
              </RippleButton>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
