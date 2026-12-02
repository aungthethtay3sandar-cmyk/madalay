import React, { useState } from 'react';
import { Crown, KeyRound, MapPin, Shield, User as UserIcon, X } from 'lucide-react';
import type { Language, PublicUser } from '../types';
import { apiFetch } from '../utils/api';
import { RippleButton } from './RippleButton';

interface AccountModalProps {
  user: PublicUser;
  language: Language;
  onClose: () => void;
  onUpdated: (user: PublicUser) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  user,
  language,
  onClose,
  onUpdated,
  onNotify,
}) => {
  const [name, setName] = useState(user.name);
  const [location, setLocation] = useState(user.location);
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await apiFetch<PublicUser>(`/api/users/${user.id}`, {
        method: 'PUT',
        body: JSON.stringify({ name, location }),
      });
      if (newPassword.trim()) {
        await apiFetch(`/api/users/${user.id}/password`, {
          method: 'POST',
          body: JSON.stringify({ newPassword: newPassword.trim() }),
        });
      }
      onUpdated(updated);
      onNotify(
        language === 'my' ? 'အကောင့်အချက်အလက် ပြင်ဆင်ပြီးပါပြီ' : 'Account updated!',
        'success'
      );
      onClose();
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl glass-panel p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-[var(--app-glass-border)]">
          <div className="flex items-center gap-2.5">
            {user.role === 'admin' ? (
              <Shield className="w-5 h-5 text-[var(--app-accent)]" />
            ) : user.accountTier === 'vip_coupon' ? (
              <Crown className="w-5 h-5 text-[var(--app-magenta)]" />
            ) : (
              <UserIcon className="w-5 h-5 text-[var(--app-text-muted)]" />
            )}
            <div>
              <h3 className="font-display font-bold text-lg">
                {language === 'my' ? 'အကောင့်အချက်အလက်' : 'Account Profile'}
              </h3>
              <p className="text-xs text-[var(--app-text-muted)] font-mono-tabular">
                {user.id} · {user.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="glass-btn glass-btn-ghost p-1.5 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">
              {language === 'my' ? 'အမည်' : 'Display Name'}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="glass-input w-full px-3 py-2 rounded-lg text-sm outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[var(--app-accent)]" />
                {language === 'my' ? 'ပို့ဆောင်ရမည့် နေရာ' : 'Location'}
              </span>
            </label>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="glass-input w-full px-3 py-2 rounded-lg text-sm outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              <span className="inline-flex items-center gap-1">
                <KeyRound className="w-3.5 h-3.5 text-[var(--app-accent)]" />
                {language === 'my'
                  ? 'စကားဝှက်အသစ် (ပြောင်းလိုမှသာ ထည့်ပါ)'
                  : 'New Password (Optional)'}
              </span>
            </label>
            <input
              type="password"
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={
                language === 'my' ? 'အနည်းဆုံး ၆ လုံး' : 'Leave blank to keep current password'
              }
              className="glass-input w-full px-3 py-2 rounded-lg text-sm outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--app-glass-border)]">
            <RippleButton variant="ghost" onClick={onClose} className="px-4 py-2 text-xs">
              {language === 'my' ? 'မလုပ်တော့ပါ' : 'Cancel'}
            </RippleButton>
            <RippleButton type="submit" disabled={saving} className="px-4 py-2 text-xs">
              {saving ? '...' : language === 'my' ? 'သိမ်းဆည်းမည်' : 'Save Changes'}
            </RippleButton>
          </div>
        </form>
      </div>
    </div>
  );
};
