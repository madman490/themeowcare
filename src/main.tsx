import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import "./styles.css";
import { AuthProvider } from "./lib/auth";
import { LangProvider, useI18n } from "./lib/i18n";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import SitterPage from "./pages/SitterPage";
import Login, { ResetPassword } from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Account from "./pages/Account";
import Admin from "./pages/Admin";
import Jobs from "./pages/Jobs";
import { NewRequest } from "./pages/Requests";
import MyDashboard from "./pages/MyDashboard";
import Messages from "./pages/Messages";
import ProfileEditor, { ClientPublicPage } from "./pages/ClientProfile";
import Welcome from "./pages/Welcome";
import Apply from "./pages/Apply";
import { Privacy, Terms } from "./pages/Legal";
import { BlogList, BlogPostPage } from "./pages/Blog";
import Faq from "./pages/Faq";

function NotFound() {
  const { t } = useI18n();
  return <div className="wrap join"><h1 className="page-title">404</h1><p>{t("page404")}</p><Link className="btn" to="/">{t("home")}</Link></div>;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LangProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="sitter/:id" element={<SitterPage />} />
              <Route path="login" element={<Login />} />
              <Route path="reset-password" element={<ResetPassword />} />
              <Route path="my" element={<MyDashboard />} />
              <Route path="welcome" element={<Welcome />} />
              <Route path="apply" element={<Apply />} />
              <Route path="profile" element={<ProfileEditor />} />
              <Route path="client/:id" element={<ClientPublicPage />} />
              <Route path="messages" element={<Messages />} />
              <Route path="messages/:id" element={<Messages />} />
              {/* older links (emails, notifications) still land on the right section */}
              <Route path="bookings" element={<Navigate to="/my?tab=bookings" replace />} />
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="jobs" element={<Jobs />} />
              <Route path="requests" element={<Navigate to="/my?tab=requests" replace />} />
              <Route path="requests/new" element={<NewRequest />} />
              <Route path="account" element={<Account />} />
              <Route path="admin" element={<Admin />} />
              <Route path="privacy" element={<Privacy />} />
              <Route path="terms" element={<Terms />} />
              <Route path="blog" element={<BlogList />} />
              <Route path="blog/:slug" element={<BlogPostPage />} />
              <Route path="faq" element={<Faq />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </LangProvider>
  </StrictMode>,
);
