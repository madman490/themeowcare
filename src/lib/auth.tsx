import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { channelName, groomingPrices, SITTER_COLUMNS, sitterContacts, supabase } from "./supabase";
import type { AppNotification, Profile, Sitter } from "./types";

interface AuthState {
  ready: boolean;
  session: Session | null;
  userId: string | null;
  email: string | null;
  profile: Profile | null;
  mySitter: Sitter | null;
  /** true once we know whether the signed-in person has a sitter profile */
  sitterReady: boolean;
  notifications: AppNotification[];
  unread: number;
  refreshProfile: () => Promise<void>;
  refreshSitter: () => Promise<void>;
  markAllRead: () => Promise<void>;
  markKindsRead: (kinds: AppNotification["kind"][]) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [mySitter, setMySitter] = useState<Sitter | null>(null);
  const [sitterFor, setSitterFor] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const userId = session?.user.id ?? null;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!userId) return setProfile(null);
    const { data } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
    setProfile((data as Profile) ?? null);
  }, [userId]);

  const refreshSitter = useCallback(async () => {
    if (!userId) return setMySitter(null);
    const { data } = await supabase.from("sitters").select(SITTER_COLUMNS).eq("id", userId).maybeSingle();
    // their own WhatsApp number, for the profile form
    const whatsapp = data ? (await sitterContacts([userId])).get(userId) : undefined;
    const grooming = data ? (await groomingPrices([userId])).get(userId) ?? {} : undefined;
    setMySitter(data ? ({ ...(data as unknown as Sitter), whatsapp, grooming }) : null);
    setSitterFor(userId);
  }, [userId]);

  const loadNotifications = useCallback(async () => {
    if (!userId) return setNotifications([]);
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    setNotifications((data as AppNotification[]) ?? []);
  }, [userId]);

  useEffect(() => {
    refreshProfile();
    refreshSitter();
    loadNotifications();
    if (!userId) return;
    // live: new notifications arrive without a page reload
    const channel = supabase
      .channel(channelName(`notifications-${userId}`))
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, () =>
        loadNotifications(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, refreshProfile, refreshSitter, loadNotifications]);

  const markAllRead = useCallback(async () => {
    if (!userId) return;
    const now = new Date().toISOString();
    setNotifications((list) => list.map((n) => (n.read_at ? n : { ...n, read_at: now })));
    await supabase.from("notifications").update({ read_at: now }).eq("user_id", userId).is("read_at", null);
  }, [userId]);

  const markKindsRead = useCallback(async (kinds: AppNotification["kind"][]) => {
    if (!userId) return;
    const now = new Date().toISOString();
    setNotifications((list) => list.map((n) => (n.read_at || !kinds.includes(n.kind) ? n : { ...n, read_at: now })));
    await supabase.from("notifications").update({ read_at: now }).eq("user_id", userId).in("kind", kinds).is("read_at", null);
  }, [userId]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      ready,
      session,
      userId,
      email: session?.user.email ?? null,
      profile,
      mySitter,
      sitterReady: !!userId && sitterFor === userId,
      notifications,
      unread: notifications.filter((n) => !n.read_at).length,
      refreshProfile,
      refreshSitter,
      markAllRead,
      markKindsRead,
      signOut,
    }),
    [ready, session, userId, profile, mySitter, sitterFor, notifications, refreshProfile, refreshSitter, markAllRead, markKindsRead, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
