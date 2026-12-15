"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MapPin, Plus, Save, Trash2 } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { apiFetch } from "@/lib/api";

export default function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [homeCity, setHomeCity] = useState("");
  const [preferredTransport, setPreferredTransport] = useState("driving");
  const [distanceUnit, setDistanceUnit] = useState("km");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [savedPlaces, setSavedPlaces] = useState<any[]>([]);
  const [placeName, setPlaceName] = useState("");
  const [placeCat, setPlaceCat] = useState("college");
  const [placeQuery, setPlaceQuery] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (user) {
      setFullName(user.full_name);
      setPhone(user.profile?.phone || "");
      setHomeCity(user.profile?.home_city || "");
      setPreferredTransport(user.profile?.preferred_transport || "driving");
      setDistanceUnit(user.profile?.distance_unit || "km");
    }
  }, [user]);

  const loadPlaces = useCallback(async () => {
    const res = await apiFetch("/api/places/saved");
    setSavedPlaces(res);
  }, []);

  useEffect(() => {
    loadPlaces();
  }, [loadPlaces]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg("");
    setErrorMsg("");
    try {
      await apiFetch("/api/auth/profile", {
        method: "PUT",
        body: JSON.stringify({
          full_name: fullName,
          phone,
          home_city: homeCity,
          preferred_transport: preferredTransport,
          distance_unit: distanceUnit,
        }),
      });
      await refreshUser();
      setStatusMsg("Profile settings updated.");
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to update profile.");
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg("");
    setErrorMsg("");
    try {
      await apiFetch("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setStatusMsg("Password updated successfully.");
    } catch (err: any) {
      setErrorMsg(err?.message || "Password change failed.");
    }
  };

  const addSavedPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    try {
      const geo = await apiFetch(`/api/places/geocode?q=${encodeURIComponent(placeQuery)}&limit=1`);
      if (!geo.results?.length) {
        setErrorMsg(`Could not geocode "${placeQuery}". Try a more specific address.`);
        return;
      }
      const hit = geo.results[0];
      await apiFetch("/api/places/saved", {
        method: "POST",
        body: JSON.stringify({
          name: placeName || hit.name,
          category: placeCat,
          address: hit.display_name,
          latitude: hit.latitude,
          longitude: hit.longitude,
        }),
      });
      setPlaceName("");
      setPlaceQuery("");
      await loadPlaces();
      setStatusMsg("Saved place added.");
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to save place.");
    }
  };

  const deletePlace = async (id: string) => {
    await apiFetch(`/api/places/saved/${id}`, { method: "DELETE" });
    await loadPlaces();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings & Saved Places</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Manage your profile, security credentials, and frequent places (Home, College, Work)
        </p>
      </div>

      {statusMsg && <div className="rounded-xl bg-emerald-500/10 p-3 text-xs text-emerald-500">{statusMsg}</div>}
      {errorMsg && <div className="rounded-xl bg-rose-500/10 p-3 text-xs text-rose-500">{errorMsg}</div>}

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={saveProfile}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-xs dark:border-slate-800 dark:bg-navy-900"
        >
          <h2 className="text-sm font-bold">User Profile</h2>
          <div>
            <label className="mb-1 block font-semibold">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold">Home City</label>
              <input
                type="text"
                value={homeCity}
                onChange={(e) => setHomeCity(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold">Default Transport</label>
              <select
                value={preferredTransport}
                onChange={(e) => setPreferredTransport(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-navy-950"
              >
                <option value="driving">Driving</option>
                <option value="walking">Walking</option>
                <option value="cycling">Cycling</option>
                <option value="transit">Transit</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Distance Unit</label>
              <select
                value={distanceUnit}
                onChange={(e) => setDistanceUnit(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-navy-950"
              >
                <option value="km">Kilometers (km)</option>
                <option value="mi">Miles (mi)</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-azure-500 py-2.5 font-semibold text-white hover:bg-blue-600"
          >
            <Save className="h-4 w-4" /> Save Profile
          </button>
        </form>

        <form
          onSubmit={changePassword}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-xs dark:border-slate-800 dark:bg-navy-900"
        >
          <h2 className="text-sm font-bold">Change Password</h2>
          <div>
            <label className="mb-1 block font-semibold">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">New Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl border border-slate-300 py-2.5 font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-navy-800"
          >
            Update Password
          </button>
        </form>
      </div>

      {/* Saved Places */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs dark:border-slate-800 dark:bg-navy-900">
        <h2 className="mb-4 text-sm font-bold">Saved Places (Home, College, Work, Favorites)</h2>
        <form onSubmit={addSavedPlace} className="mb-4 grid gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            value={placeName}
            onChange={(e) => setPlaceName(e.target.value)}
            placeholder="Label (e.g. My College)"
            className="rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
          />
          <select
            value={placeCat}
            onChange={(e) => setPlaceCat(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-navy-950"
          >
            <option value="home">Home</option>
            <option value="college">College</option>
            <option value="work">Work</option>
            <option value="favorite">Favorite</option>
          </select>
          <input
            type="text"
            required
            value={placeQuery}
            onChange={(e) => setPlaceQuery(e.target.value)}
            placeholder="Search address or landmark..."
            className="rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-azure-500 px-4 py-2 font-semibold text-white hover:bg-blue-600"
          >
            <Plus className="h-3.5 w-3.5" /> Add Place
          </button>
        </form>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {savedPlaces.map((sp) => (
            <div key={sp.id} className="flex items-start justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-1.5 font-bold">
                  <MapPin className="h-3.5 w-3.5 text-azure-500" /> {sp.name}
                </div>
                <div className="mt-0.5 text-[11px] capitalize text-slate-500">
                  {sp.category} · {sp.latitude.toFixed(4)}, {sp.longitude.toFixed(4)}
                </div>
              </div>
              <button
                onClick={() => deletePlace(sp.id)}
                className="rounded-lg p-1 text-rose-500 hover:bg-rose-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
