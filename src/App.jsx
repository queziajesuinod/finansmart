// @ts-nocheck
import { useEffect, useState, lazy, Suspense } from "react";
import AuthScreen from "./components/AuthScreen.jsx";
import Dashboard from "./components/Dashboard.jsx";
import LockedScreen from "./components/LockedScreen.jsx";
const AdminTab = lazy(() => import("./components/tabs/AdminTab.jsx"));
import { LoadingScreen } from "./components/Logo.jsx";
import { refresh as refreshSession, logout as apiLogout, ping } from "./lib/api.js";

const PING_MS = 60 * 1000;

export default function App() {
  const [session, setSession] = useState(null); // { user, access }
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      // Volta do login com Google: só um marcador ?google=1 (o token vem pelo
      // refresh cookie, não mais na URL). Limpa o marcador da barra de endereços.
      if (new URLSearchParams(window.location.search).has("google")) {
        window.history.replaceState({}, "", window.location.pathname + window.location.hash);
      }

      // Restaura a sessão pelo refresh cookie httpOnly (login manual, Google ou
      // passkey anteriores). Sem cookie válido → cai na tela de login.
      const data = await refreshSession();
      if (data && data.user) setSession({ user: data.user, access: data.access });
      setLoading(false);
    })();
  }, []);

  // Presença: avisa o servidor a cada minuto enquanto a aba está visível.
  const userId = session?.user?.id;
  useEffect(() => {
    if (!userId) return undefined;
    const avisar = () => { if (document.visibilityState === "visible") ping(); };
    avisar();
    const timer = setInterval(avisar, PING_MS);
    document.addEventListener("visibilitychange", avisar);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", avisar); };
  }, [userId]);

  function handleLogin(data) {
    // data = { token, user, access } (o token já foi salvo pelo api client)
    setSession({ user: data.user, access: data.access });
  }

  function handleLogout() {
    apiLogout();
    setSession(null);
  }

  function handleUserUpdate(user) {
    setSession((s) => (s ? { ...s, user } : s));
  }

  if (loading) return <LoadingScreen />;
  if (!session) return <AuthScreen onLogin={handleLogin} />;
  if (!session.access?.liberado) return <LockedScreen user={session.user} onLogout={handleLogout} />;

  // Console de Administração vive numa URL própria (/admin), separado do app
  // do usuário. Só admins acessam; os demais são devolvidos ao app.
  const onAdminRoute = window.location.pathname.replace(/\/+$/, "") === "/admin";
  if (onAdminRoute) {
    if (session.access?.admin) {
      return <Suspense fallback={<LoadingScreen />}><AdminTab user={session.user} onBack={() => { window.location.href = "/"; }} onLogout={handleLogout} /></Suspense>;
    }
    window.history.replaceState({}, "", "/");
  }

  return <Dashboard user={session.user} access={session.access} onLogout={handleLogout} onUserUpdate={handleUserUpdate} />;
}
