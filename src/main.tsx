import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import "./styles.css";
import { AuthProvider } from "./lib/auth";
import { LangProvider, useI18n } from "./lib/i18n";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import SitterPage from "./pages/SitterPage";
import Login, { ResetPassword } from "./pages/Login";
import Bookings from "./pages/Bookings";
import Dashboard from "./pages/Dashboard";
import Account from "./pages/Account";
import Admin from "./pages/Admin";
import { Privacy, Terms } from "./pages/Legal";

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
              <Route path="bookings" element={<Bookings />} />
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="account" element={<Account />} />
              <Route path="admin" element={<Admin />} />
              <Route path="privacy" element={<Privacy />} />
              <Route path="terms" element={<Terms />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </LangProvider>
  </StrictMode>,
);
