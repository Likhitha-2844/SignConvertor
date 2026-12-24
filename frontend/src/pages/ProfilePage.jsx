import React, { useState } from "react";
import { KeyRound, Save, User } from "lucide-react";
import { AppLayout } from "../components/Layout";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const { notify } = useToast();

  const [profile, setProfile] = useState({
    full_name: user?.full_name || "",
    email: user?.email || "",
    phone: user?.phone || "",
    preferred_language: user?.preferred_language || "en",
    bio: user?.bio || "",
  });
  const [pwd, setPwd] = useState({ current_password: "", new_password: "" });
  const [saving, setSaving] = useState(false);

  const saveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.patch("/auth/profile/", profile);
      updateUser(res.user);
      notify("Profile updated.", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const changePwd = async (e) => {
    e.preventDefault();
    try {
      await api.post("/auth/change-password/", pwd);
      setPwd({ current_password: "", new_password: "" });
      notify("Password updated successfully.", "success");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  return (
    <AppLayout title="User Profile" subtitle="Manage your account details and preferred Indian language.">
      <div className="grid md:grid-cols-2 gap-6 max-w-4xl">
        <form onSubmit={saveProfile} className="card p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <User className="h-5 w-5 text-teal-700" /> Profile Information
          </h2>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
            <input type="text" disabled value={user?.username || ""} className="input-field bg-slate-100 text-slate-500" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input type="text" className="input-field" value={profile.full_name} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
            <input type="email" className="input-field" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Preferred Language</label>
            <select className="input-field" value={profile.preferred_language} onChange={(e) => setProfile({ ...profile, preferred_language: e.target.value })}>
              <option value="en">English</option>
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="kn">Kannada (ಕನ್ನಡ)</option>
              <option value="ta">Tamil (தமிழ்)</option>
              <option value="te">Telugu (తెలుగు)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Bio</label>
            <textarea rows={2} className="input-field" value={profile.bio} onChange={(e) => setProfile({ ...profile, bio: e.target.value })} />
          </div>
          <button type="submit" disabled={saving} className="btn-primary w-full">
            <Save className="h-4 w-4" /> Save Changes
          </button>
        </form>

        <form onSubmit={changePwd} className="card p-6 space-y-4 h-fit">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-teal-700" /> Change Password
          </h2>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Current Password</label>
            <input type="password" required className="input-field" value={pwd.current_password} onChange={(e) => setPwd({ ...pwd, current_password: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">New Password (min 6 chars)</label>
            <input type="password" required className="input-field" value={pwd.new_password} onChange={(e) => setPwd({ ...pwd, new_password: e.target.value })} />
          </div>
          <button type="submit" className="btn-secondary w-full">
            Update Password
          </button>
        </form>
      </div>
    </AppLayout>
  );
}
