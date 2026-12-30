import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  Gavel,
  ShieldCheck,
  Zap,
  RefreshCw,
  Server,
  ArrowRight,
  LogOut,
  Loader2,
  Package,
  ClipboardCheck,
} from "lucide-react";
import { Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";

import api from "./services/api.js";
import { fetchCurrentUser, logout } from "./features/auth/authSlice.js";

import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Auctions from "./pages/Auctions.jsx";
import AuctionDetails from "./pages/AuctionDetails.jsx";
import CreateAuction from "./pages/CreateAuction.jsx";
import MyAuctions from "./pages/MyAuctions.jsx";
import EditAuction from "./pages/EditAuction.jsx";
import SellerInventory from "./pages/SellerInventory.jsx";
import AdminInventory from "./pages/AdminInventory.jsx";
import ProtectedRoute from "./components/auth/ProtectedRoute.jsx";

function Home() {
  const navigate = useNavigate();

  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const {
    user,
    isAuthenticated,
    loading: authLoading,
    error: authError,
  } = useSelector((state) => state.auth);

  const dispatch = useDispatch();

  const isSeller = ["seller", "admin"].includes(user?.role);
  const isAdmin = user?.role === "admin";

  const checkBackend = async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/health");
      setHealth(response.data);
    } catch (err) {
      setHealth(null);
      setError(
        err.response?.data?.message || "Unable to connect to BidSphere backend",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isActive = true;

    api
      .get("/health")
      .then((response) => {
        if (isActive) {
          setHealth(response.data);
        }
      })
      .catch((err) => {
        if (isActive) {
          setHealth(null);
          setError(
            err.response?.data?.message ||
              "Unable to connect to BidSphere backend",
          );
        }
      })
      .finally(() => {
        if (isActive) {
          setLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, []);

  const handleLogout = async () => {
    try {
      await dispatch(logout()).unwrap();
      navigate("/login", { replace: true });
    } catch {
      // Keep the user authenticated if logout fails.
    }
  };

  return (
    <main className="min-h-screen bg-[#080d18] text-white">
      <nav className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <Link to="/" className="flex items-center gap-3">
            <div className="rounded-xl bg-indigo-500 p-2">
              <Gavel size={24} />
            </div>

            <span className="text-2xl font-bold tracking-tight">
              Bid<span className="text-indigo-400">Sphere</span>
            </span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/auctions"
              className="rounded-xl px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/5 hover:text-white"
            >
              Auctions
            </Link>

            {isAuthenticated ? (
              <>
                <Link
                  to="/dashboard"
                  className="rounded-xl px-4 py-2 text-sm font-medium text-indigo-300 transition hover:bg-white/5"
                >
                  Dashboard
                </Link>

                <Link
                  to="/my-auctions"
                  className="rounded-xl px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/5 hover:text-white"
                >
                  My Auctions
                </Link>

                {isSeller && (
                  <Link
                    to="/seller/inventory"
                    className="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-emerald-300 transition hover:bg-white/5"
                  >
                    <Package size={16} />
                    Inventory
                  </Link>
                )}

                {isAdmin && (
                  <Link
                    to="/admin/inventory"
                    className="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-amber-300 transition hover:bg-white/5"
                  >
                    <ClipboardCheck size={16} />
                    Admin Review
                  </Link>
                )}

                <Link
                  to="/auctions/create"
                  className="rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-600"
                >
                  Create Auction
                </Link>

                <div className="hidden text-right sm:block">
                  <p className="text-sm font-medium text-white">{user?.name}</p>
                  <p className="text-xs capitalize text-slate-400">
                    {user?.role}
                  </p>
                </div>

                <button
                  onClick={handleLogout}
                  disabled={authLoading}
                  className="flex items-center gap-2 rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-2.5 text-sm font-medium text-red-300 transition hover:bg-red-400/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {authLoading ? (
                    <Loader2 size={17} className="animate-spin" />
                  ) : (
                    <LogOut size={17} />
                  )}
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl px-4 py-2 text-sm font-medium text-slate-300 transition hover:text-white"
                >
                  Sign in
                </Link>

                <Link
                  to="/register"
                  className="flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-600"
                >
                  Get Started
                  <ArrowRight size={16} />
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      <section className="mx-auto max-w-7xl px-6 py-24">
        <div className="max-w-3xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-400/10 px-4 py-2 text-sm text-indigo-300">
            <Zap size={16} />
            Real-Time Auction Infrastructure
          </div>

          <h1 className="text-5xl font-bold leading-tight md:text-7xl">
            Every bid.
            <br />
            Every second.
            <br />
            <span className="text-indigo-400">Every opportunity.</span>
          </h1>

          <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-400">
            A scalable real-time auction platform built with modern distributed
            systems, live bidding infrastructure and secure transactions.
          </p>

          <div className="mt-9 flex flex-wrap gap-4">
            <Link
              to="/auctions"
              className="flex items-center gap-2 rounded-xl bg-indigo-500 px-6 py-3.5 font-semibold transition hover:bg-indigo-600"
            >
              Explore Auctions
              <ArrowRight size={18} />
            </Link>

            {isAuthenticated ? (
              <>
                <Link
                  to="/dashboard"
                  className="rounded-xl border border-white/10 px-6 py-3.5 font-semibold text-slate-300 transition hover:bg-white/5 hover:text-white"
                >
                  Go to Dashboard
                </Link>

                {isSeller && (
                  <Link
                    to="/seller/inventory"
                    className="rounded-xl border border-emerald-400/30 px-6 py-3.5 font-semibold text-emerald-300 transition hover:bg-emerald-400/10"
                  >
                    Manage Inventory
                  </Link>
                )}

                {isAdmin && (
                  <Link
                    to="/admin/inventory"
                    className="rounded-xl border border-amber-400/30 px-6 py-3.5 font-semibold text-amber-300 transition hover:bg-amber-400/10"
                  >
                    Review Inventory
                  </Link>
                )}
              </>
            ) : (
              <Link
                to="/register"
                className="rounded-xl border border-white/10 px-6 py-3.5 font-semibold text-slate-300 transition hover:bg-white/5 hover:text-white"
              >
                Create Account
              </Link>
            )}
          </div>
        </div>

        <div className="mt-16 grid gap-5 md:grid-cols-3">
          {[
            {
              icon: Zap,
              title: "Real-Time Bidding",
              description: "Instant bid synchronization.",
            },
            {
              icon: ShieldCheck,
              title: "Secure Transactions",
              description: "Reliable auction and payment processing.",
            },
            {
              icon: Server,
              title: "Scalable Architecture",
              description: "Built for concurrent users.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-7"
            >
              <item.icon size={28} className="text-indigo-400" />

              <h2 className="mt-5 text-xl font-semibold">{item.title}</h2>

              <p className="mt-2 text-sm leading-6 text-slate-400">
                {item.description}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] p-7">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div>
              <h2 className="text-xl font-semibold">Backend Connection</h2>
              <p className="mt-2 text-sm text-slate-400">
                API health verification
              </p>
            </div>

            <button
              onClick={checkBackend}
              disabled={loading}
              className="flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-3 font-medium transition hover:bg-indigo-600 disabled:opacity-50"
            >
              <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
              Check Connection
            </button>
          </div>

          <div className="mt-6 border-t border-white/10 pt-6">
            {loading ? (
              <p className="text-slate-400">Checking backend...</p>
            ) : health?.success ? (
              <div>
                <p className="font-medium text-emerald-400">
                  Backend Connected
                </p>
                <p className="mt-2 text-sm text-slate-400">
                  Database: {health.data.database}
                </p>
              </div>
            ) : (
              <div>
                <p className="font-medium text-red-400">Connection Failed</p>
                <p className="mt-2 text-sm text-slate-400">{error}</p>
              </div>
            )}
          </div>
        </div>

        {authError && (
          <p
            role="alert"
            className="mt-6 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300"
          >
            {authError}
          </p>
        )}
      </section>

      <footer className="border-t border-white/10 px-6 py-7 text-center text-sm text-slate-500">
        BidSphere (c) 2026 - Built for scalable real-time auctions
      </footer>
    </main>
  );
}

function GuestRoute({ children }) {
  const { isAuthenticated, authChecked } = useSelector((state) => state.auth);

  if (!authChecked) {
    return null;
  }

  return isAuthenticated ? <Navigate to="/dashboard" replace /> : children;
}

function App() {
  const dispatch = useDispatch();
  const { authChecked } = useSelector((state) => state.auth);

  useEffect(() => {
    dispatch(fetchCurrentUser());
  }, [dispatch]);

  if (!authChecked) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080d18] text-white">
        <div className="text-center">
          <Gavel
            size={36}
            className="mx-auto mb-4 animate-pulse text-indigo-400"
          />
          <p className="text-slate-400">Restoring your session...</p>
        </div>
      </main>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<Home />} />

      {/* Public auction routes */}
      <Route path="/auctions" element={<Auctions />} />
      <Route path="/auctions/:id" element={<AuctionDetails />} />

      {/* Authenticated routes */}
      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/my-auctions" element={<MyAuctions />} />
      </Route>

      {/* Seller and admin routes */}
      <Route element={<ProtectedRoute allowedRoles={["seller", "admin"]} />}>
        <Route path="/auctions/create" element={<CreateAuction />} />
        <Route path="/auctions/:id/edit" element={<EditAuction />} />
        <Route path="/seller/inventory" element={<SellerInventory />} />
      </Route>

      {/* Admin-only routes */}
      <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
        <Route path="/admin/inventory" element={<AdminInventory />} />
      </Route>

      <Route
        path="/login"
        element={
          <GuestRoute>
            <Login />
          </GuestRoute>
        }
      />

      <Route
        path="/register"
        element={
          <GuestRoute>
            <Register />
          </GuestRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
