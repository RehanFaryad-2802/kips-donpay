import React, { useState, useEffect, useCallback, useRef } from "react";
import { ArrowLeft, Bell, Globe, Link2, Plus, QrCode, Shield, Wallet } from "lucide-react";

const ACCOUNT_TYPES = ["JazzCash", "Easypaisa", "HBL", "Bank Transfer"];
const PROGRAMMES = ["IT", "BBA", "Literature", "CS", "Software Engineering", "Electrical Engineering", "MBA", "AI"];
const SEMESTERS = ["1", "2", "3", "4", "5", "6", "7", "8"];
const DEFAULT_SPAM_LIMIT_AFTER = 3;
const DEFAULT_SPAM_COOLDOWN_HOURS = 2;
const DEFAULT_HOME_HEADING = "What's happening on Kips Collage Skp";
const DEFAULT_HOME_PARAGRAPH = "Pick an event, scan the QR code, send what you can, then log it below.";
const DEFAULT_SITE_SETTINGS = {
  socialLinks: [],
  homeHeading: DEFAULT_HOME_HEADING,
  homeParagraph: DEFAULT_HOME_PARAGRAPH,
  defaultSpamLimitAfter: DEFAULT_SPAM_LIMIT_AFTER,
  defaultSpamCooldownHours: DEFAULT_SPAM_COOLDOWN_HOURS,
  defaultProgrammeOptions: PROGRAMMES,
  defaultGoal: 0,
  defaultPerPersonAmount: 0,
  defaultOriginalPerPersonAmount: 0,
  cashEnabled: false,
  cashRecipientNames: [],
  allowCustomCashRecipient: false,
};
const normalizeSiteSettings = (settings = {}) => ({
  ...DEFAULT_SITE_SETTINGS,
  ...settings,
  socialLinks: Array.isArray(settings.socialLinks) ? settings.socialLinks : DEFAULT_SITE_SETTINGS.socialLinks,
  defaultProgrammeOptions: Array.isArray(settings.defaultProgrammeOptions)
    ? settings.defaultProgrammeOptions
    : DEFAULT_SITE_SETTINGS.defaultProgrammeOptions,
  cashRecipientNames: Array.isArray(settings.cashRecipientNames)
    ? settings.cashRecipientNames
    : DEFAULT_SITE_SETTINGS.cashRecipientNames,
});

const STATUS_META = {
  unverified: { label: "Unverified", color: "#D9AF3E", soft: "rgba(217,175,62,0.18)" },
  verified: { label: "Verified", color: "#32B968", soft: "rgba(50,185,104,0.18)" },
  failed: { label: "Failed", color: "#E0645F", soft: "rgba(224,101,95,0.18)" },
  unclear: { label: "Unclear", color: "#63B3ED", soft: "rgba(99,179,237,0.18)" },
  wrong_amount: { label: "Wrong amount", color: "#B794F4", soft: "rgba(183,148,244,0.18)" },
  removed_spam: { label: "Removed by admin due to spam", color: "#E08A8A", soft: "rgba(224,138,138,0.18)" },
};

const THEMES = [
  { id: "general", label: "General Event", emoji: "📌", color: "#FF9142", soft: "rgba(255,145,66,0.16)", grad: "linear-gradient(135deg, #FF9142 0%, #E5484D 100%)" },
  { id: "independence", label: "Independence Day", emoji: "🇵🇰", color: "#1DBE6F", soft: "rgba(29,190,111,0.16)", grad: "linear-gradient(135deg, #1DBE6F 0%, #0E7C66 100%)" },
  { id: "milad", label: "Milad-un-Nabi", emoji: "🌙", color: "#E9B949", soft: "rgba(233,185,73,0.16)", grad: "linear-gradient(135deg, #2E8B57 0%, #E9B949 100%)" },
  { id: "convocation", label: "Convocation", emoji: "🎓", color: "#5B7CFA", soft: "rgba(91,124,250,0.16)", grad: "linear-gradient(135deg, #5B7CFA 0%, #17BEBB 100%)" },
  { id: "sports", label: "Sports Gala", emoji: "🏆", color: "#FF5A36", soft: "rgba(255,90,54,0.16)", grad: "linear-gradient(135deg, #FF5A36 0%, #FFC93C 100%)" },
  { id: "cultural", label: "Cultural Mela", emoji: "🎨", color: "#E84393", soft: "rgba(232,67,147,0.16)", grad: "linear-gradient(135deg, #A62E9C 0%, #E84393 100%)" },
  { id: "charity", label: "Charity Drive", emoji: "🤝", color: "#17BEBB", soft: "rgba(23,190,187,0.16)", grad: "linear-gradient(135deg, #17BEBB 0%, #2E8B92 100%)" },
  { id: "farewell", label: "Farewell", emoji: "🎊", color: "#9B5DE5", soft: "rgba(155,93,229,0.16)", grad: "linear-gradient(135deg, #9B5DE5 0%, #E84393 100%)" },
];

const getTheme = (id) => THEMES.find((t) => t.id === id) || THEMES[0];
const getCampaignBannerImage = (campaign) => {
  const images = campaign.images || [];
  return images.find((image) => image.id === campaign.bannerImageId) || images[0] || null;
};

// Best-effort guess from the event title, so the admin gets a sensible default they can still override.
const suggestTheme = (title) => {
  const t = (title || "").toLowerCase();
  const has = (...words) => words.some((w) => t.includes(w));
  if (has("independence", "14 august", "azadi", "pakistan day", "flag hoisting")) return "independence";
  if (has("milad", "mawlid", "rabi ul awal", "rabi-ul-awal", "eid milad", "naat")) return "milad";
  if (has("convocation", "graduation", "degree", "farewell dinner")) return "convocation";
  if (has("sports", "gala", "tournament", "match", "olympiad", "athletics")) return "sports";
  if (has("mela", "cultural", "festival", "fest", "carnival")) return "cultural";
  if (has("charity", "welfare", "relief", "flood", "donation drive", "fundraiser")) return "charity";
  if (has("farewell", "alumni", "reunion", "send-off", "send off")) return "farewell";
  return "general";
};

const genId = () => Math.random().toString(36).slice(2, 10);

const qrUrl = (data) =>
  `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=8&data=${encodeURIComponent(data)}`;

// Copies text to the clipboard; returns true/false so callers can show feedback.
const copyToClipboard = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    return false;
  }
};

const currency = (n) =>
  "Rs " + Number(n || 0).toLocaleString("en-PK");

const base64UrlToUint8Array = (value) => {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const decoded = window.atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(decoded, (character) => character.charCodeAt(0));
};

// datetime-local values ("2026-08-14T08:00") are stored as-is and read back as local time.
const fmtDate = (val) => {
  if (!val) return "";
  const d = new Date(val);
  if (isNaN(d)) return "";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
};
const fmtTime = (val) => {
  if (!val) return "";
  const d = new Date(val);
  if (isNaN(d)) return "";
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
};
const formatSchedule = (eventDate) => {
  if (!eventDate) return "";
  return `${fmtDate(eventDate)} · ${fmtTime(eventDate)}`;
};

const getSocialInfo = (url) => {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch (error) {
    return { label: "Website", platform: "website" };
  }
  const isDomain = (domain) => host === domain || host.endsWith(`.${domain}`);
  if (isDomain("youtube.com") || isDomain("youtu.be")) return { label: "YouTube", platform: "youtube" };
  if (isDomain("facebook.com") || isDomain("fb.com")) return { label: "Facebook", platform: "facebook" };
  if (isDomain("instagram.com")) return { label: "Instagram", platform: "instagram" };
  if (isDomain("linkedin.com")) return { label: "LinkedIn", platform: "linkedin" };
  if (isDomain("x.com") || isDomain("twitter.com")) return { label: "X", platform: "x" };
  if (isDomain("tiktok.com")) return { label: "TikTok", platform: "tiktok" };
  if (isDomain("whatsapp.com") || isDomain("wa.me")) return { label: "WhatsApp", platform: "whatsapp" };
  if (host.includes("maps.google.") || isDomain("goo.gl")) return { label: "Google Maps", platform: "maps" };
  if (host === "google.com" || host.endsWith(".google.com") || /^google\./.test(host)) return { label: "Google", platform: "google" };
  return { label: host, platform: "website" };
};

const BRAND_ACCENT = { color: "#E9B949", soft: "rgba(233,185,73,0.16)" };

const MAX_EVENT_IMAGES = 8;
const DONOR_PROFILE_KEY = "campus-fund-donor-profile";
const DONATION_COOLDOWN_KEY = "campus-fund-donation-cooldown";
const DONOR_DEVICE_KEY = "campus-fund-donor-device";
let temporaryDonorDeviceId = "";

const loadDonorProfile = () => {
  try {
    return JSON.parse(localStorage.getItem(DONOR_PROFILE_KEY) || "{}");
  } catch (error) {
    return {};
  }
};

const paidDonationKey = (campaignId, profile) => {
  const identity = [profile.name, profile.programme]
    .map((value) => (value || "").trim().toLowerCase())
    .join("|");
  return `campus-fund-paid:${campaignId}:${encodeURIComponent(identity)}`;
};

const hasPaidDonation = (campaignId, profile) => {
  try {
    return localStorage.getItem(paidDonationKey(campaignId, profile)) === "yes";
  } catch (error) {
    return false;
  }
};

const markPaidDonation = (campaignId, profile) => {
  try {
    localStorage.setItem(paidDonationKey(campaignId, profile), "yes");
  } catch (error) {
    // The success state still works when browser storage is unavailable.
  }
};

const getDonorDeviceId = () => {
  try {
    let deviceId = localStorage.getItem(DONOR_DEVICE_KEY);
    if (!deviceId) {
      deviceId = window.crypto && window.crypto.randomUUID
        ? window.crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(DONOR_DEVICE_KEY, deviceId);
    }
    return deviceId;
  } catch (error) {
    if (!temporaryDonorDeviceId) {
      temporaryDonorDeviceId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    }
    return temporaryDonorDeviceId;
  }
};

const loadDonationCooldown = (campaignId, deviceId) => {
  try {
    const stored = JSON.parse(localStorage.getItem(DONATION_COOLDOWN_KEY) || "{}");
    const until = Number(stored[`${campaignId}:${deviceId}`] || 0);
    return until > Date.now() ? until : null;
  } catch (error) {
    return null;
  }
};

const saveDonationCooldown = (campaignId, deviceId, until) => {
  try {
    const stored = JSON.parse(localStorage.getItem(DONATION_COOLDOWN_KEY) || "{}");
    const key = `${campaignId}:${deviceId}`;
    if (until > Date.now()) stored[key] = until;
    else delete stored[key];
    localStorage.setItem(DONATION_COOLDOWN_KEY, JSON.stringify(stored));
  } catch (error) {
    // The server still enforces the cooldown when browser storage is unavailable.
  }
};

const formatRemainingTime = (until, now = Date.now()) => {
  const totalSeconds = Math.max(0, Math.ceil((until - now) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0
    ? `${hours}h ${minutes}m ${seconds}s`
    : `${minutes}m ${seconds}s`;
};

// A donor's own history of what they've sent, kept on their device only —
// nothing to do with the shared donations list the admin sees.
const MY_HISTORY_KEY = "campus-fund-my-history";
const loadMyHistory = () => {
  try {
    return JSON.parse(localStorage.getItem(MY_HISTORY_KEY) || "[]");
  } catch (error) {
    return [];
  }
};
const addToMyHistory = (entry) => {
  try {
    const history = loadMyHistory();
    history.unshift(entry);
    localStorage.setItem(MY_HISTORY_KEY, JSON.stringify(history));
  } catch (error) {
    // History is a convenience feature — safe to skip if storage is unavailable.
  }
};

const introSeenKey = (campaignId) => `campus-fund-intro-seen:${campaignId}`;
const hasSeenIntro = (campaignId) => {
  try {
    return localStorage.getItem(introSeenKey(campaignId)) === "yes";
  } catch (error) {
    return false;
  }
};

const markIntroSeen = (campaignId) => {
  try {
    localStorage.setItem(introSeenKey(campaignId), "yes");
  } catch (error) {
    // Continue without persistence when browser storage is unavailable.
  }
};

// Resize + compress a picked image file down to a small JPEG data URL so it's cheap to store.
const fileToCompressedDataUrl = (file, maxDim = 900, quality = 0.72) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => reject(new Error("Could not read that image"));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error("Could not read that file"));
    reader.readAsDataURL(file);
  });

// Same-origin API — works in dev (via the Vite proxy) and in production
// (the Express server serves both the API and the built client).
const API = "/api";
const isAdminPortal = () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("admin") === "1";

export default function CampusFund() {
  const [role, setRole] = useState("donor"); // donor | admin
  const [adminKey, setAdminKey] = useState("");
  const adminPortal = isAdminPortal();
  const [adminLoginOpen, setAdminLoginOpen] = useState(adminPortal);
  const [adminLoginError, setAdminLoginError] = useState("");
  const [campaigns, setCampaigns] = useState(null);
  const [donations, setDonations] = useState(null);
  const knownDonationIds = useRef(new Set());
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [pushPublicKey, setPushPublicKey] = useState("");
  const [pushConfigured, setPushConfigured] = useState(false);
  const [pushStatus, setPushStatus] = useState("idle");
  const [pushError, setPushError] = useState("");
  const [siteSettings, setSiteSettings] = useState(DEFAULT_SITE_SETTINGS);
  const [siteSettingsLoadError, setSiteSettingsLoadError] = useState(false);
  const [selected, setSelected] = useState(null); // campaign id
  const [showHistory, setShowHistory] = useState(false);
  const [showNewCampaign, setShowNewCampaign] = useState(false);
  const [showAdminSettings, setShowAdminSettings] = useState(false);
  const [donationCampaignId, setDonationCampaignId] = useState(null);
  const [toast, setToast] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const flash = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const load = useCallback(async () => {
    try {
      const [cRes, dRes] = await Promise.all([fetch(`${API}/campaigns`), fetch(`${API}/donations`)]);
      if (!cRes.ok || !dRes.ok) throw new Error("Server error");
      setCampaigns(await cRes.json());
      setDonations(await dRes.json());
      setLoadError(false);
      try {
        const settingsRes = await fetch(`${API}/site-settings`);
        if (!settingsRes.ok) throw new Error("Settings request failed");
        const settings = await settingsRes.json();
        setSiteSettings(normalizeSiteSettings(settings));
        setSiteSettingsLoadError(false);
      } catch (error) {
        setSiteSettingsLoadError(true);
      }
    } catch (e) {
      setCampaigns([]);
      setDonations([]);
      setLoadError(true);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (role !== "admin") return undefined;
    let active = true;

    const checkForDonations = async () => {
      try {
        const response = await fetch(`${API}/donations?summary=1`, { cache: "no-store" });
        if (!response.ok) throw new Error("Could not check for new donations");
        const latestDonations = await response.json();
        if (!Array.isArray(latestDonations)) throw new Error("Invalid donations response");
        if (!active) return;

        const newDonations = latestDonations.filter(
          (donation) => donation.id && !knownDonationIds.current.has(donation.id)
        );
        if (newDonations.length > 0) {
          const donationsResponse = await fetch(`${API}/donations`, { cache: "no-store" });
          if (!donationsResponse.ok) throw new Error("Could not load new donations");
          const fullDonations = await donationsResponse.json();
          if (!Array.isArray(fullDonations)) throw new Error("Invalid donations response");
          if (!active) return;
          setDonations(fullDonations);
        }
        latestDonations.forEach((donation) => {
          if (donation.id) knownDonationIds.current.add(donation.id);
        });

        if (newDonations.length > 0) {
          setNotifications((current) => [...newDonations.map((donation) => ({
            id: donation.id,
            campaignId: donation.campaignId,
            donorName: donation.donorName || "Someone",
            semester: donation.semester,
            amount: donation.amount,
            hasProof: donation.hasProof,
          })), ...current].slice(0, 30));
          setUnreadNotifications((count) => count + newDonations.length);
        }

        setNotificationError("");
      } catch (error) {
        if (active) setNotificationError("Could not check for new payment submissions. Retrying shortly.");
      }
    };

    checkForDonations();
    const timer = setInterval(checkForDonations, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [role]);

  useEffect(() => {
    if (role !== "admin") return undefined;
    let active = true;

    if (
      !window.isSecureContext ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      setPushStatus("unsupported");
      setPushError("Phone push requires HTTPS and a supported browser. On iPhone, add DonPay to your Home Screen first.");
      return undefined;
    }

    setPushStatus("checking");
    setPushError("");
    Promise.all([
      fetch(`${API}/push`, { cache: "no-store" }).then(async (response) => {
        if (!response.ok) throw new Error("Could not load phone notification settings");
        return response.json();
      }),
      navigator.serviceWorker.getRegistration().then((registration) => (
        registration ? registration.pushManager.getSubscription() : null
      )),
    ])
      .then(([configuration, subscription]) => {
        if (!active) return;
        setPushPublicKey(configuration.publicKey || "");
        setPushConfigured(configuration.configured === true);
        setPushStatus(subscription ? "enabled" : "disabled");
        if (!configuration.configured) setPushError("Phone push keys are not configured on the server yet.");
      })
      .catch((error) => {
        if (!active) return;
        setPushStatus("disabled");
        setPushError(error.message || "Could not check phone notification support.");
      });

    return () => { active = false; };
  }, [role]);

  const addCampaign = async (campaign) => {
    try {
      const res = await fetch(`${API}/campaigns`, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify(campaign),
      });
      if (!res.ok) throw new Error("Failed");
      const created = await res.json();
      setCampaigns((prev) => [created, ...prev]);
      setShowNewCampaign(false);
      flash("Event created");
    } catch (e) {
      flash("Could not create the event — check your connection and try again");
    }
  };

  const addDonation = async (donation) => {
    try {
      const res = await fetch(`${API}/donations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(donation),
      });
      const body = await res.json();
      if (res.status === 429) {
        const error = new Error(body.error || "Contribution limit reached");
        error.rateLimited = true;
        error.retryAt = body.retryAt;
        throw error;
      }
      if (!res.ok) throw new Error(body.error || "Failed");
      const created = body;
      setDonations((prev) => [created, ...prev]);
      flash("Contribution logged");
      return created;
    } catch (e) {
      if (!e.rateLimited) flash("Could not log that — check your connection and try again");
      throw e;
    }
  };

  const loadDonationLimits = async (campaignId) => {
    const res = await fetch(`${API}/donations/limits?campaignId=${encodeURIComponent(campaignId)}`, {
      headers: adminHeaders,
    });
    if (!res.ok) throw new Error("Could not load spam protection settings");
    return res.json();
  };

  const updateDonationLimit = async (campaignId, identityHash, patch) => {
    const res = await fetch(`${API}/donations/limits`, {
      method: "PATCH",
      headers: adminHeaders,
      body: JSON.stringify({ campaignId, identityHash, ...patch }),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || "Could not update timer");
    if (patch.removeFromAdmin && Array.isArray(body.removedDonationIds)) {
      const removedIds = new Set(body.removedDonationIds);
      setDonations((prev) => prev.map((donation) => (
        removedIds.has(donation.id) ? { ...donation, status: "removed_spam" } : donation
      )));
    }
    return body;
  };

  const verifyDonation = async (donationId, status) => {
    // Optimistic update so the status change feels instant in the admin list.
    setDonations((prev) => prev.map((d) => (d.id === donationId ? { ...d, status } : d)));
    try {
      const res = await fetch(`${API}/donations/${donationId}`, {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Failed");
      const updated = await res.json();
      setDonations((prev) => prev.map((d) => (d.id === donationId ? updated : d)));
    } catch (e) {
      flash("Could not update that donation — reloading");
      load();
    }
  };

  const deleteDonation = async (donationId) => {
    setDonations((prev) => prev.filter((donation) => donation.id !== donationId));
    try {
      const res = await fetch(`${API}/donations/${donationId}`, {
        method: "DELETE",
        headers: adminHeaders,
      });
      if (!res.ok) throw new Error("Failed");
      flash("Contribution removed");
    } catch (e) {
      flash("Could not remove that contribution — reloading");
      load();
    }
  };

  const updateCampaign = async (campaignId, patch) => {
    // Optimistic update so photo/theme/schedule edits feel instant.
    setCampaigns((prev) => prev.map((c) => (c.id === campaignId ? { ...c, ...patch } : c)));
    try {
      const res = await fetch(`${API}/campaigns/${campaignId}`, {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Failed");
      const updated = await res.json();
      setCampaigns((prev) => prev.map((c) => (c.id === campaignId ? updated : c)));
      return updated;
    } catch (e) {
      flash("Could not save that change — reloading");
      load();
      return null;
    }
  };

  const updateSiteSettings = async (settings) => {
    try {
      const res = await fetch(`${API}/site-settings`, {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify(settings),
      });
      if (!res.ok) throw new Error("Failed");
      const saved = await res.json();
      setSiteSettings(normalizeSiteSettings(saved));
      setSiteSettingsLoadError(false);
      flash("Settings saved");
    } catch (e) {
      flash("Could not save settings — check the connection and try again");
      throw e;
    }
  };

  const closeCampaign = (id) => {
    const c = campaigns.find((c) => c.id === id);
    const closed = !c.closed;
    updateCampaign(id, { closed, closedAt: closed ? Date.now() : null });
  };

  const deleteCampaign = async (id) => {
    try {
      const res = await fetch(`${API}/campaigns/${id}`, { method: "DELETE", headers: adminHeaders });
      if (!res.ok) throw new Error("Failed");
      setCampaigns((prev) => prev.filter((c) => c.id !== id));
      setDonations((prev) => prev.filter((d) => d.campaignId !== id));
      setSelected(null);
      flash("Event deleted");
    } catch (e) {
      flash("Could not delete the event — check your connection and try again");
    }
  };

  const seedDemo = async () => {
    try {
      const res = await fetch(`${API}/seed`, { method: "POST", headers: adminHeaders });
      if (!res.ok) throw new Error("Failed");
      await load();
      flash("Sample data loaded");
    } catch (e) {
      flash("Could not load sample data — check your connection");
    }
  };

  const verifyAdmin = async (key) => {
    const res = await fetch(`${API}/admin/verify`, { headers: { "x-admin-key": key } });
    if (!res.ok) throw new Error("Invalid admin key");
    knownDonationIds.current = new Set(donations.map((donation) => donation.id));
    setAdminKey(key);
    setRole("admin");
    setAdminLoginOpen(false);
    setAdminLoginError("");
  };

  const adminHeaders = { "Content-Type": "application/json", "x-admin-key": adminKey };

  const togglePhoneNotifications = async () => {
    setPushError("");
    setPushStatus("working");
    try {
      if (pushStatus === "enabled") {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = registration && await registration.pushManager.getSubscription();
        if (subscription) {
          const response = await fetch(`${API}/push`, {
            method: "DELETE",
            headers: adminHeaders,
            body: JSON.stringify({ endpoint: subscription.endpoint }),
          });
          const body = await response.json();
          if (!response.ok) throw new Error(body.error || "Could not disable phone notifications");
          await subscription.unsubscribe();
        }
        setPushStatus("disabled");
        return;
      }

      if (!pushConfigured || !pushPublicKey) throw new Error("Phone push keys are not configured on the server yet.");
      const permission = Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
      if (permission !== "granted") {
        throw new Error("Allow notifications in your browser settings to receive phone alerts.");
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64UrlToUint8Array(pushPublicKey),
        });
      }

      const response = await fetch(`${API}/push`, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not enable phone notifications");
      setPushStatus("enabled");
    } catch (error) {
      setPushStatus(pushStatus === "enabled" ? "enabled" : "disabled");
      setPushError(error.message || "Could not update phone notification settings.");
    }
  };

  const raisedTotal = (campaignId) =>
    donations
      .filter((d) => d.campaignId === campaignId && d.status !== "removed_spam")
      .reduce((sum, d) => sum + Number(d.amount || 0), 0);

  if (!loaded) {
    return (
      <div style={styles.page} className="cf-page">
        <style>{fontFace}</style>
        <header style={styles.header} className="cf-header" aria-hidden="true">
          <div className="cf-skeleton cf-skeleton-brand" />
          <div className="cf-skeleton cf-skeleton-tabs" />
        </header>
        <main style={styles.main} className="cf-main" role="status" aria-label="Loading events">
          <div className="cf-skeleton cf-skeleton-heading" />
          <div className="cf-skeleton cf-skeleton-copy" />
          <div style={styles.grid} className="cf-grid">
            {[0, 1, 2].map((item) => (
              <div key={item} style={styles.skeletonCard}>
                <div className="cf-skeleton cf-skeleton-card-image" />
                <div className="cf-skeleton cf-skeleton-card-title" />
                <div className="cf-skeleton cf-skeleton-card-copy" />
                <div className="cf-skeleton cf-skeleton-card-copy short" />
                <div className="cf-skeleton cf-skeleton-card-button" />
              </div>
            ))}
          </div>
        </main>
      </div>
    );
  }

  if (loadError) {
    return (
      <div style={styles.loadingWrap}>
        <div style={styles.loadingText}>
          Can't reach the server. Make sure it's running, then{" "}
          <button onClick={load} style={{ ...styles.secondaryBtn, marginLeft: 4 }}>retry</button>
        </div>
      </div>
    );
  }

  const activeCampaign = campaigns.find((c) => c.id === selected);
  const pageAccent = activeCampaign ? getTheme(activeCampaign.theme) : BRAND_ACCENT;
  const pageThemeStyles = {
    "--accent": pageAccent.color,
    "--accent-soft": pageAccent.soft,
    "--page-bg": "#0B0D11",
    "--surface": "#15181F",
    "--border": "rgba(255,255,255,0.09)",
    "--text": "#F4F5F7",
    "--muted": "#98A0AC",
  };

  return (
    <div style={{ ...styles.page, ...pageThemeStyles }} className="cf-page">
      <style>{fontFace}</style>
      <div className="cf-grain" />
      <header style={styles.header} className="cf-header">
        <div style={styles.brand}>
          <svg width="38" height="38" viewBox="0 0 40 40" style={styles.brandMark}>
            <circle cx="20" cy="20" r="18.5" fill="none" stroke="var(--accent)" strokeWidth="1.4" />
            <circle cx="20" cy="20" r="14" fill="var(--accent)" opacity="0.14" />
            <path d="M13 21.5 L17.5 26 L27.5 15" fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div>
            <div style={styles.brandTitle}>DonPay</div>
            <div style={styles.brandSub} className="cf-brand-sub">Every contribution, sealed and logged</div>
          </div>
        </div>
        <div style={styles.roleSwitch} className="cf-role-switch">
          {role === "admin" && (
            <div style={styles.notificationWrap}>
              <button
                type="button"
                onClick={() => {
                  if (!notificationsOpen) setUnreadNotifications(0);
                  setNotificationsOpen(!notificationsOpen);
                }}
                style={styles.notificationButton}
                aria-label={`Notifications${unreadNotifications ? `, ${unreadNotifications} unread` : ""}`}
                aria-expanded={notificationsOpen}
                title="Notifications"
              >
                <Bell size={17} />
                {unreadNotifications > 0 && (
                  <span style={styles.notificationBadge}>
                    {unreadNotifications > 99 ? "99+" : unreadNotifications}
                  </span>
                )}
              </button>
              {notificationsOpen && (
                <div style={styles.notificationPanel} className="cf-notification-panel">
                  <div style={styles.notificationHeader}>
                    <strong>Notifications</strong>
                    <span>{notifications.length}</span>
                  </div>
                  <div style={styles.pushSettings}>
                    <strong style={styles.notificationTitle}>Phone push notifications</strong>
                    <div style={styles.notificationDetails}>
                      Turn on alerts for this device. On iPhone, add DonPay to the Home Screen first, then open it and enable alerts here.
                    </div>
                    <button
                      type="button"
                      onClick={togglePhoneNotifications}
                      disabled={pushStatus === "checking" || pushStatus === "working" || pushStatus === "unsupported" || (pushStatus !== "enabled" && (!pushPublicKey || !pushConfigured))}
                      style={{
                        ...styles.pushButton,
                        opacity: pushStatus === "checking" || pushStatus === "working" || pushStatus === "unsupported" || (pushStatus !== "enabled" && (!pushPublicKey || !pushConfigured)) ? 0.55 : 1,
                      }}
                    >
                      {pushStatus === "checking"
                        ? "Checking..."
                        : pushStatus === "working"
                          ? "Updating..."
                          : pushStatus === "enabled"
                            ? "Disable on this device"
                            : "Enable on this device"}
                    </button>
                    {pushError && <div style={styles.notificationError}>{pushError}</div>}
                  </div>
                  {notificationError && <div style={styles.notificationError}>{notificationError}</div>}
                  {notifications.length === 0 ? (
                    <div style={styles.notificationEmpty}>New payment submissions will appear here.</div>
                  ) : (
                    <ul style={styles.notificationList}>
                      {notifications.map((notification) => {
                        const campaign = campaigns.find((item) => item.id === notification.campaignId);
                        return (
                          <li key={notification.id}>
                            <button
                              type="button"
                              style={styles.notificationItem}
                              onClick={() => {
                                setNotificationsOpen(false);
                                setShowAdminSettings(false);
                                setShowNewCampaign(false);
                                setSelected(null);
                                setDonationCampaignId(notification.campaignId);
                              }}
                            >
                              <span style={styles.notificationTitle}>
                                {notification.hasProof ? "Payment proof received" : "Cash contribution received"}
                              </span>
                              <span style={styles.notificationDetails}>
                                {notification.donorName} · Semester {notification.semester} · {currency(notification.amount)}
                              </span>
                              {campaign && <span style={styles.notificationDetails}>{campaign.title}</span>}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
          {!adminPortal && role !== "admin" && (
            <>
              <button
                onClick={() => { setRole("donor"); setSelected(null); setShowHistory(false); }}
                style={{ ...styles.roleBtn, ...(role === "donor" && !showHistory ? styles.roleBtnActive : {}) }}
              >
                <Wallet size={15} style={{ marginRight: 6 }} />
                Events
              </button>
              <button
                onClick={() => { setSelected(null); setShowHistory(true); }}
                style={{ ...styles.roleBtn, ...(showHistory ? styles.roleBtnActive : {}) }}
              >
                My history
              </button>
            </>
          )}
          {(adminPortal || role === "admin") && (
            <button
              onClick={() => {
                if (role === "admin") {
                  setRole("donor");
                  setSelected(null);
                  setDonationCampaignId(null);
                  setShowAdminSettings(false);
                  setNotificationsOpen(false);
                } else {
                  setAdminLoginOpen(true);
                }
              }}
              style={{ ...styles.roleBtn, ...(role === "admin" ? styles.roleBtnActive : {}) }}
            >
              <Shield size={15} style={{ marginRight: 6 }} />
              {role === "admin" ? "Admin" : "Admin login"}
            </button>
          )}
        </div>
      </header>

      {toast && <div style={styles.toast} className="cf-toast">{toast}</div>}

      <main style={styles.main} className="cf-main">
        {adminLoginOpen && role !== "admin" && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await verifyAdmin(e.currentTarget.elements.adminKey.value);
              } catch (error) {
                setAdminLoginError("That admin key is not valid.");
              }
            }}
            style={{ ...styles.form, ...styles.adminLogin }}
          >
            <h1 style={styles.h1} className="cf-h1">Admin access</h1>
            <Field label="Admin key">
              <input name="adminKey" type="password" autoFocus style={styles.input} placeholder="Enter your admin key" />
            </Field>
            {adminLoginError && <div style={styles.error}>{adminLoginError}</div>}
            <div style={{ display: "flex", gap: 8 }}>
              <button type="submit" style={styles.primaryBtn}>Unlock admin</button>
              <button type="button" onClick={() => setAdminLoginOpen(false)} style={styles.secondaryBtn}>Cancel</button>
            </div>
          </form>
        )}

        {role === "donor" && showHistory && (
          <MyHistory onBack={() => setShowHistory(false)} />
        )}

        {role === "donor" && !showHistory && !activeCampaign && (
          <DonorList campaigns={campaigns} raisedTotal={raisedTotal} onOpen={setSelected} siteSettings={siteSettings} />
        )}

        {role === "donor" && !showHistory && activeCampaign && (
          <DonorDetail
            campaign={activeCampaign}
            siteSettings={siteSettings}
            onBack={() => setSelected(null)}
            onSubmit={addDonation}
          />
        )}

        {role === "admin" && showAdminSettings && !showNewCampaign && !donationCampaignId && !activeCampaign && (
          <AdminSettings
            siteSettings={siteSettings}
            siteSettingsLoadError={siteSettingsLoadError}
            onBack={() => setShowAdminSettings(false)}
            onReload={load}
            onSave={updateSiteSettings}
          />
        )}

        {role === "admin" && !showAdminSettings && !showNewCampaign && !donationCampaignId && !activeCampaign && (
          <AdminList
            campaigns={campaigns}
            donations={donations}
            raisedTotal={raisedTotal}
            onNew={() => setShowNewCampaign(true)}
            onOpen={setSelected}
            onSeed={seedDemo}
            onDonations={setDonationCampaignId}
            onSettings={() => setShowAdminSettings(true)}
          />
        )}

        {role === "admin" && donationCampaignId && (
          <AdminDonations
            campaign={campaigns.find((campaign) => campaign.id === donationCampaignId)}
            donations={donations.filter((donation) => donation.campaignId === donationCampaignId)}
            onBack={() => setDonationCampaignId(null)}
            onVerify={verifyDonation}
            onDelete={deleteDonation}
            onLoadRateLimits={loadDonationLimits}
            onUpdateRateLimit={updateDonationLimit}
            onUpdateCampaign={(patch) => updateCampaign(donationCampaignId, patch)}
          />
        )}

        {role === "admin" && showNewCampaign && (
          <NewCampaignForm
            siteSettings={siteSettings}
            onCancel={() => setShowNewCampaign(false)}
            onCreate={addCampaign}
          />
        )}

        {role === "admin" && activeCampaign && !showNewCampaign && (
          <AdminDetail
            campaign={activeCampaign}
            donations={donations.filter((d) => d.campaignId === activeCampaign.id)}
            onBack={() => setSelected(null)}
            onToggleClose={() => closeCampaign(activeCampaign.id)}
            onToggleVisibility={() => {
              updateCampaign(activeCampaign.id, { hiddenFromUsers: !activeCampaign.hiddenFromUsers });
              flash(activeCampaign.hiddenFromUsers ? "Event shown to users" : "Event hidden from users");
            }}
            onDelete={() => deleteCampaign(activeCampaign.id)}
            onUpdateCampaign={(patch) => updateCampaign(activeCampaign.id, patch)}
            flash={flash}
          />
        )}
      </main>
    </div>
  );
}

const CLOSED_VISIBLE_MS = 12 * 60 * 60 * 1000; // how long a closed event still shows to donors

function DonorList({ campaigns, raisedTotal, onOpen, siteSettings }) {
  const visibleCampaigns = campaigns.filter((c) => !c.hiddenFromUsers);
  const open = visibleCampaigns.filter((c) => !c.closed);
  const closed = visibleCampaigns.filter(
    (c) => c.closed && (!c.closedAt || Date.now() - c.closedAt < CLOSED_VISIBLE_MS)
  );
  return (
    <div>
      <h1 style={{ ...styles.h1, textAlign: "center" }} className="cf-h1">{siteSettings.homeHeading}</h1>
      <p style={{ ...styles.lead, textAlign: "center" }}>{siteSettings.homeParagraph}</p>

      {open.length === 0 && (
        <EmptyState text="No events open right now. Check back once one is posted." />
      )}

      <div style={styles.grid} className="cf-grid">
        {open.map((c) => (
          <CampaignCard key={c.id} c={c} raised={raisedTotal(c.id)} onOpen={() => onOpen(c.id)} />
        ))}
      </div>

      {closed.length > 0 && (
        <>
          <div style={styles.sectionDivider}>Closed</div>
          <div style={styles.grid} className="cf-grid">
            {closed.map((c) => (
              <CampaignCard key={c.id} c={c} raised={raisedTotal(c.id)} onOpen={() => onOpen(c.id)} dim />
            ))}
          </div>
        </>
      )}
      <footer style={styles.homeFooter}>
        <div>Made by Arslan Faryad</div>
        {siteSettings.socialLinks.length > 0 && (
          <div style={styles.socialLinks}>
            {siteSettings.socialLinks.map((url) => <SocialLink key={url} url={url} />)}
          </div>
        )}
      </footer>
    </div>
  );
}

function SocialLink({ url }) {
  const { label, platform } = getSocialInfo(url);
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} style={styles.socialLink}>
      <SocialBrandIcon platform={platform} />
      <span>{label}</span>
    </a>
  );
}

function SocialBrandIcon({ platform }) {
  if (platform === "youtube") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#FF0033" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12s0 3.7.5 5.8a3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12s0-3.7-.5-5.8Z" />
        <path fill="#fff" d="m9.6 15.7 6.3-3.7-6.3-3.7z" />
      </svg>
    );
  }
  if (platform === "facebook") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="12" fill="#1877F2" />
        <path fill="#fff" d="M13.2 21v-8h2.7l.4-3h-3.1V8.1c0-.9.3-1.5 1.6-1.5h1.7V3.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.2V10H7v3h2.8v8z" />
      </svg>
    );
  }
  if (platform === "instagram") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="1" y="1" width="22" height="22" rx="6" fill="#D94A83" />
        <rect x="5" y="5" width="14" height="14" rx="4" fill="none" stroke="#fff" strokeWidth="1.8" />
        <circle cx="12" cy="12" r="3.3" fill="none" stroke="#fff" strokeWidth="1.8" />
        <circle cx="17.4" cy="6.8" r="1.1" fill="#fff" />
      </svg>
    );
  }
  if (platform === "linkedin") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <rect width="24" height="24" rx="4" fill="#0A66C2" />
        <path fill="#fff" d="M6 9h3v10H6zm1.5-4a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4M11 9h2.9v1.4h.1A3.2 3.2 0 0 1 16.9 9c3 0 3.6 2 3.6 4.6V19h-3v-4.8c0-1.1 0-2.5-1.6-2.5s-1.9 1.2-1.9 2.4V19h-3z" />
      </svg>
    );
  }
  if (platform === "x") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="12" fill="#111" />
        <path fill="#fff" d="M6 5h3.5l3.3 4.4L16.6 5H18l-4.6 5.3L19 19h-3.5l-3.7-5-4.3 5H6l5-5.9zm2.4 1.2 7.7 11.6h.7L9.1 6.2z" />
      </svg>
    );
  }
  if (platform === "tiktok") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="12" fill="#111" />
        <path fill="#25F4EE" d="M14 4h3c.2 1.8 1.2 3 3 3.5v3c-1.2-.1-2.3-.5-3-1v5.3a5 5 0 1 1-5-5h.8v3.1a2 2 0 1 0 1.2 1.9z" />
        <path fill="#FE2C55" d="M13 5h3c.2 1.8 1.2 3 3 3.5v2.8c-1.2-.1-2.3-.5-3-1v5.3a5 5 0 1 1-5-5h.8v3.1a2 2 0 1 0 1.2 1.9z" />
        <path fill="#fff" d="M13.5 4h2.6c.2 1.8 1.2 3 3 3.5v2.8c-1.2-.1-2.3-.5-3-1v5.3a5 5 0 1 1-5-5h.8v3.1a2 2 0 1 0 1.2 1.9z" />
      </svg>
    );
  }
  if (platform === "whatsapp") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="#25D366" />
        <path d="m6 18 1-3a7 7 0 1 1 2 2zM9.5 9c.4 2 1.5 3.1 3.5 4l1-1 2 1c-.2 1.4-1 2-2 2-3.5-.4-6.5-3.4-6.8-6.8 0-1 .6-1.8 2-2l1 2z" fill="#fff" />
      </svg>
    );
  }
  if (platform === "google") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.8 3-4.3 3-7.3Z" />
        <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.5l-3.2-2.5c-.9.6-2 1-3.4 1a6 6 0 0 1-5.6-4H3.1v2.6A10 10 0 0 0 12 22Z" />
        <path fill="#FBBC05" d="M6.4 14a6 6 0 0 1 0-4V7.4H3.1a10 10 0 0 0 0 9.2z" />
        <path fill="#EA4335" d="M12 6a5.4 5.4 0 0 1 3.8 1.5l2.8-2.8A9.4 9.4 0 0 0 12 2a10 10 0 0 0-8.9 5.4L6.4 10A6 6 0 0 1 12 6Z" />
      </svg>
    );
  }
  if (platform === "maps") {
    return <MapPinSocialIcon />;
  }
  const Icon = platform === "website" ? Link2 : Globe;
  return <Icon size={18} aria-hidden="true" />;
}

function MapPinSocialIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M12 22s8-7.2 8-13a8 8 0 1 0-16 0c0 5.8 8 13 8 13" />
      <circle cx="12" cy="9" r="2.7" fill="#fff" />
    </svg>
  );
}

function CampaignCard({ c, raised, onOpen, dim }) {
  const cover = c.images && c.images.length ? c.images[0].dataUrl : null;
  const schedule = formatSchedule(c.eventDate);
  const theme = getTheme(c.theme);
  return (
    <button onClick={onOpen} style={{ ...styles.card, ...(dim ? { opacity: 0.55 } : {}) }} className="cf-ticket-card">
      <div className="cf-grad-band" style={{ ...styles.cardBand, background: theme.grad }}>
        {cover && <img src={cover} alt="" style={styles.cardCoverImg} />}
        <span className="cf-grad-icon" style={styles.cardBandIcon}>{theme.emoji}</span>
      </div>
      <div style={styles.cardBody}>
        <div style={styles.cardTitle}>{c.title}</div>
        <div style={styles.cardDesc}>{c.description}</div>
        {(schedule || c.venue) && (
          <div style={{ ...styles.cardSchedule, color: theme.color, marginBottom: 0 }}>
            {schedule}
            {schedule && c.venue ? " · " : ""}
            {c.venue}
          </div>
        )}
      </div>
      {c.closed && <div style={styles.closedTag}>Closed</div>}
    </button>
  );
}

function ThemeIntroEffect({ theme, title, campaignId }) {
  const [visible, setVisible] = useState(() => !hasSeenIntro(campaignId));

  useEffect(() => {
    if (!visible) return undefined;
    markIntroSeen(campaignId);
    const timer = setTimeout(() => setVisible(false), 2200);
    return () => clearTimeout(timer);
  }, [campaignId, visible]);

  if (!visible) return null;

  const confettiPalettes = {
    independence: ["#32B968", "#F3F7F0", "#D4AF37"],
    milad: ["#E2B83F", "#FFF0A8", "#A87920"],
    convocation: ["#6689D6", "#F2C14E", "#DDE7FF"],
    sports: ["#F0783E", "#FFD166", "#F7F7F2"],
    cultural: ["#D166B9", "#F4A261", "#55C1FF"],
    charity: ["#35C2B7", "#B8F2E6", "#F3F7F0"],
    farewell: ["#A477D9", "#F19CFF", "#FFD166"],
    general: ["#FF4D6D", "#FF9F1C", "#FFD166", "#2EC4B6", "#42A5F5"],
  };
  const confettiColors = confettiPalettes[theme.id] || confettiPalettes.general;
  const confetti = Array.from({ length: 46 }, (_, index) => {
    const angle = (index / 46) * Math.PI * 2;
    const distance = 22 + (index % 7) * 5;
    return {
      color: confettiColors[index % confettiColors.length],
      x: Math.round(Math.cos(angle) * distance),
      y: Math.round(Math.sin(angle) * distance + 18 + (index % 5) * 7),
      rotate: (index * 47) % 360,
      delay: (index % 9) * 35,
      width: 5 + (index % 3) * 2,
      height: 9 + (index % 4) * 3,
    };
  });

  return (
    <div
      style={{ ...styles.themeIntro, "--intro-color": theme.color }}
      className={`cf-theme-intro cf-intro-${theme.id}`}
      aria-hidden="true"
    >
      <div style={styles.introGlow} />
      <div className="cf-intro-decor" />
      <div style={styles.introMotifs}>
        {confetti.map((piece, index) => (
          <span
            key={index}
            className="cf-confetti"
            style={{
              "--confetti-color": piece.color,
              "--confetti-x": `${piece.x}vw`,
              "--confetti-y": `${piece.y}vh`,
              "--confetti-rotate": `${piece.rotate}deg`,
              "--confetti-delay": `${piece.delay}ms`,
              "--confetti-width": `${piece.width}px`,
              "--confetti-height": `${piece.height}px`,
            }}
          />
        ))}
      </div>
      <div style={styles.introTitle}>{title}</div>
    </div>
  );
}

function DonorDetail({ campaign, siteSettings, onBack, onSubmit }) {
  const savedProfile = loadDonorProfile();
  const [deviceId] = useState(getDonorDeviceId);
  const [form, setForm] = useState({
    name: savedProfile.name || "",
    accountName: savedProfile.accountName || "",
    rollNumber: savedProfile.rollNumber || "",
    programme: savedProfile.programme || "",
    semester: savedProfile.semester ? String(savedProfile.semester) : "",
    amount: campaign.perPersonAmount ? String(campaign.perPersonAmount) : "",
    cashRecipient: "",
    ref: "",
  });
  const [error, setError] = useState("");
  const [lightbox, setLightbox] = useState(null);
  const [sent, setSent] = useState(() => hasPaidDonation(campaign.id, savedProfile));
  const [submitting, setSubmitting] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(() => loadDonationCooldown(campaign.id, deviceId));
  const [clock, setClock] = useState(Date.now());
  const [cooldownChecking, setCooldownChecking] = useState(false);
  const [cooldownCheckError, setCooldownCheckError] = useState("");
  const [customSemester, setCustomSemester] = useState(
    Boolean(savedProfile.semester && !SEMESTERS.includes(String(savedProfile.semester)))
  );

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      amount: campaign.perPersonAmount ? String(campaign.perPersonAmount) : "",
    }));
  }, [campaign.id, campaign.perPersonAmount]);

  useEffect(() => {
    let active = true;
    let debounceTimer;
    let pollTimer;
    const syncCooldown = async (initialCheck) => {
      if (initialCheck) setCooldownChecking(true);
      try {
        const params = new URLSearchParams({ campaignId: campaign.id });
        const response = await fetch(`${API}/donations/limit?${params}`, {
          cache: "no-store",
          headers: { "x-donor-device-id": deviceId },
        });
        if (!response.ok) throw new Error("Timer check failed");
        const currentLimit = await response.json();
        if (!active) return;
        const deadline = currentLimit.blockedUntil ? Date.parse(currentLimit.blockedUntil) : 0;
        const nextCooldown = !currentLimit.exempt && deadline > Date.now() ? deadline : null;
        saveDonationCooldown(campaign.id, deviceId, nextCooldown || 0);
        setCooldownUntil(nextCooldown);
        setCooldownCheckError("");
      } catch (error) {
        if (active) setCooldownCheckError("Could not check the contribution timer. The server will still enforce it when you submit.");
      } finally {
        if (active && initialCheck) setCooldownChecking(false);
      }
    };

    setCooldownChecking(true);
    debounceTimer = setTimeout(() => {
      syncCooldown(true);
      pollTimer = setInterval(() => syncCooldown(false), 30000);
    }, 300);
    return () => {
      active = false;
      clearTimeout(debounceTimer);
      clearInterval(pollTimer);
    };
  }, [campaign.id, deviceId]);

  useEffect(() => {
    if (!cooldownUntil) return undefined;
    const timer = setInterval(() => {
      const currentTime = Date.now();
      setClock(currentTime);
      if (cooldownUntil <= currentTime) {
        saveDonationCooldown(campaign.id, deviceId, 0);
        setCooldownUntil(null);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [campaign.id, cooldownUntil, deviceId]);

  useEffect(() => {
    try {
      localStorage.setItem(DONOR_PROFILE_KEY, JSON.stringify({
        name: form.name,
        accountName: form.accountName,
        rollNumber: form.rollNumber,
        programme: form.programme,
        semester: form.semester,
      }));
    } catch (error) {
      // The form still works when browser storage is unavailable.
    }
  }, [form.name, form.accountName, form.rollNumber, form.programme, form.semester]);

  const schedule = formatSchedule(campaign.eventDate);
  const theme = getTheme(campaign.theme);
  const bannerImage = getCampaignBannerImage(campaign);
  const heroImage = bannerImage ? bannerImage.dataUrl : "";
  const accounts = campaign.accounts || {};
  const accountTypes = Object.keys(accounts);
  const cashEnabled = siteSettings.cashEnabled;
  const paymentOptions = cashEnabled ? [...accountTypes, "Cash"] : accountTypes;
  const [payVia, setPayVia] = useState(accountTypes[0] || (cashEnabled ? "Cash" : ""));
  const [customCashRecipient, setCustomCashRecipient] = useState(false);
  const activeAccount = accounts[payVia];
  const [copied, setCopied] = useState(false);
  const [screenshot, setScreenshot] = useState(null);
  const [screenshotError, setScreenshotError] = useState("");
  const copyAccountNumber = async () => {
    if (!activeAccount) return;
    const ok = await copyToClipboard(activeAccount.number);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleScreenshotFile = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      // Keep resolution/quality higher than event photos — the transaction ID and amount need to stay readable.
      setScreenshot(await fileToCompressedDataUrl(file, 1000, 0.85));
      setScreenshotError("");
    } catch (err) {
      setScreenshotError("Couldn't read that image — try a different file.");
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.accountName.trim() || !form.programme.trim() || !form.semester || !form.amount) {
      setError("Fill in your name, account name, programme, semester, and the amount.");
      return;
    }
    if (!Number.isSafeInteger(Number(form.semester)) || Number(form.semester) < 1) {
      setError("Semester must be a positive whole number.");
      return;
    }
    if (Number(form.amount) <= 0) {
      setError("Amount should be more than zero.");
      return;
    }
    if (payVia === "Cash") {
      const recipient = form.cashRecipient.trim();
      const isApprovedRecipient = siteSettings.cashRecipientNames.some(
        (name) => name.toLowerCase() === recipient.toLowerCase()
      );
      if (!cashEnabled || !recipient || (!isApprovedRecipient && !siteSettings.allowCustomCashRecipient)) {
        setError("Choose an approved cash recipient or enter a custom name if allowed.");
        return;
      }
    } else if (!screenshot) {
      setError("Attach a screenshot of your payment so it can be verified.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const created = await onSubmit({
        campaignId: campaign.id,
        deviceId,
        donorName: form.name.trim(),
        accountName: form.accountName.trim(),
        rollNumber: form.rollNumber.trim(),
        programme: form.programme.trim(),
        semester: Number(form.semester),
        amount: Number(form.amount),
        ref: form.ref.trim(),
        screenshot: payVia === "Cash" ? null : screenshot,
        paidVia: payVia,
        cashRecipient: payVia === "Cash" ? form.cashRecipient.trim() : "",
      });
      const blockedUntil = created.rateLimit && created.rateLimit.blockedUntil
        ? new Date(created.rateLimit.blockedUntil).getTime()
        : 0;
      saveDonationCooldown(campaign.id, deviceId, blockedUntil);
      setCooldownUntil(blockedUntil || null);
      markPaidDonation(campaign.id, form);
      addToMyHistory({
        id: created.id,
        campaignId: campaign.id,
        campaignTitle: campaign.title,
        amount: Number(form.amount),
        semester: Number(form.semester),
        date: Date.now(),
        paidVia: payVia,
        cashRecipient: payVia === "Cash" ? form.cashRecipient.trim() : "",
        status: created.status || "unverified",
      });
      setForm((prev) => ({
        ...prev,
        amount: campaign.perPersonAmount ? String(campaign.perPersonAmount) : "",
        ref: "",
      }));
      setScreenshot(null);
      setSent(true);
    } catch (e) {
      if (e.rateLimited && e.retryAt) {
        const blockedUntil = new Date(e.retryAt).getTime();
        saveDonationCooldown(campaign.id, deviceId, blockedUntil);
        setCooldownUntil(blockedUntil);
        setError("This event has reached its contribution limit for this browser or device.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const coolingDown = cooldownUntil !== null && cooldownUntil > clock;
  return (
    <div style={styles.narrow}>
      <ThemeIntroEffect theme={theme} title={campaign.title} campaignId={campaign.id} />
      <button onClick={onBack} style={styles.backBtn}><ArrowLeft size={16} style={{ marginRight: 6 }} />All events</button>

      <div className="cf-hero-band" style={{ background: heroImage ? "var(--surface)" : theme.grad }}>
        {heroImage ? (
          <>
            <img src={heroImage} alt="" className="cf-event-hero-image" />
            <div className="cf-event-hero-scrim" />
          </>
        ) : (
          <span style={styles.heroIcon}>{theme.emoji}</span>
        )}
        <h1 style={styles.heroTitle} className="cf-h1">{campaign.title}</h1>
      </div>
      {campaign.images && campaign.images.length > 0 && (
        <div style={styles.gallery} className="cf-gallery">
          {campaign.images.map((img) => (
            <img
              key={img.id}
              src={img.dataUrl}
              alt=""
              style={styles.galleryThumb}
              onClick={() => setLightbox(img.dataUrl)}
            />
          ))}
        </div>
      )}
      {(schedule || campaign.venue || campaign.venueUrl) && (
        <div style={{ ...styles.detailSchedule, color: theme.color }}>
          <div>
            {schedule}
            {schedule && campaign.venue ? " · " : ""}
            {campaign.venue}
          </div>
          {campaign.venueUrl && (
            <a href={campaign.venueUrl} target="_blank" rel="noopener noreferrer" style={styles.link}>
              Open in Google Maps ↗
            </a>
          )}
        </div>
      )}
      <p style={styles.lead}>{campaign.description}</p>
      {campaign.perPersonAmount > 0 && (
        <div style={{ ...styles.scheduleBox, marginBottom: 18 }}>
          <div>
            <div style={styles.donorDept}>Suggested amount per person</div>
            <div style={{ display: "flex", gap: 10, alignItems: "baseline", marginTop: 4 }}>
              {campaign.originalPerPersonAmount > campaign.perPersonAmount && (
                <span style={{ color: "var(--muted)", textDecoration: "line-through" }}>
                  {currency(campaign.originalPerPersonAmount)}
                </span>
              )}
              {campaign.perPersonAmount > 0 && (
                <strong style={{ color: theme.color, fontSize: 18 }}>{currency(campaign.perPersonAmount)}</strong>
              )}
            </div>
          </div>
        </div>
      )}

      {lightbox && (
        <div style={styles.lightboxOverlay} onClick={() => setLightbox(null)}>
          <img src={lightbox} alt="" style={styles.lightboxImg} />
        </div>
      )}

      {paymentOptions.length === 0 ? (
        <div style={styles.closedNotice}>No payment account has been set up for this event yet.</div>
      ) : (
        <div style={styles.payBox} className="cf-pay-box">
          {paymentOptions.length > 1 && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              {paymentOptions.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setPayVia(type)}
                  style={{
                    ...styles.secondaryBtn,
                    ...(type === payVia ? { borderColor: theme.color, color: theme.color } : {}),
                  }}
                >
                  {type}
                </button>
              ))}
            </div>
          )}
          {payVia === "Cash" ? (
            <div style={{ ...styles.payDetails, width: "100%" }}>
              <div style={styles.payRow}><span style={styles.payLabel}>Payment method</span><span>Cash</span></div>
              <div style={styles.hint}>Hand the contribution directly to the selected recipient. No payment screenshot is needed for cash.</div>
            </div>
          ) : activeAccount ? (
            <>
              <img
                src={activeAccount.qrImage || qrUrl(`${payVia} ${activeAccount.number} ${activeAccount.title}`)}
                alt="Payment QR code"
                style={styles.qrImg}
                className="cf-qr"
              />
              <div style={styles.payDetails}>
                <div style={styles.payRow}><span style={styles.payLabel}>Send via</span><span>{payVia}</span></div>
                <div style={styles.payRow}>
                  <span style={styles.payLabel}>Account no.</span>
                  <span style={styles.mono}>
                    {activeAccount.number}{" "}
                    <button type="button" onClick={copyAccountNumber} style={styles.copyBtn}>{copied ? "Copied" : "Copy"}</button>
                  </span>
                </div>
                <div style={styles.payRow}><span style={styles.payLabel}>Account title</span><span>{activeAccount.title}</span></div>
                <div style={styles.hint}>
                  {activeAccount.qrImage
                    ? "Scan this from your own payment app's \"Scan QR\" option — it fills in the recipient for you. On your own phone, it's usually faster to tap Copy and paste the number into your app's send-money screen."
                    : "Tap Copy and paste the number into your payment app's send-money screen. Ask the organiser to add a Scan & Pay QR for a faster option."}
                </div>
              </div>
            </>
          ) : (
            <div style={styles.payDetails}>No payment account has been set up for this event yet.</div>
          )}
        </div>
      )}

      {!campaign.closed && !sent && coolingDown && (
        <div style={styles.cooldownNotice} role="status">
          You can log your next contribution in <strong>{formatRemainingTime(cooldownUntil, clock)}</strong>.
        </div>
      )}
      {!campaign.closed && cooldownChecking && (
        <div style={styles.hint} role="status">Checking contribution timer…</div>
      )}
      {!campaign.closed && cooldownCheckError && (
        <div style={styles.error} role="status">{cooldownCheckError}</div>
      )}

      {campaign.closed ? (
        <div style={styles.closedNotice}>This event is closed and no longer accepting contributions.</div>
      ) : sent ? (
        <div style={styles.closedNotice}>
          Thanks — your contribution has been logged.
          {coolingDown ? (
            <div style={{ marginTop: 8 }}>You can log your next contribution in <strong>{formatRemainingTime(cooldownUntil, clock)}</strong>.</div>
          ) : (
            <button
              onClick={() => setSent(false)}
              style={{ ...styles.secondaryBtn, marginTop: 10 }}
            >
              Donate more
            </button>
          )}
        </div>
      ) : (
        <form onSubmit={submit} style={styles.form}>
          <div style={styles.formRow2} className="cf-form-row2">
            <Field label="Your name">
              <input style={styles.input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Arslan Faryad" />
            </Field>
            <Field label="Amount sent">
              <input style={styles.input} type="number" min="1" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder={campaign.perPersonAmount ? String(campaign.perPersonAmount) : "e.g. 500"} />
            </Field>
          </div>
          <div style={styles.formRow2} className="cf-form-row2 cf-donor-programme-row">
            <div style={styles.field}>
              <label htmlFor={`donor-programme-${campaign.id}`} style={styles.fieldLabel}>Programme</label>
              <ProgrammeSuggestionInput
                id={`donor-programme-${campaign.id}`}
                value={form.programme}
                options={Array.isArray(campaign.programmeOptions) ? campaign.programmeOptions : PROGRAMMES}
                onChange={(programme) => setForm((current) => ({ ...current, programme }))}
              />
            </div>
            <div style={styles.field}>
              <label htmlFor={`donor-semester-${campaign.id}`} style={styles.fieldLabel}>Semester</label>
              {customSemester ? (
                <div style={styles.customSemesterControl}>
                  <input
                    id={`donor-semester-${campaign.id}`}
                    style={{ ...styles.input, width: "100%", boxSizing: "border-box" }}
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    value={form.semester}
                    onChange={(event) => setForm((current) => ({ ...current, semester: event.target.value }))}
                    placeholder="e.g. 9"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCustomSemester(false);
                      setForm((current) => ({
                        ...current,
                        semester: SEMESTERS.includes(current.semester) ? current.semester : "",
                      }));
                    }}
                    style={styles.secondaryBtn}
                  >
                    1–8
                  </button>
                </div>
              ) : (
                <select
                  id={`donor-semester-${campaign.id}`}
                  style={{ ...styles.input, width: "100%", boxSizing: "border-box" }}
                  value={form.semester}
                  onChange={(event) => {
                    if (event.target.value === "custom") {
                      setCustomSemester(true);
                      setForm((current) => ({ ...current, semester: "" }));
                    } else {
                      setForm((current) => ({ ...current, semester: event.target.value }));
                    }
                  }}
                  required
                >
                  <option value="">Select…</option>
                  {SEMESTERS.map((semester) => <option key={semester} value={semester}>{semester}</option>)}
                  <option value="custom">Custom number…</option>
                </select>
              )}
            </div>
          </div>
          <Field label={<>Roll number <span style={styles.optionalLabel}></span></>}>
            <input
              style={styles.input}
              value={form.rollNumber}
              maxLength={100}
              onChange={(e) => setForm({ ...form, rollNumber: e.target.value })}
              placeholder="e.g. 2023-CS-123"
              autoComplete="off"
              required
            />
          </Field>
          <Field label="Name on your payment account">
            <input style={styles.input} value={form.accountName} onChange={(e) => setForm({ ...form, accountName: e.target.value })} placeholder="e.g. Arslan Faryad" />
          </Field>
          {payVia === "Cash" && (
            <Field label="Handed cash to">
              <select
                style={styles.input}
                value={customCashRecipient ? "custom" : form.cashRecipient}
                onChange={(event) => {
                  if (event.target.value === "custom") {
                    setCustomCashRecipient(true);
                    setForm((current) => ({ ...current, cashRecipient: "" }));
                  } else {
                    setCustomCashRecipient(false);
                    setForm((current) => ({ ...current, cashRecipient: event.target.value }));
                  }
                }}
                required={!customCashRecipient}
              >
                <option value="">Select a recipient</option>
                {siteSettings.cashRecipientNames.map((name) => <option key={name} value={name}>{name}</option>)}
                {siteSettings.allowCustomCashRecipient && <option value="custom">Enter a custom name…</option>}
              </select>
              {customCashRecipient && siteSettings.allowCustomCashRecipient && (
                <input
                  style={styles.input}
                  value={form.cashRecipient}
                  maxLength={100}
                  onChange={(event) => setForm((current) => ({ ...current, cashRecipient: event.target.value }))}
                  placeholder="Enter the recipient's name"
                  required
                />
              )}
            </Field>
          )}
          <Field label={<>Transaction ID <span style={styles.optionalLabel}>(optional)</span></>}>
            <input style={styles.input} value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value })} placeholder="e.g. TXN00123456" />
          </Field>
          {payVia === "Cash" ? (
            <div style={styles.hint}>Cash contributions use the recipient above instead of a payment screenshot.</div>
          ) : (
            <Field label="Screenshot of your payment (required)">
              {screenshot ? (
                <div style={styles.galleryThumbWrap}>
                  <img src={screenshot} alt="" style={styles.galleryThumb} />
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm("Remove the attached payment screenshot?")) setScreenshot(null);
                    }}
                    aria-label="Remove payment screenshot"
                    style={styles.removeImgBtn}
                  >
                    ×
                  </button>
                </div>
              ) : (
                <label style={styles.uploadTile}>
                  + Add screenshot
                  <input type="file" accept="image/*" onChange={handleScreenshotFile} style={{ display: "none" }} />
                </label>
              )}
              {screenshotError && <div style={styles.error}>{screenshotError}</div>}
            </Field>
          )}
          {error && <div style={styles.error}>{error}</div>}
          <button type="submit" style={styles.primaryBtn} disabled={submitting || coolingDown || cooldownChecking}>
            {submitting ? "Sending…" : cooldownChecking ? "Checking timer…" : coolingDown ? "Please wait" : "Log my contribution"}
          </button>
        </form>
      )}
    </div>
  );
}

function ProgrammeSuggestionInput({ id, value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const query = value.trim().toLowerCase();
  const suggestions = [...new Set(options.filter((option) => typeof option === "string" && option.trim()))]
    .filter((option) => !query || option.toLowerCase().includes(query));

  return (
    <div
      style={styles.programmeInputWrap}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <input
        id={id}
        style={{ ...styles.input, width: "100%", boxSizing: "border-box" }}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Choose or enter a programme"
        autoComplete="off"
        aria-expanded={open}
        aria-controls={`${id}-suggestions`}
        aria-autocomplete="list"
      />
      {open && (
        <div id={`${id}-suggestions`} style={styles.programmeDropdown} role="listbox">
          {suggestions.length > 0 ? suggestions.map((programme) => (
            <button
              key={programme}
              type="button"
              role="option"
              aria-selected={value === programme}
              onClick={() => {
                onChange(programme);
                setOpen(false);
              }}
              style={styles.programmeOption}
            >
              {programme}
            </button>
          )) : (
            <div style={styles.programmeEmptyOption}>
              No matching suggestions. Your typed programme will be used.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AdminList({
  campaigns, donations, raisedTotal, onNew, onOpen, onSeed, onDonations,
  onSettings,
}) {
  return (
    <div>
      <div style={styles.adminHeaderRow} className="cf-admin-header-row">
        <h1 style={styles.h1} className="cf-h1">Events</h1>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button onClick={onSettings} style={styles.secondaryBtn}>Settings</button>
          <button onClick={onNew} style={styles.primaryBtn}><Plus size={16} style={{ marginRight: 6 }} />New event</button>
        </div>
      </div>
      {campaigns.length === 0 ? (
        <div>
          <EmptyState text="No events yet. Create one, or load sample data to see how it works." />
        </div>
      ) : (
        <div style={styles.adminTable}>
          {campaigns.map((c) => {
            const theme = getTheme(c.theme);
            return (
              <div key={c.id} style={styles.adminEventRow} className="cf-admin-event-row">
                <button onClick={() => onOpen(c.id)} style={{ ...styles.adminRow, flex: 1, borderLeft: `3px solid ${theme.color}` }} className="cf-admin-row">
                  <div>
                    <div style={styles.cardTitle}>{theme.emoji} {c.title}</div>
                    <div style={styles.cardMeta}>
                      {Object.keys(c.accounts || {}).length > 0
                        ? Object.keys(c.accounts).join(", ")
                        : "No account added"}
                    </div>
                  </div>
                  <div style={styles.adminRowRight} className="cf-admin-row-right">
                    <div style={styles.donorAmount}>{currency(raisedTotal(c.id))}</div>
                    {c.closed && <div style={styles.closedTag}>Closed</div>}
                    {c.hiddenFromUsers && (
                      <span style={{ ...styles.themeBadge, background: "rgba(224,101,95,0.18)", color: "#E0645F" }}>
                        Hidden from users
                      </span>
                    )}
                  </div>
                </button>
                <button onClick={() => onDonations(c.id)} style={styles.secondaryBtn}>
                  Donations ({donations.filter((donation) => donation.campaignId === c.id && donation.status !== "removed_spam").length})
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AdminSettings({ siteSettings, siteSettingsLoadError, onBack, onReload, onSave }) {
  return (
    <div style={styles.narrow}>
      <button onClick={onBack} style={styles.backBtn}>
        <ArrowLeft size={16} style={{ marginRight: 6 }} />Back to events
      </button>
      <h1 style={styles.h1} className="cf-h1">Admin settings</h1>
      <p style={styles.lead}>Configure homepage content and defaults used when creating future events.</p>
      {siteSettingsLoadError && (
        <div style={styles.error}>
          Settings could not be loaded, so editing is disabled to avoid overwriting saved values.
          <button type="button" onClick={onReload} style={{ ...styles.secondaryBtn, marginLeft: 10 }}>Retry</button>
        </div>
      )}
      {!siteSettingsLoadError && (
        <>
          <div style={styles.sectionDivider}>Homepage</div>
          <HomepageLinksEditor
            socialLinks={siteSettings.socialLinks}
            homeHeading={siteSettings.homeHeading}
            homeParagraph={siteSettings.homeParagraph}
            onSave={onSave}
          />
          <div style={styles.sectionDivider}>Defaults for new events</div>
          <EventDefaultsEditor siteSettings={siteSettings} onSave={onSave} />
          <div style={styles.sectionDivider}>Cash donations</div>
          <CashSettingsEditor siteSettings={siteSettings} onSave={onSave} />
        </>
      )}
    </div>
  );
}

function CashSettingsEditor({ siteSettings, onSave }) {
  const [enabled, setEnabled] = useState(siteSettings.cashEnabled);
  const [allowCustom, setAllowCustom] = useState(siteSettings.allowCustomCashRecipient);
  const [names, setNames] = useState(siteSettings.cashRecipientNames);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setEnabled(siteSettings.cashEnabled);
    setAllowCustom(siteSettings.allowCustomCashRecipient);
    setNames(siteSettings.cashRecipientNames);
  }, [siteSettings]);

  const addName = () => {
    const name = newName.trim();
    if (!name) {
      setError("Enter a name to add.");
      return;
    }
    if (names.some((existing) => existing.toLowerCase() === name.toLowerCase())) {
      setError("That name is already in the list.");
      return;
    }
    setNames((current) => [...current, name]);
    setNewName("");
    setError("");
  };

  const save = async () => {
    if (enabled && names.length === 0) {
      setError("Add at least one approved recipient before enabling cash donations.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({
        cashEnabled: enabled,
        allowCustomCashRecipient: allowCustom,
        cashRecipientNames: names,
      });
    } catch (saveError) {
      setError("Could not save cash donation settings. Check the connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ ...styles.form, ...styles.scheduleBox, flexDirection: "column", alignItems: "stretch" }}>
      <label style={styles.settingCheckbox}>
        <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
        Enable cash donations for users
      </label>
      <label style={styles.settingCheckbox}>
        <input
          type="checkbox"
          checked={allowCustom}
          disabled={!enabled}
          onChange={(event) => setAllowCustom(event.target.checked)}
        />
        Allow users to enter a custom recipient name
      </label>
      <Field label="Approved cash recipients shown to users">
        <div style={{ display: "flex", gap: 8 }}>
          <input
            style={{ ...styles.input, flex: 1, minWidth: 0 }}
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addName();
              }
            }}
            placeholder="e.g. Ms. Sana Malik"
          />
          <button type="button" onClick={addName} style={styles.secondaryBtn}>Add name</button>
        </div>
      </Field>
      {names.length > 0 ? (
        <div style={styles.adminSocialLinks}>
          {names.map((name) => (
            <div key={name} style={styles.adminSocialLink}>
              <span>{name}</span>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Remove "${name}" from the approved cash recipient list?`)) {
                    setNames((current) => current.filter((entry) => entry !== name));
                  }
                }}
                style={styles.copyBtn}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div style={styles.hint}>Add at least one approved recipient before enabling cash donations.</div>
      )}
      {error && <div style={styles.error}>{error}</div>}
      <button type="button" onClick={save} style={styles.primaryBtn} disabled={saving}>
        {saving ? "Saving…" : "Save cash settings"}
      </button>
      <div style={styles.hint}>
        Cash is recorded instead of a payment screenshot. With custom names disabled, users can only choose from the approved list.
      </div>
    </div>
  );
}

function EventDefaultsEditor({ siteSettings, onSave }) {
  const [form, setForm] = useState({
    defaultSpamLimitAfter: String(siteSettings.defaultSpamLimitAfter),
    defaultSpamCooldownHours: String(siteSettings.defaultSpamCooldownHours),
    defaultGoal: String(siteSettings.defaultGoal),
    defaultPerPersonAmount: String(siteSettings.defaultPerPersonAmount),
    defaultOriginalPerPersonAmount: String(siteSettings.defaultOriginalPerPersonAmount),
  });
  const [programmeOptions, setProgrammeOptions] = useState(siteSettings.defaultProgrammeOptions);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({
      defaultSpamLimitAfter: String(siteSettings.defaultSpamLimitAfter),
      defaultSpamCooldownHours: String(siteSettings.defaultSpamCooldownHours),
      defaultGoal: String(siteSettings.defaultGoal),
      defaultPerPersonAmount: String(siteSettings.defaultPerPersonAmount),
      defaultOriginalPerPersonAmount: String(siteSettings.defaultOriginalPerPersonAmount),
    });
    setProgrammeOptions(siteSettings.defaultProgrammeOptions);
  }, [siteSettings]);

  const saveDefaults = async (event) => {
    event.preventDefault();
    const threshold = Number(form.defaultSpamLimitAfter);
    const cooldown = Number(form.defaultSpamCooldownHours);
    const amounts = [
      form.defaultGoal,
      form.defaultPerPersonAmount,
      form.defaultOriginalPerPersonAmount,
    ].map(Number);
    if (!Number.isInteger(threshold) || threshold < 1 || threshold > 100) {
      setError("Spam threshold must be a whole number from 1 to 100.");
      return;
    }
    if (!Number.isFinite(cooldown) || cooldown < 1 || cooldown > 720) {
      setError("Spam cooldown must be between 1 and 720 hours.");
      return;
    }
    if (amounts.some((amount) => !Number.isFinite(amount) || amount < 0)) {
      setError("Event default amounts must be zero or more.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({
        ...Object.fromEntries(Object.entries(form).map(([key, value]) => [key, Number(value)])),
        defaultProgrammeOptions: programmeOptions,
      });
    } catch (saveError) {
      setError("Could not save event defaults. Check the connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={saveDefaults} style={{ ...styles.form, ...styles.scheduleBox, flexDirection: "column", alignItems: "stretch" }}>
      <div style={styles.formRow2} className="cf-form-row2">
        <Field label="Start cooldown after this many accepted submissions">
          <input
            style={styles.input}
            type="number"
            min="1"
            max="100"
            step="1"
            value={form.defaultSpamLimitAfter}
            onChange={(event) => setForm((current) => ({ ...current, defaultSpamLimitAfter: event.target.value }))}
          />
        </Field>
        <Field label="Default cooldown duration (hours)">
          <input
            style={styles.input}
            type="number"
            min="1"
            max="720"
            step="0.5"
            value={form.defaultSpamCooldownHours}
            onChange={(event) => setForm((current) => ({ ...current, defaultSpamCooldownHours: event.target.value }))}
          />
        </Field>
      </div>
      <Field label="Default programme suggestions">
        <ProgrammeOptionsEditor options={programmeOptions} onChange={setProgrammeOptions} />
      </Field>
      <div style={styles.formRow2} className="cf-form-row2">
        <Field label="Default event goal">
          <input
            style={styles.input}
            type="number"
            min="0"
            value={form.defaultGoal}
            onChange={(event) => setForm((current) => ({ ...current, defaultGoal: event.target.value }))}
            placeholder="e.g. 50000"
          />
        </Field>
        <Field label="Default suggested amount per person">
          <input
            style={styles.input}
            type="number"
            min="0"
            value={form.defaultPerPersonAmount}
            onChange={(event) => setForm((current) => ({ ...current, defaultPerPersonAmount: event.target.value }))}
            placeholder="e.g. 2000"
          />
        </Field>
      </div>
      <Field label="Default original amount before discount">
        <input
          style={styles.input}
          type="number"
          min="0"
          value={form.defaultOriginalPerPersonAmount}
          onChange={(event) => setForm((current) => ({ ...current, defaultOriginalPerPersonAmount: event.target.value }))}
          placeholder="e.g. 2500"
        />
      </Field>
      {error && <div style={styles.error}>{error}</div>}
      <button type="submit" style={styles.primaryBtn} disabled={saving}>
        {saving ? "Saving…" : "Save event defaults"}
      </button>
      <div style={styles.hint}>These values prefill newly created events. Existing events keep their own settings and can still be changed individually.</div>
    </form>
  );
}

function HomepageLinksEditor({ socialLinks, homeHeading, homeParagraph, onSave }) {
  const [links, setLinks] = useState(socialLinks);
  const [newUrl, setNewUrl] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [heading, setHeading] = useState(homeHeading);
  const [paragraph, setParagraph] = useState(homeParagraph);

  useEffect(() => {
    setLinks(socialLinks);
    setHeading(homeHeading);
    setParagraph(homeParagraph);
  }, [socialLinks, homeHeading, homeParagraph]);

  const addLink = () => {
    const url = newUrl.trim();
    try {
      const parsed = new URL(url);
      if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || links.includes(url)) {
        throw new Error("Invalid or duplicate URL");
      }
      setLinks([...links, url]);
      setNewUrl("");
      setError("");
    } catch (e) {
      setError("Enter a unique social link beginning with http:// or https://.");
    }
  };

  const saveLinks = async () => {
    setSaving(true);
    setError("");
    try {
      await onSave({ socialLinks: links, homeHeading: heading, homeParagraph: paragraph });
    } catch (error) {
      setError("Could not save homepage settings. Check the connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ ...styles.scheduleBox, flexDirection: "column", alignItems: "stretch", marginBottom: 20 }}>
      <Field label="Homepage heading">
        <input
          style={styles.input}
          value={heading}
          onChange={(event) => setHeading(event.target.value)}
          placeholder={DEFAULT_HOME_HEADING}
        />
      </Field>
      <Field label="Homepage paragraph">
        <textarea
          style={{ ...styles.input, minHeight: 72, resize: "vertical" }}
          value={paragraph}
          onChange={(event) => setParagraph(event.target.value)}
          placeholder={DEFAULT_HOME_PARAGRAPH}
        />
      </Field>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          style={styles.input}
          type="url"
          value={newUrl}
          onChange={(e) => setNewUrl(e.target.value)}
          placeholder="e.g. https://youtube.com/@yourchannel"
          aria-label="Social link URL"
        />
        <button type="button" onClick={addLink} style={styles.secondaryBtn}>Add link</button>
      </div>
      {error && <div style={styles.error}>{error}</div>}
      {links.length > 0 && (
        <div style={styles.adminSocialLinks}>
          {links.map((url) => (
            <div key={url} style={styles.adminSocialLink}>
              <SocialLink url={url} />
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Remove this homepage link?\n${url}`)) {
                    setLinks((current) => current.filter((link) => link !== url));
                  }
                }}
                style={styles.copyBtn}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
      <div style={styles.hint}>Icons are selected automatically from each link. These links appear on the donor home page only.</div>
      <div>
        <button type="button" onClick={saveLinks} style={styles.primaryBtn} disabled={saving}>
          {saving ? "Saving…" : "Save homepage settings"}
        </button>
      </div>
    </div>
  );
}

function ProgrammeOptionsEditor({ options, onChange }) {
  const [newProgramme, setNewProgramme] = useState("");

  const addProgramme = () => {
    const programme = newProgramme.trim();
    if (!programme || options.some((option) => option.toLowerCase() === programme.toLowerCase())) return;
    onChange([...options, programme]);
    setNewProgramme("");
  };

  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        <input
          style={styles.input}
          value={newProgramme}
          onChange={(e) => setNewProgramme(e.target.value)}
          placeholder="e.g. Data Science"
        />
        <button type="button" onClick={addProgramme} style={styles.secondaryBtn}>Add</button>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {options.map((programme) => (
          <span key={programme} style={{ ...styles.themeBadge, background: "var(--surface)", color: "var(--text)", border: "1px solid var(--border)" }}>
            {programme}
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Remove "${programme}" from the programme suggestions?`)) {
                  onChange(options.filter((option) => option !== programme));
                }
              }}
              aria-label={`Remove ${programme}`}
              style={{ ...styles.copyBtn, marginLeft: 8 }}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div style={styles.hint}>Donors can still type a programme that is not listed.</div>
    </div>
  );
}

// Lets an organiser add receiving-account details for any/all of the four
// payment methods, each with its own number, title, and Scan & Pay QR.
// `accounts` is a map like { JazzCash: { number, title, qrImage }, ... }.
function AccountsEditor({ accounts, onChange }) {
  const [qrErrors, setQrErrors] = useState({});

  const setAccount = (type, patch) => {
    onChange({ ...accounts, [type]: { ...(accounts[type] || { number: "", title: "", qrImage: null }), ...patch } });
  };

  const removeAccount = (type) => {
    if (!window.confirm(`Remove the ${type} receiving account and its saved details?`)) return;
    const next = { ...accounts };
    delete next[type];
    onChange(next);
  };

  const handleQrFile = async (type, e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      // Higher quality / larger size than event photos — a blurry QR won't scan.
      const dataUrl = await fileToCompressedDataUrl(file, 500, 0.92);
      setQrErrors((prev) => ({ ...prev, [type]: "" }));
      setAccount(type, { qrImage: dataUrl });
    } catch (err) {
      setQrErrors((prev) => ({ ...prev, [type]: "Couldn't read that image — try a different file." }));
    }
  };

  return (
    <div>
      {ACCOUNT_TYPES.map((type) => {
        const acc = accounts[type];
        if (!acc) {
          return (
            <button
              key={type}
              type="button"
              onClick={() => setAccount(type, {})}
              style={{ ...styles.secondaryBtn, marginRight: 8, marginBottom: 8 }}
            >
              + Add {type}
            </button>
          );
        }
        return (
          <div key={type} style={{ ...styles.scheduleBox, flexDirection: "column", alignItems: "stretch", marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <div style={styles.donorName}>{type}</div>
              <button type="button" onClick={() => removeAccount(type)} style={styles.copyBtn}>Remove</button>
            </div>
            <div style={styles.formRow2} className="cf-form-row2">
              <Field label="Account number">
                <input style={styles.input} value={acc.number} onChange={(e) => setAccount(type, { number: e.target.value })} placeholder="e.g. 0300-1234567" />
              </Field>
              <Field label="Account title">
                <input style={styles.input} value={acc.title} onChange={(e) => setAccount(type, { title: e.target.value })} placeholder="e.g. Arslan Faryad" />
              </Field>
            </div>
            <Field label="Scan & Pay QR (optional, but makes scanning actually work)">
              {acc.qrImage ? (
                <div style={styles.galleryThumbWrap}>
                  <img src={acc.qrImage} alt="" style={styles.galleryThumb} />
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Remove the saved ${type} QR image?`)) {
                        setAccount(type, { qrImage: null });
                      }
                    }}
                    aria-label={`Remove ${type} QR image`}
                    style={styles.removeImgBtn}
                  >
                    ×
                  </button>
                </div>
              ) : (
                <label style={styles.uploadTile}>
                  + Add QR
                  <input type="file" accept="image/*" onChange={(e) => handleQrFile(type, e)} style={{ display: "none" }} />
                </label>
              )}
              {qrErrors[type] && <div style={styles.error}>{qrErrors[type]}</div>}
            </Field>
          </div>
        );
      })}
      <div style={styles.hint}>
        Add as many payment methods as you accept — donors will pick whichever they used.
      </div>
    </div>
  );
}

function NewCampaignForm({ siteSettings, onCancel, onCreate }) {
  const [form, setForm] = useState({
    title: "",
    description: "",
    goal: siteSettings.defaultGoal ? String(siteSettings.defaultGoal) : "",
    venue: "",
    venueUrl: "",
    eventDate: "",
    perPersonAmount: siteSettings.defaultPerPersonAmount ? String(siteSettings.defaultPerPersonAmount) : "",
    originalPerPersonAmount: siteSettings.defaultOriginalPerPersonAmount
      ? String(siteSettings.defaultOriginalPerPersonAmount)
      : "",
    spamLimitAfter: siteSettings.defaultSpamLimitAfter || DEFAULT_SPAM_LIMIT_AFTER,
    spamCooldownHours: siteSettings.defaultSpamCooldownHours || DEFAULT_SPAM_COOLDOWN_HOURS,
    programmeOptions: [...siteSettings.defaultProgrammeOptions],
  });
  const [themeId, setThemeId] = useState("general");
  const [themeTouched, setThemeTouched] = useState(false);
  const [images, setImages] = useState([]);
  const [bannerImageId, setBannerImageId] = useState("");
  const [accounts, setAccounts] = useState({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleTitleChange = (title) => {
    setForm((prev) => ({ ...prev, title }));
    if (!themeTouched) setThemeId(suggestTheme(title));
  };

  const pickTheme = (id) => {
    setThemeId(id);
    setThemeTouched(true);
  };

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    const room = MAX_EVENT_IMAGES - images.length;
    if (room <= 0) {
      setError(`You can attach up to ${MAX_EVENT_IMAGES} photos.`);
      return;
    }
    try {
      const picked = await Promise.all(
        files.slice(0, room).map(async (f) => ({ id: genId(), dataUrl: await fileToCompressedDataUrl(f) }))
      );
      setImages((prev) => [...prev, ...picked]);
    } catch (err) {
      setError("Couldn't read one of those images — try a different file.");
    }
  };

  const removeImage = (id) => {
    setImages((prev) => prev.filter((img) => img.id !== id));
    setBannerImageId((prev) => (prev === id ? (images.find((img) => img.id !== id) || {}).id || "" : prev));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setError("Event title is required.");
      return;
    }
    const validAccounts = Object.fromEntries(
      Object.entries(accounts).filter(([, acc]) => acc.number.trim() && acc.title.trim())
    );
    if (Object.keys(validAccounts).length === 0) {
      setError("Add at least one receiving account with a number and title.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      await onCreate({
        ...form,
        goal: Number(form.goal) || 0,
        perPersonAmount: Number(form.perPersonAmount) || 0,
        originalPerPersonAmount: Number(form.originalPerPersonAmount) || 0,
        spamLimitAfter: Number(form.spamLimitAfter) || DEFAULT_SPAM_LIMIT_AFTER,
        spamCooldownHours: Number(form.spamCooldownHours) || DEFAULT_SPAM_COOLDOWN_HOURS,
        programmeOptions: form.programmeOptions,
        bannerImageId: bannerImageId || (images[0] && images[0].id) || "",
        images,
        accounts: validAccounts,
        theme: themeId,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={styles.narrow}>
      <button onClick={onCancel} style={styles.backBtn}><ArrowLeft size={16} style={{ marginRight: 6 }} />Cancel</button>
      <h1 style={styles.h1} className="cf-h1">New event</h1>
      <form onSubmit={submit} style={styles.form}>
        <Field label="Event title">
          <input style={styles.input} value={form.title} onChange={(e) => handleTitleChange(e.target.value)} placeholder="e.g. Spring Cultural Night" />
        </Field>
        <Field label="Description">
          <textarea style={{ ...styles.input, minHeight: 70, resize: "vertical" }} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="e.g. Contributions for refreshments and stage setup" />
        </Field>
        <Field label="Programme suggestions for this event">
          <ProgrammeOptionsEditor
            options={form.programmeOptions}
            onChange={(programmeOptions) => setForm({ ...form, programmeOptions })}
          />
        </Field>

        <div style={styles.sectionDivider}>Theme</div>
        <div style={styles.themeGrid} className="cf-theme-grid">
          {THEMES.map((t) => {
            const active = t.id === themeId;
            return (
              <button
                type="button"
                key={t.id}
                onClick={() => pickTheme(t.id)}
                style={{
                  ...styles.themeSwatch,
                  background: active ? t.grad : t.soft,
                  borderColor: active ? t.color : "var(--border)",
                  boxShadow: active ? `0 0 0 1px ${t.color}` : "none",
                }}
              >
                <span style={{ fontSize: 18 }}>{t.emoji}</span>
                <span style={{ color: active ? "#fff" : "#C7CDD6", fontWeight: active ? 700 : 500 }}>{t.label}</span>
              </button>
            );
          })}
        </div>

        <Field label="Goal amount (optional)">
          <input style={styles.input} type="number" min="0" value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} placeholder="e.g. 50000" />
        </Field>

        <div style={styles.sectionDivider}>Schedule & venue</div>
        <Field label="Venue / location">
          <input style={styles.input} value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} placeholder="e.g. Main Auditorium" />
        </Field>
        <Field label="Google Maps link (optional)">
          <input style={styles.input} type="url" value={form.venueUrl} onChange={(e) => setForm({ ...form, venueUrl: e.target.value })} placeholder="https://maps.google.com/..." />
        </Field>
        <Field label="Suggested amount per person (optional)">
          <input style={styles.input} type="number" min="0" value={form.perPersonAmount} onChange={(e) => setForm({ ...form, perPersonAmount: e.target.value })} placeholder="e.g. 500" />
        </Field>
        <Field label="Original amount before discount (optional)">
          <input style={styles.input} type="number" min="0" value={form.originalPerPersonAmount} onChange={(e) => setForm({ ...form, originalPerPersonAmount: e.target.value })} placeholder="e.g. 2500" />
        </Field>
        <Field label="Event date (when will the event happen)">
          <input style={styles.input} type="datetime-local" value={form.eventDate} onChange={(e) => setForm({ ...form, eventDate: e.target.value })} />
        </Field>

        <div style={styles.sectionDivider}>Receiving accounts</div>
        <AccountsEditor accounts={accounts} onChange={setAccounts} />

        <div style={styles.sectionDivider}>Event photos (optional)</div>
        <div style={styles.hint}>Choose which photo appears as the event banner. The first photo is used by default.</div>
        <div style={styles.gallery} className="cf-gallery">
          {images.map((img) => (
            <BannerImageTile
              key={img.id}
              image={img}
              selected={img.id === (bannerImageId || (images[0] && images[0].id))}
              onSelect={() => setBannerImageId(img.id)}
              onRemove={() => {
                if (window.confirm(`Remove this event photo${img.id === (bannerImageId || (images[0] && images[0].id)) ? " (currently selected as the banner)" : ""}?`)) {
                  removeImage(img.id);
                }
              }}
            />
          ))}
          {images.length < MAX_EVENT_IMAGES && (
            <label style={styles.uploadTile}>
              + Add photos
              <input type="file" accept="image/*" multiple onChange={handleFiles} style={{ display: "none" }} />
            </label>
          )}
        </div>

        {error && <div style={styles.error}>{error}</div>}
        <button type="submit" style={styles.primaryBtn} disabled={submitting}>
          <QrCode size={16} style={{ marginRight: 6 }} />{submitting ? "Creating…" : "Create & generate QR"}
        </button>
      </form>
    </div>
  );
}

function BannerImageTile({ image, selected, onSelect, onRemove, onPreview }) {
  const preview = (
    <img
      src={image.dataUrl}
      alt={selected ? "Selected event banner" : "Event image"}
      style={styles.galleryThumb}
    />
  );
  return (
    <div style={styles.bannerImageTile}>
      {onPreview ? (
        <button type="button" onClick={onPreview} style={styles.bannerImagePreview}>
          {preview}
        </button>
      ) : preview}
      <button type="button" onClick={onSelect} style={styles.bannerImageSelect}>
        {selected ? "Banner image" : "Set as banner"}
      </button>
      <button type="button" onClick={onRemove} aria-label="Remove event image" style={styles.removeImgBtn}>×</button>
    </div>
  );
}

function AdminDetail({ campaign, donations, onBack, onToggleClose, onToggleVisibility, onDelete, onUpdateCampaign, flash }) {
  const total = donations
    .filter((donation) => donation.status !== "removed_spam")
    .reduce((sum, donation) => sum + Number(donation.amount), 0);
  const images = campaign.images || [];
  const [lightbox, setLightbox] = useState(null);
  const [imgError, setImgError] = useState("");
  const [editingSchedule, setEditingSchedule] = useState(false);
  const [editingDescription, setEditingDescription] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState(campaign.description || "");
  const [editingProgrammes, setEditingProgrammes] = useState(false);
  const [programmeDraft, setProgrammeDraft] = useState(
    Array.isArray(campaign.programmeOptions) ? campaign.programmeOptions : PROGRAMMES
  );
  const [scheduleForm, setScheduleForm] = useState({
    venue: campaign.venue || "", venueUrl: campaign.venueUrl || "",
    eventDate: campaign.eventDate || "",
    perPersonAmount: campaign.perPersonAmount ? String(campaign.perPersonAmount) : "",
    originalPerPersonAmount: campaign.originalPerPersonAmount ? String(campaign.originalPerPersonAmount) : "",
  });
  const [themeDraft, setThemeDraft] = useState(campaign.theme || "general");

  useEffect(() => {
    setDescriptionDraft(campaign.description || "");
    setEditingDescription(false);
    setProgrammeDraft(Array.isArray(campaign.programmeOptions) ? campaign.programmeOptions : PROGRAMMES);
    setEditingProgrammes(false);
  }, [campaign.id]);

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    const room = MAX_EVENT_IMAGES - images.length;
    if (room <= 0) {
      setImgError(`You can attach up to ${MAX_EVENT_IMAGES} photos per event.`);
      return;
    }
    try {
      const picked = await Promise.all(
        files.slice(0, room).map(async (f) => ({ id: genId(), dataUrl: await fileToCompressedDataUrl(f) }))
      );
      setImgError("");
      onUpdateCampaign({ images: [...images, ...picked] });
      flash && flash(picked.length > 1 ? "Photos added" : "Photo added");
    } catch (err) {
      setImgError("Couldn't read one of those images — try a different file.");
    }
  };

  const removeImage = (id) => {
    const remainingImages = images.filter((img) => img.id !== id);
    onUpdateCampaign({
      images: remainingImages,
      ...(campaign.bannerImageId === id
        ? { bannerImageId: remainingImages.length ? remainingImages[0].id : "" }
        : {}),
    });
  };

  const startEditSchedule = () => {
    setScheduleForm({
      venue: campaign.venue || "", venueUrl: campaign.venueUrl || "",
      eventDate: campaign.eventDate || "",
      perPersonAmount: campaign.perPersonAmount ? String(campaign.perPersonAmount) : "",
      originalPerPersonAmount: campaign.originalPerPersonAmount ? String(campaign.originalPerPersonAmount) : "",
    });
    setThemeDraft(campaign.theme || "general");
    setEditingSchedule(true);
  };

  const saveSchedule = (e) => {
    e.preventDefault();
    onUpdateCampaign({
      venue: scheduleForm.venue.trim(),
      venueUrl: scheduleForm.venueUrl.trim(),
      eventDate: scheduleForm.eventDate,
      perPersonAmount: Number(scheduleForm.perPersonAmount) || 0,
      originalPerPersonAmount: Number(scheduleForm.originalPerPersonAmount) || 0,
      theme: themeDraft,
    });
    setEditingSchedule(false);
    flash && flash("Event details updated");
  };

  const saveDescription = (e) => {
    e.preventDefault();
    onUpdateCampaign({ description: descriptionDraft.trim() });
    setEditingDescription(false);
    flash && flash("Description updated");
  };

  const saveProgrammes = (e) => {
    e.preventDefault();
    onUpdateCampaign({ programmeOptions: programmeDraft });
    setEditingProgrammes(false);
    flash && flash("Programme options updated");
  };

  const schedule = formatSchedule(campaign.eventDate);
  const theme = getTheme(campaign.theme);

  return (
    <div>
      <button onClick={onBack} style={styles.backBtn}><ArrowLeft size={16} style={{ marginRight: 6 }} />All events</button>
      <div style={styles.adminHeaderRow} className="cf-admin-header-row">
        <h1 style={styles.h1} className="cf-h1">{campaign.title}</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={onToggleClose} style={styles.secondaryBtn}>{campaign.closed ? "Reopen event" : "Close event"}</button>
          <button onClick={onToggleVisibility} style={styles.secondaryBtn}>
            {campaign.hiddenFromUsers ? "Show to users" : "Hide from users"}
          </button>
          <button
            onClick={() => {
              if (window.confirm(`Delete "${campaign.title}"? This also removes its ${donations.length} logged donation(s). This can't be undone.`)) {
                onDelete();
              }
            }}
            style={{ ...styles.secondaryBtn, borderColor: "#E08A8A", color: "#E08A8A" }}
          >
            Delete event
          </button>
        </div>
      </div>

      <div style={styles.sectionDivider}>Description</div>
      {editingDescription ? (
        <form onSubmit={saveDescription} style={{ ...styles.form, marginBottom: 20 }}>
          <Field label="Event description">
            <textarea
              style={{ ...styles.input, minHeight: 90, resize: "vertical" }}
              value={descriptionDraft}
              onChange={(e) => setDescriptionDraft(e.target.value)}
              placeholder="e.g. Contributions for refreshments and stage setup"
            />
          </Field>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" style={styles.primaryBtn}>Save description</button>
            <button type="button" onClick={() => setEditingDescription(false)} style={styles.secondaryBtn}>Cancel</button>
          </div>
        </form>
      ) : (
        <div style={{ ...styles.scheduleBox, justifyContent: "space-between", marginBottom: 20 }}>
          <div style={styles.donorDept}>{campaign.description || "No description set."}</div>
          <button onClick={() => { setDescriptionDraft(campaign.description || ""); setEditingDescription(true); }} style={styles.secondaryBtn}>
            Edit description
          </button>
        </div>
      )}

      <div style={styles.sectionDivider}>Programme options</div>
      {editingProgrammes ? (
        <form onSubmit={saveProgrammes} style={{ ...styles.form, marginBottom: 20 }}>
          <Field label="Suggested programmes for this event">
            <ProgrammeOptionsEditor options={programmeDraft} onChange={setProgrammeDraft} />
          </Field>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" style={styles.primaryBtn}>Save programme options</button>
            <button
              type="button"
              onClick={() => {
                setProgrammeDraft(Array.isArray(campaign.programmeOptions) ? campaign.programmeOptions : PROGRAMMES);
                setEditingProgrammes(false);
              }}
              style={styles.secondaryBtn}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div style={{ ...styles.scheduleBox, justifyContent: "space-between", marginBottom: 20 }}>
          <div style={styles.donorDept}>
            {(Array.isArray(campaign.programmeOptions) ? campaign.programmeOptions : PROGRAMMES).join(", ") || "No suggestions; users can enter their own."}
          </div>
          <button
            onClick={() => {
              setProgrammeDraft(Array.isArray(campaign.programmeOptions) ? campaign.programmeOptions : PROGRAMMES);
              setEditingProgrammes(true);
            }}
            style={styles.secondaryBtn}
          >
            Edit options
          </button>
        </div>
      )}

      <div style={styles.sectionDivider}>Theme, schedule & venue</div>
      {editingSchedule ? (
        <form onSubmit={saveSchedule} style={{ ...styles.form, marginBottom: 20 }}>
          <div style={styles.themeGrid} className="cf-theme-grid">
            {THEMES.map((t) => {
              const active = t.id === themeDraft;
              return (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => setThemeDraft(t.id)}
                  style={{
                    ...styles.themeSwatch,
                    background: active ? t.grad : t.soft,
                    borderColor: active ? t.color : "var(--border)",
                    boxShadow: active ? `0 0 0 1px ${t.color}` : "none",
                  }}
                >
                  <span style={{ fontSize: 18 }}>{t.emoji}</span>
                  <span style={{ color: active ? "#fff" : "#C7CDD6", fontWeight: active ? 700 : 500 }}>{t.label}</span>
                </button>
              );
            })}
          </div>
          <Field label="Venue / location">
            <input style={styles.input} value={scheduleForm.venue} onChange={(e) => setScheduleForm({ ...scheduleForm, venue: e.target.value })} placeholder="e.g. Main Auditorium" />
          </Field>
          <Field label="Google Maps link (optional)">
            <input style={styles.input} type="url" value={scheduleForm.venueUrl} onChange={(e) => setScheduleForm({ ...scheduleForm, venueUrl: e.target.value })} placeholder="https://maps.google.com/..." />
          </Field>
          <Field label="Suggested amount per person (optional)">
            <input style={styles.input} type="number" min="0" value={scheduleForm.perPersonAmount} onChange={(e) => setScheduleForm({ ...scheduleForm, perPersonAmount: e.target.value })} placeholder="e.g. 500" />
          </Field>
          <Field label="Original amount before discount (optional)">
            <input style={styles.input} type="number" min="0" value={scheduleForm.originalPerPersonAmount} onChange={(e) => setScheduleForm({ ...scheduleForm, originalPerPersonAmount: e.target.value })} placeholder="e.g. 2500" />
          </Field>
          <Field label="Event date (when will the event happen)">
            <input style={styles.input} type="datetime-local" value={scheduleForm.eventDate} onChange={(e) => setScheduleForm({ ...scheduleForm, eventDate: e.target.value })} />
          </Field>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" style={styles.primaryBtn}>Save</button>
            <button type="button" onClick={() => setEditingSchedule(false)} style={styles.secondaryBtn}>Cancel</button>
          </div>
        </form>
      ) : (
        <div style={{ ...styles.scheduleBox, alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ ...styles.themeChip, background: theme.grad }}>{theme.emoji}</div>
            <div>
              <div style={{ ...styles.donorName, marginBottom: 2 }}>{theme.label}</div>
              {schedule && <div style={styles.donorDept}>{schedule}</div>}
              <div style={styles.donorDept}>{campaign.venue || "No venue set"}</div>
              {campaign.venueUrl && <a href={campaign.venueUrl} target="_blank" rel="noopener noreferrer" style={styles.link}>Open in Google Maps ↗</a>}
              {campaign.perPersonAmount > 0 && (
                <div style={{ ...styles.donorDept, color: "var(--accent)" }}>
                  Suggested per person:{" "}
                  {campaign.originalPerPersonAmount > campaign.perPersonAmount && (
                    <span style={{ color: "var(--muted)", textDecoration: "line-through", marginRight: 6 }}>
                      {currency(campaign.originalPerPersonAmount)}
                    </span>
                  )}
                  <strong>{currency(campaign.perPersonAmount)}</strong>
                </div>
              )}
            </div>
          </div>
          <button onClick={startEditSchedule} style={styles.secondaryBtn}>Edit</button>
        </div>
      )}

      <div style={styles.sectionDivider}>Photos</div>
      <div style={styles.hint}>Choose the event banner image. The first photo is used when no banner is selected.</div>
      <div style={styles.gallery} className="cf-gallery">
        {images.map((img) => (
          <BannerImageTile
            key={img.id}
            image={img}
            selected={img.id === (campaign.bannerImageId || (images[0] && images[0].id))}
            onSelect={() => {
              onUpdateCampaign({ bannerImageId: img.id });
              flash && flash("Banner image updated");
            }}
            onRemove={() => {
              if (window.confirm(`Remove this event photo${img.id === (campaign.bannerImageId || (images[0] && images[0].id)) ? " (currently selected as the banner)" : ""}?`)) {
                removeImage(img.id);
              }
            }}
            onPreview={() => setLightbox(img.dataUrl)}
          />
        ))}
        {images.length < MAX_EVENT_IMAGES && (
          <label style={styles.uploadTile}>
            + Add photos
            <input type="file" accept="image/*" multiple onChange={handleFiles} style={{ display: "none" }} />
          </label>
        )}
      </div>
      {imgError && <div style={styles.error}>{imgError}</div>}

      {lightbox && (
        <div style={styles.lightboxOverlay} onClick={() => setLightbox(null)}>
          <img src={lightbox} alt="" style={styles.lightboxImg} />
        </div>
      )}

      <div style={styles.sectionDivider}>Receiving accounts · Total received {currency(total)}</div>
      <AccountsEditor
        accounts={campaign.accounts || {}}
        onChange={(accounts) => { onUpdateCampaign({ accounts }); flash && flash("Payment accounts updated"); }}
      />
    </div>
  );
}

function AdminDonations({
  campaign, donations, onBack, onVerify, onDelete, onLoadRateLimits, onUpdateRateLimit, onUpdateCampaign,
}) {
  const [search, setSearch] = useState("");
  const [lightbox, setLightbox] = useState(null);
  const [rateLimits, setRateLimits] = useState([]);
  const [rateLimitsLoading, setRateLimitsLoading] = useState(true);
  const [rateLimitsError, setRateLimitsError] = useState("");
  const [cooldownDrafts, setCooldownDrafts] = useState({});
  const [savingLimit, setSavingLimit] = useState(null);
  const [spamPolicy, setSpamPolicy] = useState({
    limitAfter: String(campaign && campaign.spamLimitAfter || DEFAULT_SPAM_LIMIT_AFTER),
    cooldownHours: String(campaign && campaign.spamCooldownHours || DEFAULT_SPAM_COOLDOWN_HOURS),
  });
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policyError, setPolicyError] = useState("");
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!campaign) return undefined;
    setSpamPolicy({
      limitAfter: String(campaign.spamLimitAfter || DEFAULT_SPAM_LIMIT_AFTER),
      cooldownHours: String(campaign.spamCooldownHours || DEFAULT_SPAM_COOLDOWN_HOURS),
    });
  }, [campaign && campaign.id, campaign && campaign.spamLimitAfter, campaign && campaign.spamCooldownHours]);

  useEffect(() => {
    if (!campaign) return undefined;
    let active = true;
    setRateLimitsLoading(true);
    setRateLimitsError("");
    onLoadRateLimits(campaign.id)
      .then((items) => {
        if (active) setRateLimits(items);
      })
      .catch(() => {
        if (active) setRateLimitsError("Could not load spam protection settings. Check the database migration and retry.");
      })
      .finally(() => {
        if (active) setRateLimitsLoading(false);
      });
    return () => { active = false; };
  }, [campaign && campaign.id, campaign && campaign.spamLimitAfter]);

  useEffect(() => {
    if (!rateLimits.some((limit) => !limit.exempt && limit.blockedUntil && Date.parse(limit.blockedUntil) > now)) {
      return undefined;
    }
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [rateLimits, now]);

  const updateLimit = async (limit, patch) => {
    setSavingLimit(limit.identityHash);
    setRateLimitsError("");
    try {
      const updated = await onUpdateRateLimit(campaign.id, limit.identityHash, patch);
      setRateLimits((items) => updated.removedFromAdmin
        ? items.filter((item) => item.identityHash !== updated.identityHash)
        : items.map((item) => item.identityHash === updated.identityHash ? updated : item));
      if (!updated.removedFromAdmin) {
        setCooldownDrafts((drafts) => ({ ...drafts, [updated.identityHash]: Math.ceil(updated.cooldownMs / (60 * 60 * 1000)) }));
      }
    } catch (error) {
      setRateLimitsError(error.message || "Could not update this timer.");
    } finally {
      setSavingLimit(null);
    }
  };

  const saveSpamPolicy = async (event) => {
    event.preventDefault();
    const limitAfter = Number(spamPolicy.limitAfter);
    const cooldownHours = Number(spamPolicy.cooldownHours);
    if (!Number.isInteger(limitAfter) || limitAfter < 1 || limitAfter > 100) {
      setPolicyError("Set the submission threshold to a whole number from 1 to 100.");
      return;
    }
    if (!Number.isFinite(cooldownHours) || cooldownHours < 1 || cooldownHours > 720) {
      setPolicyError("Set the cooldown from 1 to 720 hours.");
      return;
    }
    setSavingPolicy(true);
    setPolicyError("");
    try {
      const saved = await onUpdateCampaign({ spamLimitAfter: limitAfter, spamCooldownHours: cooldownHours });
      if (!saved) setPolicyError("Could not save this event's spam protection settings.");
    } finally {
      setSavingPolicy(false);
    }
  };

  const query = search.trim().toLowerCase();
  const visibleDonations = donations.filter((donation) => donation.status !== "removed_spam");
  const filteredDonations = query
    ? visibleDonations.filter((donation) => {
        return [
          donation.donorName,
          donation.accountName,
          donation.programme,
          donation.rollNumber,
          donation.ref,
          donation.paidVia,
        ].some((value) => String(value || "").toLowerCase().includes(query));
      })
    : visibleDonations;
  const statusTotals = visibleDonations.reduce((totals, donation) => {
    const status = STATUS_META[donation.status] ? donation.status : "unverified";
    totals[status].count += 1;
    totals[status].amount += Number(donation.amount || 0);
    totals.total += Number(donation.amount || 0);
    return totals;
  }, {
    total: 0,
    verified: { count: 0, amount: 0 },
    unverified: { count: 0, amount: 0 },
    failed: { count: 0, amount: 0 },
    unclear: { count: 0, amount: 0 },
    wrong_amount: { count: 0, amount: 0 },
  });

  if (!campaign) return <EmptyState text="This event could not be found." />;

  return (
    <div>
      <button onClick={onBack} style={styles.backBtn}><ArrowLeft size={16} style={{ marginRight: 6 }} />All events</button>
      <h1 style={styles.h1} className="cf-h1">Donations · {campaign.title}</h1>
      <p style={styles.lead}>Review this event's contributions and compare their payment screenshots.</p>
      <div style={styles.donationSummaryGrid}>
        <div style={styles.donationSummaryCard}>
          <div style={styles.donorDept}>Reported total · {visibleDonations.length} contributions</div>
          <div style={styles.donorAmount}>{currency(statusTotals.total)}</div>
        </div>
        <div style={styles.donationSummaryCard}>
          <div style={styles.donorDept}>Event goal</div>
          <div style={styles.donorAmount}>{currency(campaign.goal)}</div>
        </div>
        {["verified", "unverified", "failed", "unclear", "wrong_amount"].map((statusKey) => {
          const status = STATUS_META[statusKey];
          const totals = statusTotals[statusKey];
          return (
            <div key={statusKey} style={{ ...styles.donationSummaryCard, borderTop: `2px solid ${status.color}` }}>
              <div style={{ ...styles.donorDept, color: status.color }}>{status.label} · {totals.count}</div>
              <div style={styles.donorAmount}>{currency(totals.amount)}</div>
            </div>
          );
        })}
      </div>
      <section style={styles.rateLimitPanel}>
        <h2 style={styles.rateLimitHeading}>Spam protection</h2>
        <p style={styles.rateLimitHelp}>
          Attempts are counted per browser or device for this event, not by entered names. Clearing browser storage or switching devices creates a new identifier.
        </p>
        <form onSubmit={saveSpamPolicy} style={{ ...styles.form, marginBottom: 16 }}>
          <div style={styles.formRow2} className="cf-form-row2">
            <Field label="Start cooldown after this many accepted submissions">
              <input
                style={styles.input}
                type="number"
                min="1"
                max="100"
                step="1"
                value={spamPolicy.limitAfter}
                onChange={(event) => setSpamPolicy((current) => ({ ...current, limitAfter: event.target.value }))}
              />
            </Field>
            <Field label="Cooldown duration (hours)">
              <input
                style={styles.input}
                type="number"
                min="1"
                max="720"
                step="0.5"
                value={spamPolicy.cooldownHours}
                onChange={(event) => setSpamPolicy((current) => ({ ...current, cooldownHours: event.target.value }))}
              />
            </Field>
          </div>
          <button type="submit" style={styles.primaryBtn} disabled={savingPolicy}>
            {savingPolicy ? "Saving…" : "Save spam protection"}
          </button>
          {policyError && <div style={styles.error}>{policyError}</div>}
        </form>
        {rateLimitsLoading ? (
          <div style={styles.hint}>Loading donor timers…</div>
        ) : rateLimits.length === 0 ? (
          <div style={styles.hint}>No donor has reached the contribution limit for this event.</div>
        ) : (
          <ul style={styles.rateLimitList}>
            {rateLimits.map((limit) => {
              const blocked = !limit.exempt && limit.blockedUntil && Date.parse(limit.blockedUntil) > now;
              const draft = cooldownDrafts[limit.identityHash] ?? Math.max(1, Math.ceil(limit.cooldownMs / (60 * 60 * 1000)));
              return (
                <li key={limit.identityHash} style={styles.rateLimitRow} className="cf-rate-limit-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <button
                      type="button"
                      onClick={() => setSearch(limit.donorName)}
                      style={styles.rateLimitNameButton}
                    >
                      {limit.donorName}
                    </button>
                    <div style={styles.donorDept}>
                      Latest payment-account name:{" "}
                      <button
                        type="button"
                        onClick={() => setSearch(limit.accountName)}
                        style={styles.rateLimitNameButton}
                      >
                        {limit.accountName}
                      </button>
                      {" · "}{limit.acceptedCount} accepted
                    </div>
                    <div style={styles.rateLimitState}>
                      {limit.exempt
                        ? "Timer removed"
                        : blocked
                          ? `Waiting until ${new Date(limit.blockedUntil).toLocaleString()}`
                          : "Ready for the next submission"}
                    </div>
                  </div>
                  <div style={styles.rateLimitControls} className="cf-rate-limit-controls">
                    <label style={styles.rateLimitInputLabel}>
                      Hours
                      <input
                        type="number"
                        min="1"
                        max="720"
                        step="1"
                        value={draft}
                        onChange={(event) => setCooldownDrafts((drafts) => ({
                          ...drafts,
                          [limit.identityHash]: event.target.value,
                        }))}
                        style={styles.rateLimitInput}
                        aria-label={`Cooldown hours for ${limit.donorName}`}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={savingLimit === limit.identityHash}
                      onClick={() => updateLimit(limit, { cooldownHours: Number(draft) })}
                      style={styles.secondaryBtn}
                    >
                      {savingLimit === limit.identityHash ? "Saving…" : limit.exempt ? "Restore timer" : "Set timer"}
                    </button>
                    {!limit.exempt && (
                      <button
                        type="button"
                        disabled={savingLimit === limit.identityHash}
                        onClick={() => {
                          if (window.confirm("Remove the cooldown timer for this browser/device on this event?")) {
                            updateLimit(limit, { exempt: true });
                          }
                        }}
                        style={{ ...styles.secondaryBtn, borderColor: "#E08A8A", color: "#E08A8A" }}
                      >
                        Remove timer
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={savingLimit === limit.identityHash}
                      onClick={() => {
                        if (window.confirm(`Remove this browser/device's spam record from admin? Its matching contributions will be hidden and marked as removed due to spam.`)) {
                          updateLimit(limit, { removeFromAdmin: true });
                        }
                      }}
                      style={{ ...styles.secondaryBtn, borderColor: "#E08A8A", color: "#E08A8A" }}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {rateLimitsError && <div style={styles.error}>{rateLimitsError}</div>}
      </section>
      <input
        style={{ ...styles.input, marginBottom: 16 }}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search this event by donor, programme, or transaction ID"
      />
      {filteredDonations.length === 0 ? (
        <EmptyState text={visibleDonations.length ? "No donations match that search." : "No contributions logged yet."} small />
      ) : (
        <ul style={styles.donorList}>
          {filteredDonations.map((donation) => {
            const status = STATUS_META[donation.status] || STATUS_META.unverified;
            const checkAccount = (campaign.accounts || {})[donation.paidVia];
            return (
              <li key={donation.id} style={{ ...styles.adminDonationRow, alignItems: "flex-start", gap: 14 }}>
                {donation.screenshot ? (
                  <button
                    type="button"
                    onClick={() => setLightbox(donation.screenshot)}
                    aria-label={`View ${donation.donorName}'s payment screenshot`}
                    style={styles.screenshotButton}
                  >
                    <img src={donation.screenshot} alt="Payment screenshot" style={styles.donationScreenshot} />
                  </button>
                ) : (
                  <div style={{ ...styles.donationScreenshot, display: "grid", placeItems: "center", color: "var(--muted)", fontSize: 11 }}>
                    {donation.paidVia === "Cash" ? "Cash contribution" : "No screenshot"}
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <div style={styles.donorName}>{donation.donorName}</div>
                    <span style={{ ...styles.themeBadge, background: status.soft, color: status.color, padding: "2px 8px", marginBottom: 0 }}>
                      {status.label}
                    </span>
                  </div>
                  <div style={styles.donorDept}>
                    {donation.programme}{donation.semester ? ` · Semester ${donation.semester}` : ""}
                    {donation.rollNumber ? ` · Roll no: ${donation.rollNumber}` : ""}
                    {donation.paidVia ? ` · via ${donation.paidVia}` : ""}
                    {donation.paidVia === "Cash" && donation.cashRecipient ? ` · Handed cash to: ${donation.cashRecipient}` : ""}
                    {donation.accountName && donation.accountName !== donation.donorName ? ` · Sent from: ${donation.accountName}` : ""}
                    {donation.ref ? ` · Ref: ${donation.ref}` : ""}
                  </div>
                  {checkAccount && (
                    <div style={styles.hint}>Check against: {donation.paidVia} {checkAccount.number} ({checkAccount.title})</div>
                  )}
                  <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <select
                      value={STATUS_META[donation.status] ? donation.status : "unverified"}
                      onChange={(event) => onVerify(donation.id, event.target.value)}
                      aria-label={`Set status for ${donation.donorName}`}
                      style={styles.statusSelect}
                    >
                      {Object.entries(STATUS_META).filter(([value]) => value !== "removed_spam").map(([value, metadata]) => (
                        <option key={value} value={value}>{metadata.label}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Remove ${donation.donorName}'s contribution from "${campaign.title}"? This can't be undone.`)) {
                          onDelete(donation.id);
                        }
                      }}
                      style={{ ...styles.secondaryBtn, borderColor: "#E08A8A", color: "#E08A8A" }}
                    >
                      Remove
                    </button>
                  </div>
                </div>
                <div style={styles.donorAmount}>{currency(donation.amount)}</div>
              </li>
            );
          })}
        </ul>
      )}
      {lightbox && (
        <div style={styles.lightboxOverlay} onClick={() => setLightbox(null)}>
          <img src={lightbox} alt="Payment screenshot" style={styles.lightboxImg} />
        </div>
      )}
    </div>
  );
}

function MyHistory({ onBack }) {
  const [history, setHistory] = useState(loadMyHistory());
  const [loadingStatus, setLoadingStatus] = useState(true);

  useEffect(() => {
    // Statuses can change after the donor leaves (admin verifies later), so
    // refresh against the server's current record for each logged donation.
    const stored = loadMyHistory();
    if (stored.length === 0) {
      setLoadingStatus(false);
      return;
    }
    fetch(`${API}/donations`)
      .then((res) => (res.ok ? res.json() : []))
      .then((all) => {
        const byId = Object.fromEntries(all.map((d) => [d.id, d.status || "unverified"]));
        const refreshed = stored.map((h) => (h.id && byId[h.id] ? { ...h, status: byId[h.id] } : h));
        setHistory(refreshed);
        try { localStorage.setItem(MY_HISTORY_KEY, JSON.stringify(refreshed)); } catch (e) { /* best effort */ }
      })
      .catch(() => {})
      .finally(() => setLoadingStatus(false));
  }, []);

  return (
    <div style={styles.narrow}>
      <button onClick={onBack} style={styles.backBtn}><ArrowLeft size={16} style={{ marginRight: 6 }} />All events</button>
      <h1 style={styles.h1} className="cf-h1">My contribution history</h1>
      <p style={styles.lead}>Saved on this device only — nobody else can see this list.</p>
      {history.length === 0 ? (
        <EmptyState text="You haven't logged any contributions on this device yet." />
      ) : (
        <ul style={styles.donorList}>
          {history.map((h, i) => {
            const status = STATUS_META[h.status] || STATUS_META.unverified;
            return (
              <li key={i} style={styles.adminDonationRow}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={styles.donorName}>{h.campaignTitle}</div>
                    <span style={{ ...styles.themeBadge, background: status.soft, color: status.color, padding: "2px 8px" }}>
                      {loadingStatus ? "Checking…" : status.label}
                    </span>
                  </div>
                  <div style={styles.donorDept}>
                    {new Date(h.date).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}
                    {h.semester ? ` · Semester ${h.semester}` : ""}
                    {h.paidVia ? ` · via ${h.paidVia}` : ""}
                    {h.cashRecipient ? ` · Handed cash to: ${h.cashRecipient}` : ""}
                  </div>
                </div>
                <div style={styles.donorAmount}>{currency(h.amount)}</div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label style={styles.field}>
      <span style={styles.fieldLabel}>{label}</span>
      {children}
    </label>
  );
}

function EmptyState({ text, small }) {
  return <div style={{ ...styles.empty, ...(small ? { padding: "16px 0", fontSize: 13.5 } : {}) }}>{text}</div>;
}

const fontFace = `
  @import url('https://fonts.googleapis.com/css2?family=Manrope:wght@500;700;800&family=Inter:wght@400;500;600;700&display=swap');

  html, body, #root { min-height: 100%; background: var(--page-bg, #101820); }
  html, body { overflow-x: hidden; margin: 0; }
  .cf-page { overflow-x: hidden; width: 100%; min-height: 100vh; box-sizing: border-box; position: relative; }
  .cf-grain {
    position: fixed; inset: 0; pointer-events: none; z-index: 0; opacity: 0.05;
    background-image: radial-gradient(circle at 1px 1px, #fff 1px, transparent 0);
    background-size: 3px 3px;
  }
  .cf-main { position: relative; z-index: 1; }
  .cf-skeleton {
    position: relative; overflow: hidden; background: rgba(255,255,255,0.07); border-radius: 8px;
  }
  .cf-skeleton::after {
    position: absolute; inset: 0; content: ""; transform: translateX(-100%);
    background: linear-gradient(90deg, transparent, rgba(255,255,255,0.09), transparent);
    animation: cf-skeleton-shimmer 1.4s ease-in-out infinite;
  }
  @keyframes cf-skeleton-shimmer { to { transform: translateX(100%); } }
  .cf-skeleton-brand { width: 190px; height: 38px; }
  .cf-skeleton-tabs { width: 150px; height: 36px; }
  .cf-skeleton-heading { width: min(460px, 85%); height: 30px; margin-bottom: 14px; }
  .cf-skeleton-copy { width: min(560px, 95%); height: 16px; margin-bottom: 24px; }
  .cf-skeleton-card-image { height: 130px; border-radius: 0; }
  .cf-skeleton-card-title { width: 70%; height: 20px; margin: 16px 18px 10px; }
  .cf-skeleton-card-copy { width: calc(100% - 36px); height: 13px; margin: 8px 18px; }
  .cf-skeleton-card-copy.short { width: 48%; }
  .cf-skeleton-card-button { width: 90px; height: 32px; margin: 16px 18px 18px; }
  .cf-header { flex-wrap: wrap; gap: 12px; position: relative; z-index: 1; }
  .cf-form-row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .cf-pay-box { display: flex; gap: 20px; align-items: center; }
  .cf-admin-row { flex-wrap: wrap; gap: 10px; }
  .cf-admin-row-right { flex-wrap: wrap; }
  .cf-admin-event-row { display: flex; align-items: stretch; gap: 8px; }
  .cf-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 14px; }

  /* Each event's card carries its own gradient identity, independent of
     whatever page it's viewed on — this is what makes themes read as
     genuinely different from each other, not just a recolored badge. */
  .cf-ticket-card {
    transition: transform 0.18s ease, box-shadow 0.18s ease;
  }
  .cf-ticket-card:hover { transform: translateY(-4px); box-shadow: 0 14px 28px rgba(0,0,0,0.35); }
  .cf-grad-band {
    position: relative; display: flex; align-items: flex-end; overflow: hidden;
  }
  .cf-grad-icon {
    font-size: 30px; filter: drop-shadow(0 2px 6px rgba(0,0,0,0.35));
  }
  .cf-hero-band {
    position: relative; border-radius: 16px; overflow: hidden; padding: 28px 24px;
    display: flex; align-items: flex-end; gap: 16px; margin-bottom: 20px; min-height: 280px;
  }
  .cf-event-hero-image { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .cf-event-hero-scrim { position: absolute; inset: 0; z-index: 1; background: linear-gradient(0deg, rgba(0,0,0,.78), rgba(0,0,0,.08) 80%); }
  .cf-hero-band > .cf-h1, .cf-hero-band > span { position: relative; z-index: 2; }

  .cf-theme-intro { animation: cf-intro-fade 2.2s ease forwards; }
  .cf-intro-motif { animation: cf-intro-float 1.8s cubic-bezier(.2,.8,.2,1) both; animation-delay: calc(var(--intro-index) * 70ms); }
  @keyframes cf-intro-fade {
    0%, 78% { opacity: 1; }
    100% { opacity: 0; visibility: hidden; }
  }
  @keyframes cf-intro-float {
    0% { opacity: 0; transform: translateY(55px) scale(.45) rotate(-14deg); }
    18% { opacity: 1; }
    100% { opacity: 0; transform: translateY(-25vh) scale(1.25) rotate(14deg); }
  }
  .cf-confetti {
    position: absolute; left: 50%; top: 38%; width: var(--confetti-width); height: var(--confetti-height);
    background: var(--confetti-color); border-radius: 2px; opacity: 0;
    animation: cf-confetti-burst 2.4s cubic-bezier(.16,.8,.24,1) var(--confetti-delay) both;
  }
  @keyframes cf-confetti-burst {
    0% { opacity: 0; transform: translate(-50%, -50%) rotate(0deg) scale(.2); }
    10% { opacity: 1; }
    55% { opacity: 1; transform: translate(calc(-50% + var(--confetti-x)), calc(-50% + var(--confetti-y) * .45)) rotate(var(--confetti-rotate)) scale(1); }
    100% { opacity: 0; transform: translate(calc(-50% + var(--confetti-x)), calc(-50% + var(--confetti-y))) rotate(calc(var(--confetti-rotate) + 180deg)) scale(.75); }
  }
  .cf-intro-decor { position: absolute; left: 50%; top: 38%; transform: translate(-50%, -50%); opacity: .8; }
  .cf-intro-independence .cf-intro-decor { width: 150px; height: 150px; border: 2px solid var(--intro-color); border-radius: 50%; animation: cf-firework 1.8s ease-out both; box-shadow: 0 0 0 24px rgba(50,185,104,.12), 0 0 0 48px rgba(212,175,55,.08); }
  .cf-intro-independence .cf-intro-decor::before, .cf-intro-independence .cf-intro-decor::after { content: ""; position: absolute; inset: 25px; border: 1px dashed #F3F7F0; border-radius: 50%; }
  .cf-intro-independence .cf-intro-decor::after { inset: 50px; border-color: #D4AF37; }
  .cf-intro-milad .cf-intro-decor { width: 88px; height: 88px; border-radius: 50%; background: var(--intro-color); animation: cf-moon-rise 1.8s ease-out both; }
  .cf-intro-milad .cf-intro-decor::before { content: ""; position: absolute; width: 88px; height: 88px; left: 27px; top: -12px; border-radius: 50%; background: rgba(5,10,8,.9); }
  .cf-intro-milad .cf-intro-decor::after { content: ""; position: absolute; width: 10px; height: 10px; left: -38px; top: -24px; background: #FFF0A8; clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%); box-shadow: 124px 44px 0 2px #FFF0A8, 32px 118px 0 0 #E2B83F; }
  .cf-intro-convocation .cf-intro-decor { width: 160px; height: 3px; background: var(--intro-color); animation: cf-rise-lines 1.8s ease-out both; box-shadow: 0 -28px 0 rgba(242,193,78,.8), 0 28px 0 rgba(221,231,255,.8); }
  .cf-intro-convocation .cf-intro-decor::after { content: ""; position: absolute; width: 3px; height: 110px; left: 78px; top: -54px; background: var(--intro-color); box-shadow: -46px 0 0 rgba(102,137,214,.55), 46px 0 0 rgba(242,193,78,.55); }
  .cf-intro-sports .cf-intro-decor { width: 150px; height: 78px; border: 3px solid var(--intro-color); border-radius: 50%; transform: translate(-50%, -50%) rotate(-18deg); animation: cf-speed 1.8s ease-out both; }
  .cf-intro-sports .cf-intro-decor::before, .cf-intro-sports .cf-intro-decor::after { content: ""; position: absolute; width: 190px; height: 3px; left: -22px; top: 18px; background: #FFD166; box-shadow: 0 35px 0 #F7F7F2; }
  .cf-intro-sports .cf-intro-decor::after { top: 53px; width: 110px; left: 20px; background: var(--intro-color); box-shadow: none; }
  .cf-intro-cultural .cf-intro-decor { width: 150px; height: 150px; border: 4px solid var(--intro-color); border-radius: 50%; transform: translate(-50%, -50%) rotate(22deg); animation: cf-ribbon 1.8s ease-out both; }
  .cf-intro-cultural .cf-intro-decor::before, .cf-intro-cultural .cf-intro-decor::after { content: ""; position: absolute; inset: 18px -20px; border: 3px solid #F4A261; border-radius: 50%; transform: rotate(55deg); }
  .cf-intro-cultural .cf-intro-decor::after { inset: -20px 18px; border-color: #55C1FF; transform: rotate(-55deg); }
  .cf-intro-charity .cf-intro-decor { width: 150px; height: 76px; border: 3px solid var(--intro-color); border-radius: 50%; animation: cf-link 1.8s ease-out both; }
  .cf-intro-charity .cf-intro-decor::before, .cf-intro-charity .cf-intro-decor::after { content: ""; position: absolute; width: 70px; height: 70px; top: 0; border: 3px solid #B8F2E6; border-radius: 50%; }
  .cf-intro-charity .cf-intro-decor::before { left: -32px; }
  .cf-intro-charity .cf-intro-decor::after { right: -32px; }
  .cf-intro-farewell .cf-intro-decor { width: 55px; height: 72px; border: 3px solid var(--intro-color); border-radius: 50%; animation: cf-balloons 1.8s ease-out both; box-shadow: 58px 15px 0 -3px #F19CFF, 112px -8px 0 -5px #FFD166; }
  .cf-intro-farewell .cf-intro-decor::after { content: ""; position: absolute; width: 2px; height: 80px; left: 25px; top: 68px; background: var(--intro-color); box-shadow: 58px 0 0 #F19CFF, 112px 0 0 #FFD166; }
  @keyframes cf-firework { from { opacity: 0; transform: translate(-50%, -50%) scale(.1); } to { opacity: .85; transform: translate(-50%, -50%) scale(1); } }
  @keyframes cf-moon-rise { from { opacity: 0; transform: translateY(35px) scale(.2); } to { opacity: .9; transform: translateY(0) scale(1); } }
  @keyframes cf-rise-lines { from { opacity: 0; transform: translate(-50%, 70px) scaleX(.2); } to { opacity: .85; transform: translate(-50%, 0) scaleX(1); } }
  @keyframes cf-speed { from { opacity: 0; transform: translate(-50%, -50%) translateX(-100px) rotate(-18deg); } to { opacity: .85; transform: translate(-50%, -50%) rotate(-18deg); } }
  @keyframes cf-ribbon { from { opacity: 0; transform: translate(-50%, -50%) rotate(-100deg) scale(.2); } to { opacity: .85; transform: translate(-50%, -50%) rotate(22deg) scale(1); } }
  @keyframes cf-link { from { opacity: 0; transform: translate(-50%, -50%) scaleX(.2); } to { opacity: .85; transform: translate(-50%, -50%) scaleX(1); } }
  @keyframes cf-balloons { from { opacity: 0; transform: translate(-50%, 80px) scale(.3); } to { opacity: .85; transform: translate(-50%, 0) scale(1); } }
  @media (prefers-reduced-motion: reduce) {
    .cf-theme-intro, .cf-intro-motif { animation: none; }
    .cf-theme-intro { opacity: 0; visibility: hidden; }
    .cf-skeleton::after { animation: none; }
  }

  @media (max-width: 680px) {
    .cf-main { padding: 20px 16px 0 !important; max-width: 100% !important; box-sizing: border-box; }
    .cf-header { padding: 14px 16px !important; }
    .cf-brand-sub { display: none; }
    .cf-h1 { font-size: 21px !important; }
    .cf-form-row2 { grid-template-columns: 1fr !important; gap: 12px !important; }
    .cf-donor-programme-row { grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr) !important; gap: 8px !important; }
    .cf-theme-grid { grid-template-columns: repeat(2, 1fr) !important; }
    .cf-pay-box { flex-direction: column !important; align-items: stretch !important; text-align: center; padding: 16px !important; }
    .cf-qr { width: 99% !important; max-width: 100%; height: auto !important; max-height: 72vh; margin: 0 auto; position: static; transform: none; align-self: center; }
    .cf-hero-band { min-height: 220px; }
    .cf-grid { grid-template-columns: 1fr !important; }
    .cf-admin-row { flex-direction: column !important; align-items: flex-start !important; }
    .cf-admin-row-right { width: 100%; justify-content: space-between; }
    .cf-admin-event-row { flex-direction: column; }
    .cf-admin-event-row > .cf-admin-row { width: 100%; box-sizing: border-box; }
    .cf-admin-header-row { flex-direction: column !important; align-items: stretch !important; gap: 10px; }
    .cf-admin-header-row > div { display: flex; }
    .cf-role-switch button { padding: 7px 10px !important; font-size: 12.5px !important; }
    .cf-notification-panel {
      top: 72px !important; right: 12px !important; left: auto !important;
      width: calc(100vw - 24px) !important; max-height: calc(100vh - 88px) !important;
    }
    .cf-skeleton-brand { width: 150px; }
    .cf-skeleton-tabs { width: 120px; }
    .cf-rate-limit-row { align-items: flex-start !important; flex-direction: column !important; }
    .cf-rate-limit-controls { justify-content: flex-start !important; }
    .cf-toast { left: 16px !important; right: 16px !important; transform: none !important; width: auto; text-align: center; }
    .cf-gallery img, .cf-gallery label { width: 96px !important; height: 72px !important; }
  }
`;

const styles = {
  page: {
    fontFamily: "'Inter', system-ui, sans-serif",
    background: "var(--page-bg)",
    color: "var(--text)",
    minHeight: "100vh",
    padding: "0 0 48px",
  },
  loadingWrap: { display: "flex", alignItems: "center", justifyContent: "center", height: 240, background: "var(--page-bg, #18202A)", color: "var(--muted, #B5C0BD)", fontFamily: "Georgia, serif" },
  loadingText: { fontSize: 14 },
  skeletonCard: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, overflow: "hidden", paddingBottom: 8 },
  header: {
    display: "flex", justifyContent: "space-between", alignItems: "center",
    padding: "20px 28px", borderBottom: "1px solid var(--border)",
  },
  brand: { display: "flex", alignItems: "center", gap: 12 },
  brandMark: { flexShrink: 0 },
  brandTitle: { fontSize: 19, fontWeight: 600, letterSpacing: 0.2, color: "var(--text)", fontFamily: "'Manrope', system-ui, sans-serif" },
  brandSub: { fontSize: 11.5, color: "var(--muted)", fontFamily: "'Inter', system-ui, sans-serif", marginTop: 1 },
  roleSwitch: { display: "flex", gap: 4, background: "var(--surface)", padding: 4, borderRadius: 10 },
  roleBtn: {
    display: "flex", alignItems: "center", padding: "7px 14px", borderRadius: 7, border: "none",
    background: "transparent", color: "var(--muted)", fontSize: 13, cursor: "pointer",
    fontFamily: "'Inter', system-ui, sans-serif", fontWeight: 500,
  },
  roleBtnActive: { background: "var(--accent-soft)", color: "var(--accent)" },
  notificationWrap: { position: "relative", display: "flex", alignItems: "center" },
  notificationButton: {
    position: "relative", display: "flex", alignItems: "center", justifyContent: "center",
    width: 36, height: 36, border: "none", borderRadius: 8, background: "transparent",
    color: "var(--text)", cursor: "pointer",
  },
  notificationBadge: {
    position: "absolute", top: 0, right: 0, minWidth: 16, height: 16, padding: "0 3px",
    borderRadius: 10, background: "#E0645F", color: "#fff", fontSize: 10, fontWeight: 700,
    lineHeight: "16px", textAlign: "center",
  },
  notificationPanel: {
    position: "fixed", top: 84, right: 16, zIndex: 30,
    width: "min(340px, calc(100vw - 32px))", maxHeight: 380, overflowY: "auto", boxSizing: "border-box",
    background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12,
    boxShadow: "0 12px 32px rgba(0,0,0,.45)", color: "var(--text)",
  },
  notificationHeader: {
    display: "flex", justifyContent: "space-between", alignItems: "center",
    padding: "12px 14px", borderBottom: "1px solid var(--border)", fontSize: 13,
  },
  pushSettings: {
    display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8,
    padding: 14, borderBottom: "1px solid var(--border)",
  },
  pushButton: {
    background: "var(--accent-soft)", color: "var(--accent)", border: "1px solid var(--border)",
    borderRadius: 8, padding: "7px 10px", fontSize: 11.5, fontWeight: 600, cursor: "pointer",
  },
  notificationList: { listStyle: "none", margin: 0, padding: 0 },
  notificationItem: {
    display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4, width: "100%",
    padding: "12px 14px", border: 0, borderBottom: "1px solid var(--border)",
    background: "transparent", color: "var(--text)", textAlign: "left", cursor: "pointer",
  },
  notificationTitle: { fontSize: 12.5, fontWeight: 600, color: "var(--accent)" },
  notificationDetails: { fontSize: 11.5, color: "var(--muted)", lineHeight: 1.4 },
  notificationEmpty: { padding: 16, color: "var(--muted)", fontSize: 12, lineHeight: 1.5 },
  notificationError: { padding: "10px 14px", color: "#E08A8A", fontSize: 11.5 },
  main: { maxWidth: 920, margin: "0 auto", padding: "36px 28px 0" },
  h1: { fontSize: 27, fontWeight: 700, margin: "0 0 8px", letterSpacing: 0.1, fontFamily: "'Manrope', system-ui, sans-serif" },
  themeChip: {
    width: 44, height: 44, borderRadius: 12, flexShrink: 0, fontSize: 20,
    display: "flex", alignItems: "center", justifyContent: "center",
  },
  heroIcon: { fontSize: 40, filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.3))" },
  heroTitle: {
    fontSize: 24, fontWeight: 700, margin: 0, color: "#fff",
    fontFamily: "'Manrope', system-ui, sans-serif", textShadow: "0 1px 8px rgba(0,0,0,0.25)",
  },
  lead: { fontSize: 14.5, color: "var(--muted)", fontFamily: "'Inter', system-ui, sans-serif", lineHeight: 1.6, margin: "0 0 24px", maxWidth: 560 },
  detailSchedule: { fontSize: 12.5, color: "var(--accent)", fontFamily: "'Inter', system-ui, sans-serif", marginBottom: 8, fontWeight: 600 },
  link: { display: "inline-block", marginTop: 4, color: "var(--accent)", textDecoration: "underline", fontWeight: 600 },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 14 },
  card: {
    textAlign: "left", background: "var(--surface)", border: "none", borderRadius: 16,
    padding: 0, cursor: "pointer", color: "var(--text)", position: "relative", overflow: "hidden",
    fontFamily: "inherit", boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
  },
  cardBand: { height: 130, padding: "12px 14px" },
  cardCoverImg: { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 0.42 },
  cardBandIcon: { position: "relative", fontSize: 30 },
  cardBody: { padding: "16px 18px 18px" },
  cardTitle: { fontSize: 17, fontWeight: 700, marginBottom: 6, fontFamily: "'Manrope', system-ui, sans-serif" },
  cardDesc: { fontSize: 12.5, color: "var(--muted)", fontFamily: "'Inter', system-ui, sans-serif", lineHeight: 1.5, marginBottom: 14, minHeight: 32 },
  cardSchedule: { fontSize: 11.5, color: "var(--accent)", fontFamily: "'Inter', system-ui, sans-serif", marginBottom: 8 },
  cardMeta: { fontSize: 12.5, fontFamily: "'Inter', system-ui, sans-serif", color: "var(--accent)", fontWeight: 600 },
  closedTag: {
    position: "absolute", top: 12, right: 12, fontSize: 10.5, color: "#F4F5F7",
    background: "rgba(10,12,16,0.65)", borderRadius: 6, padding: "3px 8px", fontFamily: "'Inter', system-ui, sans-serif",
    backdropFilter: "blur(4px)",
  },
  sectionDivider: {
    fontSize: 11.5, textTransform: "uppercase", letterSpacing: 1, color: "var(--muted)",
    fontFamily: "'Inter', system-ui, sans-serif", margin: "28px 0 12px", fontWeight: 600,
  },
  backBtn: {
    display: "flex", alignItems: "center", background: "none", border: "none", color: "var(--muted)",
    fontSize: 13, cursor: "pointer", padding: 0, marginBottom: 18, fontFamily: "'Inter', system-ui, sans-serif",
  },
  payBox: {
    display: "flex", gap: 20, background: "var(--surface)", border: "1px solid var(--border)",
    borderTop: "3px dashed var(--accent)", borderRadius: 14, padding: 20, marginBottom: 24, alignItems: "center",
  },
  qrImg: { width: 130, height: 130, borderRadius: 8, background: "#fff", padding: 6, boxSizing: "border-box", objectFit: "contain", flexShrink: 0 },
  payDetails: { flex: 1, minWidth: 0 },
  payRow: {
    display: "flex", justifyContent: "space-between", fontSize: 13.5, fontFamily: "'Inter', system-ui, sans-serif",
    padding: "5px 0", borderBottom: "1px solid var(--border)",
  },
  payLabel: { color: "var(--muted)" },
  mono: { fontFamily: "'Courier New', monospace" },
  copyBtn: {
    fontFamily: "'Inter', system-ui, sans-serif", fontSize: 11, background: "var(--accent-soft)", color: "var(--accent)",
    border: "none", borderRadius: 5, padding: "3px 8px", cursor: "pointer", marginLeft: 4,
  },
  hint: { fontSize: 11.5, color: "#6B7480", fontFamily: "'Inter', system-ui, sans-serif", lineHeight: 1.5, marginTop: 10 },
  themeGrid: { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginBottom: 20 },
  themeSwatch: {
    display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: "10px 6px",
    borderRadius: 10, border: "1px solid var(--border)", cursor: "pointer", fontSize: 11,
    fontFamily: "'Inter', system-ui, sans-serif", textAlign: "center", lineHeight: 1.3,
  },
  themeBadge: {
    display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600,
    padding: "4px 10px", borderRadius: 20, fontFamily: "'Inter', system-ui, sans-serif", marginBottom: 10,
  },
  gallery: { display: "flex", gap: 10, overflowX: "auto", paddingBottom: 4, marginBottom: 20 },
  galleryThumbWrap: { position: "relative", flexShrink: 0 },
  bannerImageTile: { position: "relative", display: "flex", flexDirection: "column", gap: 6, width: 120, flexShrink: 0 },
  bannerImagePreview: { padding: 0, border: "none", background: "transparent", cursor: "zoom-in" },
  bannerImageSelect: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 6, color: "var(--muted)", padding: "5px 4px", fontSize: 10.5, cursor: "pointer", fontFamily: "'Inter', system-ui, sans-serif" },
  galleryThumb: { width: 120, height: 88, objectFit: "cover", borderRadius: 8, border: "1px solid var(--border)", cursor: "pointer", display: "block", background: "var(--surface)" },
  removeImgBtn: {
    position: "absolute", top: -6, right: -6, width: 20, height: 20, borderRadius: "50%",
    background: "#E08A8A", color: "#101820", border: "none", fontSize: 12, lineHeight: "20px",
    cursor: "pointer", fontFamily: "'Inter', system-ui, sans-serif", fontWeight: 700, padding: 0,
  },
  uploadTile: {
    width: 120, height: 88, borderRadius: 8, border: "1px dashed var(--border)", flexShrink: 0,
    display: "flex", alignItems: "center", justifyContent: "center", color: "var(--muted)",
    fontSize: 11.5, fontFamily: "'Inter', system-ui, sans-serif", cursor: "pointer", textAlign: "center",
    padding: 6, background: "var(--surface)",
  },
  lightboxOverlay: {
    position: "fixed", inset: 0, background: "rgba(10,13,18,0.92)", display: "flex",
    alignItems: "center", justifyContent: "center", zIndex: 100, cursor: "zoom-out", padding: 24,
  },
  lightboxImg: { maxWidth: "100%", maxHeight: "100%", borderRadius: 10 },
  themeIntro: {
    position: "fixed", inset: 0, zIndex: 90, overflow: "hidden", pointerEvents: "none",
    display: "flex", alignItems: "center", justifyContent: "center",
    background: "rgba(5, 10, 8, 0.78)",
  },
  introGlow: {
    position: "absolute", width: 220, height: 220, borderRadius: "50%",
    background: "var(--intro-color)", opacity: 0.2, filter: "blur(48px)",
  },
  introMotifs: {
    position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 26,
  },
  introTitle: {
    position: "relative", color: "var(--intro-color)", fontSize: 24, fontWeight: 600,
    textShadow: "0 2px 18px rgba(0,0,0,.8)", textAlign: "center", fontFamily: "'Manrope', system-ui, sans-serif",
  },
  form: { display: "flex", flexDirection: "column", gap: 14 },
  formRow2: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 },
  field: { display: "flex", flexDirection: "column", gap: 6 },
  fieldLabel: { fontSize: 12, color: "var(--muted)", fontFamily: "'Inter', system-ui, sans-serif" },
  settingCheckbox: { display: "flex", alignItems: "center", gap: 9, color: "var(--text)", fontSize: 13 },
  customSemesterControl: { display: "flex", alignItems: "center", gap: 6 },
  programmeInputWrap: { position: "relative", minWidth: 0 },
  programmeDropdown: {
    position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, zIndex: 20,
    maxHeight: 190, overflowY: "auto", background: "var(--surface)",
    border: "1px solid var(--border)", borderRadius: 8, boxShadow: "0 10px 24px rgba(0,0,0,.35)",
  },
  programmeOption: {
    display: "block", width: "100%", padding: "9px 12px", border: 0, borderBottom: "1px solid var(--border)",
    background: "transparent", color: "var(--text)", textAlign: "left", fontSize: 13,
    fontFamily: "'Inter', system-ui, sans-serif", cursor: "pointer",
  },
  programmeEmptyOption: { padding: "10px 12px", color: "var(--muted)", fontSize: 12 },
  optionalLabel: { color: "var(--accent)", fontWeight: 700, marginLeft: 4 },
  cooldownNotice: { background: "var(--accent-soft)", border: "1px solid var(--accent)", borderRadius: 10, padding: 12, marginBottom: 16, color: "var(--text)", fontSize: 13, lineHeight: 1.5 },
  input: {
    background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, padding: "10px 12px",
    color: "#EDE6D6", fontSize: 14, fontFamily: "'Inter', system-ui, sans-serif", outline: "none",
  },
  error: { color: "#E08A8A", fontSize: 12.5, fontFamily: "'Inter', system-ui, sans-serif" },
  primaryBtn: {
    display: "flex", alignItems: "center", justifyContent: "center", background: "var(--accent)", color: "#171208",
    border: "none", borderRadius: 9, padding: "12px 20px", fontSize: 14, fontWeight: 600, cursor: "pointer",
    fontFamily: "'Inter', system-ui, sans-serif", marginTop: 4,
    boxShadow: "0 1px 2px rgba(0,0,0,0.25), 0 0 0 1px rgba(255,255,255,0.06) inset",
  },
  secondaryBtn: {
    background: "var(--surface)", color: "var(--muted)", border: "1px solid var(--border)", borderRadius: 9,
    padding: "8px 14px", fontSize: 13, cursor: "pointer", fontFamily: "'Inter', system-ui, sans-serif",
  },
  donorList: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 },
  donorItem: {
    display: "flex", justifyContent: "space-between", alignItems: "center",
    borderBottom: "1px solid var(--border)", paddingBottom: 10, fontFamily: "'Inter', system-ui, sans-serif",
  },
  donorName: { fontSize: 13.5, fontWeight: 600 },
  donorDept: { fontSize: 11.5, color: "var(--muted)", marginTop: 2 },
  donorAmount: { fontSize: 15, fontWeight: 600, color: "var(--accent)", fontFamily: "'Manrope', system-ui, sans-serif" },
  donationScreenshot: { display: "block", width: 110, height: 84, objectFit: "contain", borderRadius: 8, background: "#fff", border: "1px solid var(--border)" },
  screenshotButton: { padding: 0, border: "none", background: "transparent", cursor: "zoom-in", flexShrink: 0 },
  homeFooter: { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, marginTop: 44, padding: "20px 0", borderTop: "1px solid var(--border)", color: "var(--muted)", fontSize: 13, textAlign: "center" },
  socialLinks: { display: "flex", flexWrap: "wrap", gap: 10 },
  socialLink: { display: "inline-flex", alignItems: "center", gap: 6, color: "var(--muted)", textDecoration: "none", fontSize: 12.5 },
  adminSocialLinks: { display: "flex", flexWrap: "wrap", gap: 10 },
  adminSocialLink: { display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 8 },
  closedNotice: {
    background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, padding: 14,
    fontSize: 13, color: "var(--muted)", fontFamily: "'Inter', system-ui, sans-serif",
  },
  scheduleBox: {
    display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--surface)",
    border: "1px solid var(--border)", borderRadius: 10, padding: "14px 18px", marginBottom: 24, gap: 12,
  },
  adminHeaderRow: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  adminTable: { display: "flex", flexDirection: "column", gap: 10 },
  adminEventRow: { display: "flex", alignItems: "stretch", gap: 8 },
  adminRow: {
    display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--surface)",
    border: "1px solid var(--border)", borderRadius: 10, padding: "14px 18px", cursor: "pointer",
    color: "var(--text)", fontFamily: "inherit", textAlign: "left",
  },
  adminRowRight: { display: "flex", alignItems: "center", gap: 12 },
  adminDonationRow: {
    display: "flex", justifyContent: "space-between", alignItems: "center",
    borderBottom: "1px solid var(--border)", paddingBottom: 12, fontFamily: "'Inter', system-ui, sans-serif",
  },
  statusSelect: {
    background: "var(--surface)", color: "var(--text)", border: "1px solid var(--border)",
    borderRadius: 9, padding: "8px 30px 8px 10px", fontSize: 13, fontFamily: "'Inter', system-ui, sans-serif",
    minWidth: 150, maxWidth: "100%",
  },
  donationSummaryGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))", gap: 10, marginBottom: 20 },
  donationSummaryCard: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, padding: 12 },
  rateLimitPanel: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, padding: 16, marginBottom: 18 },
  rateLimitHeading: { fontSize: 16, margin: "0 0 6px", fontFamily: "'Manrope', system-ui, sans-serif" },
  rateLimitHelp: { fontSize: 12, color: "var(--muted)", lineHeight: 1.5, margin: "0 0 12px" },
  rateLimitList: { listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 12 },
  rateLimitRow: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, borderTop: "1px solid var(--border)", paddingTop: 12 },
  rateLimitState: { fontSize: 11.5, color: "var(--accent)", marginTop: 4 },
  rateLimitNameButton: { background: "none", border: "none", color: "var(--text)", padding: 0, font: "inherit", cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 2 },
  rateLimitControls: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" },
  rateLimitInputLabel: { display: "flex", alignItems: "center", gap: 6, color: "var(--muted)", fontSize: 11.5 },
  rateLimitInput: {
    background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8,
    color: "#EDE6D6", fontSize: 14, fontFamily: "'Inter', system-ui, sans-serif",
    outline: "none", width: 68, padding: "8px 6px",
  },
  empty: {
    color: "#5C6675", fontSize: 13.5, fontFamily: "'Inter', system-ui, sans-serif", padding: "24px 0", textAlign: "center",
  },
  narrow: { maxWidth: 520 },
  adminLogin: { maxWidth: 380, marginBottom: 30 },
  toast: {
    position: "fixed", top: 20, left: "50%", transform: "translateX(-50%)", background: "var(--surface)",
    color: "var(--text)", padding: "10px 18px", borderRadius: 8, fontSize: 13, fontFamily: "'Inter', system-ui, sans-serif",
    border: "1px solid var(--border)", zIndex: 50,
  },
};